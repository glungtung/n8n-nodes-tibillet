import type { IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, operations } from '../transport'

const R = 'ticket'

export const ticketProperties: INodeProperties[] = [
  operations(R, [{ name: 'Lire (v1, clé admin)', value: 'get', action: 'Lire un billet' }], 'get'),
  field(R, ['get'], {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description:
      "UUID du billet. Ancienne API : la clé doit avoir le droit Billets et appartenir à un admin du lieu. Pour lister ou valider des billets, utiliser la ressource Scan.",
  }),
]

export async function ticket(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation !== 'get') throw fail(ctx, `Opération inconnue : ${operation}`, i)
  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'UUID du billet', i)
  return apiRequest(ctx, API, 'GET', `/api/ticket/${uuid}/`)
}
