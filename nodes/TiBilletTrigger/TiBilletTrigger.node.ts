import type {
  IDataObject,
  IHookFunctions,
  INodeType,
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
} from 'n8n-workflow'
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow'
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
        ? 'This TiBillet instance cannot create webhooks through the API yet (error 404). Remove the credential from this trigger, then copy its production URL into the TiBillet admin (Webhooks).'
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
    icon: { light: 'file:tibillet.svg', dark: 'file:tibillet.svg' },
    group: ['trigger'],
    version: 1,
    subtitle: '={{$parameter["events"]}}',
    description: 'Starts the workflow on each TiBillet webhook (confirmed reservation or membership)',
    documentationUrl: 'https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/trigger.md',
    eventTriggerDescription: '',
    defaults: { name: 'TiBillet Trigger' },
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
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
        displayName: 'Events',
        name: 'events',
        type: 'options',
        options: [
          { name: 'Reservations and Memberships', value: 'all' },
          { name: 'Reservations', value: 'reservation' },
          { name: 'Memberships', value: 'membership' },
        ],
        default: 'all',
        description:
          'Webhooks of the other type are acknowledged without starting the workflow (object field of the webhook)',
      },
      {
        displayName:
          'With a credential (the key needs the "Webhooks" right), the webhooks are created when the workflow is activated and deleted when it is stopped. Without a credential, copy the PRODUCTION URL of this trigger into the TiBillet admin (Webhooks), once per type. "Confirmed booking" sends object, uuid, state, datetime: filter on state with an If node, then get the details with the TiBillet node (Reservation, Get). "Confirmed subscription" sends the whole membership, including custom_form (answers to the custom form, by question label). It is sent again each time the membership changes: save it by uuid (update, do not append). TiBillet waits 2 seconds at most and turns the webhook off at the first failure. The webhook is not signed: the URL acts as a secret, do not share it.',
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
