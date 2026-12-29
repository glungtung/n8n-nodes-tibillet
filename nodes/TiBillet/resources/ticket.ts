import type { IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, operations } from '../transport'

const R = 'ticket'

export const ticketProperties: INodeProperties[] = [
  operations(R, [{ name: 'Get (V1, Admin Key)', value: 'get', action: 'Get a ticket' }], 'get'),
  field(R, ['get'], {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description:
      'UUID of the ticket. Legacy API: the key must have the Tickets right and belong to an admin of the venue. To list or validate tickets, use the Scan resource.',
  }),
]

export async function ticket(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation !== 'get') throw fail(ctx, `Unknown operation: ${operation}`, i)
  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'ticket UUID', i)
  return apiRequest(ctx, API, 'GET', `/api/ticket/${uuid}/`)
}
