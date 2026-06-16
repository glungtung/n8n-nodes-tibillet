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
    description: 'Démarre le workflow à chaque webhook de réservation TiBillet',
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
        displayName:
          "Copie l'URL de PRODUCTION de ce déclencheur dans l'admin TiBillet (/adminBaseBillet/webhook/). À chaque réservation validée, TiBillet envoie object, uuid, state, datetime. Filtre le statut (FA/P/V) avec un nœud IF en aval, puis enrichis avec le nœud TiBillet (Réservation : Lire).",
        name: 'notice',
        type: 'notice',
        default: '',
      },
    ],
  }

  async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
    const body = this.getBodyData() as IDataObject
    return {
      workflowData: [this.helpers.returnJsonArray([body])],
    }
  }
}
