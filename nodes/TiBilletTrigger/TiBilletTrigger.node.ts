import type {
  IDataObject,
  IHookFunctions,
  INodeType,
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
} from 'n8n-workflow'
import { NodeOperationError } from 'n8n-workflow'
import { API, apiRequest, describeError, results } from '../TiBillet/transport'

const PATH = '/api/v2/webhooks/'

/** Sans credential, l'URL du déclencheur est copiée à la main dans l'admin TiBillet. */
const isManual = (ctx: IHookFunctions) => !ctx.getNode().credentials?.[API]

/** Les types de webhooks à créer, selon le réglage du node. */
function wantedEvents(ctx: IHookFunctions): string[] {
  const events = ctx.getNodeParameter('events', 'all') as string
  return events === 'all' ? ['reservation', 'membership'] : [events]
}

/** Appel à l'API des webhooks, avec une erreur lisible dans n8n. */
async function call(ctx: IHookFunctions, method: 'GET' | 'POST' | 'DELETE', path = PATH, body?: IDataObject) {
  try {
    return await apiRequest(ctx, API, method, path, { body })
  } catch (error) {
    const { message, statusCode } = describeError(error)
    throw new NodeOperationError(
      ctx.getNode(),
      statusCode === 404
        ? "Cette instance TiBillet ne sait pas encore créer un webhook par l'API (erreur 404). Retire la credential de ce déclencheur, puis copie son URL de production dans l'admin TiBillet (Webhooks)."
        : message,
    )
  }
}

/** Les webhooks du lieu qui appellent l'URL de ce déclencheur. */
async function ownWebhooks(ctx: IHookFunctions): Promise<IDataObject[]> {
  const url = ctx.getNodeWebhookUrl('default')
  return results(await call(ctx, 'GET')).filter((webhook) => webhook.target === url)
}

/** TiBillet désactive un webhook au premier envoi raté. */
const isActive = (webhook: IDataObject) =>
  (webhook.additionalProperty as IDataObject[]).some((p) => p.name === 'active' && p.value === true)

export class TiBilletTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'TiBillet Trigger',
    name: 'tiBilletTrigger',
    icon: 'file:tibillet.svg',
    group: ['trigger'],
    version: 1,
    description: 'Démarre le workflow à chaque webhook TiBillet (réservation ou adhésion confirmée)',
    eventTriggerDescription: '',
    defaults: { name: 'TiBillet Trigger' },
    inputs: [],
    outputs: ['main'],
    credentials: [{ name: API, required: false }],
    webhooks: [
      {
        name: 'default',
        httpMethod: 'POST',
        responseMode: 'onReceived',
        path: 'tibillet',
      },
    ],
    properties: [
      {
        displayName: 'Événements',
        name: 'events',
        type: 'options',
        options: [
          { name: 'Réservations et adhésions', value: 'all' },
          { name: 'Réservations', value: 'reservation' },
          { name: 'Adhésions', value: 'membership' },
        ],
        default: 'all',
        description:
          "Les webhooks d'un autre type sont acquittés sans lancer le workflow (champ object du webhook)",
      },
      {
        displayName:
          "Avec une credential (clé qui a le droit « Webhooks »), les webhooks sont créés à l'activation du workflow et supprimés à son arrêt. Sans credential, copie l'URL de PRODUCTION de ce déclencheur dans l'admin TiBillet (Webhooks), une fois par type. « Réservation confirmée » envoie object, uuid, state, datetime : filtre le statut avec un IF, puis enrichis avec TiBillet (Réservation : Lire). « Adhésion confirmée » envoie toute la fiche, dont custom_form (réponses au formulaire complémentaire, par libellé de question). Elle repart à chaque modification de l'adhésion : enregistrer par uuid (mise à jour, pas ajout). TiBillet attend 2 s au plus et désactive le webhook au premier échec. Le webhook n'est pas signé : l'URL sert de secret, ne pas la diffuser.",
        name: 'notice',
        type: 'notice',
        default: '',
      },
    ],
  }

  // Appelées par n8n à l'activation, au démarrage, à l'arrêt, et pour chaque écoute de test.
  webhookMethods = {
    default: {
      // Un webhook désactivé compte comme absent : create() le réactive, sans doublon.
      async checkExists(this: IHookFunctions): Promise<boolean> {
        if (isManual(this)) return true
        const active = (await ownWebhooks(this)).filter(isActive).map((webhook) => webhook.object)
        return wantedEvents(this).every((event) => active.includes(event))
      },
      async create(this: IHookFunctions): Promise<boolean> {
        for (const object of wantedEvents(this)) {
          await call(this, 'POST', PATH, { object, target: this.getNodeWebhookUrl('default') })
        }
        return true
      },
      async delete(this: IHookFunctions): Promise<boolean> {
        if (isManual(this)) return true
        for (const webhook of await ownWebhooks(this)) {
          await call(this, 'DELETE', `${PATH}${webhook.identifier}/`)
        }
        return true
      },
    },
  }

  async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
    const body = this.getBodyData() as IDataObject
    const wanted = this.getNodeParameter('events', 'all') as string
    // Réponse 200 sans exécution : TiBillet garde le webhook actif.
    if (wanted !== 'all' && body.object !== wanted) return {}
    return {
      workflowData: [this.helpers.returnJsonArray([body])],
    }
  }
}
