import type {
  IDataObject,
  INodeType,
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
} from 'n8n-workflow'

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
          "Copie l'URL de PRODUCTION de ce déclencheur dans l'admin TiBillet (Webhooks), une fois par type. « Réservation confirmée » envoie object, uuid, state, datetime : filtre le statut avec un IF, puis enrichis avec TiBillet (Réservation : Lire). « Adhésion confirmée » envoie toute la fiche, dont custom_form (réponses au formulaire complémentaire, par libellé de question). Elle repart à chaque modification de l'adhésion : enregistrer par uuid (mise à jour, pas ajout). TiBillet attend 2 s au plus et désactive le webhook au premier échec. Le webhook n'est pas signé : l'URL sert de secret, ne pas la diffuser.",
        name: 'notice',
        type: 'notice',
        default: '',
      },
    ],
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
