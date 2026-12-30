import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow'
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow'
import { describeError, fail, type Result } from './transport'
import { event, eventProperties } from './resources/event'
import { membership, membershipProperties } from './resources/membership'
import { product, productProperties } from './resources/product'
import { reservation, reservationProperties } from './resources/reservation'
import { scan, scanProperties } from './resources/scan'
import { ticket, ticketProperties } from './resources/ticket'
import { volunteering, volunteeringProperties } from './resources/volunteering'
import { wallet, walletProperties } from './resources/wallet'

const VOLUNTEERING = ['volunteerTask', 'volunteerPlanning', 'volunteerNeed', 'volunteerSignup']

async function run(ctx: IExecuteFunctions, resource: string, operation: string, i: number): Promise<Result> {
  if (resource === 'event') return event(ctx, operation, i)
  if (resource === 'product') return product(ctx, operation, i)
  if (resource === 'reservation') return reservation(ctx, operation, i)
  if (resource === 'membership') return membership(ctx, operation, i)
  if (resource === 'scan') return scan(ctx, operation, i)
  if (resource === 'wallet') return wallet(ctx, operation, i)
  if (resource === 'ticket') return ticket(ctx, operation, i)
  if (VOLUNTEERING.includes(resource)) return volunteering(ctx, resource, operation, i)
  throw fail(ctx, `Unknown resource: ${resource}`, i)
}

export class TiBillet implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'TiBillet',
    name: 'tiBillet',
    icon: { light: 'file:tibillet.svg', dark: 'file:tibillet.svg' },
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description:
      'Interact with the TiBillet API (events, rates, reservations, memberships, scan, volunteering, wallets)',
    documentationUrl: 'https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/operations.md',
    defaults: { name: 'TiBillet' },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    usableAsTool: true,
    credentials: [
      // Clé API du lieu pour tout, sauf le scan qui demande une clé d'appareil. La liste est
      // écrite en entier car la règle de n8n (une seule credential à la fois) ne lit pas `hide`.
      {
        name: 'tiBilletApi',
        required: true,
        displayOptions: {
          show: {
            resource: [
              'event',
              'membership',
              'product',
              'reservation',
              'ticket',
              'volunteerNeed',
              'volunteerPlanning',
              'volunteerSignup',
              'volunteerTask',
              'wallet',
            ],
          },
        },
      },
      { name: 'tiBilletScanApi', required: true, displayOptions: { show: { resource: ['scan'] } } },
    ],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Event', value: 'event' },
          { name: 'Membership', value: 'membership' },
          { name: 'Product (Rate)', value: 'product' },
          { name: 'Reservation', value: 'reservation' },
          { name: 'Scan (Access Control)', value: 'scan' },
          { name: 'Ticket (Legacy API)', value: 'ticket' },
          { name: 'Volunteer Registration', value: 'volunteerSignup' },
          { name: 'Volunteer Schedule', value: 'volunteerPlanning' },
          { name: 'Volunteer Slot', value: 'volunteerNeed' },
          { name: 'Volunteer Task', value: 'volunteerTask' },
          { name: 'Wallet', value: 'wallet' },
        ],
        default: 'event',
      },
      ...eventProperties,
      ...productProperties,
      ...reservationProperties,
      ...membershipProperties,
      ...scanProperties,
      ...volunteeringProperties,
      ...walletProperties,
      ...ticketProperties,
    ],
  }

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData()
    const out: INodeExecutionData[] = []

    for (let i = 0; i < items.length; i++) {
      try {
        const resource = this.getNodeParameter('resource', i) as string
        const operation = this.getNodeParameter('operation', i) as string
        const data = await run(this, resource, operation, i)
        // Une liste donne un item par entrée, rattaché à l'item d'origine.
        const entries: IDataObject[] = Array.isArray(data) ? data : [data ?? {}]
        for (const entry of entries) out.push({ json: entry, pairedItem: { item: i } })
      } catch (error) {
        // Message de TiBillet (ex : « Nombre de places disponibles : 1 ») plutôt que le
        // générique « Bad request », et code HTTP (stable) pour brancher la suite dessus.
        const { message, statusCode } = describeError(error)
        if (this.continueOnFail()) {
          // n8n n'envoie vers la sortie d'erreur que les items dont `error` est le seul champ.
          const toErrorOutput = this.getNode().onError === 'continueErrorOutput'
          out.push({ json: toErrorOutput ? { error: message } : { error: message, statusCode }, pairedItem: { item: i } })
          continue
        }
        throw new NodeOperationError(this.getNode(), message, { itemIndex: i })
      }
    }

    return [out]
  }
}
