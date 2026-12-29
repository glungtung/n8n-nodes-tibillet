import type { IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, fail, field, operations } from '../transport'

const R = 'wallet'

export const walletProperties: INodeProperties[] = [
  operations(R, [{ name: 'Refill', value: 'refill', action: 'Refill a wallet' }], 'refill'),
  field(R, ['refill'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'name@email.com',
  }),
  field(R, ['refill'], {
    displayName: 'Asset (UUID)',
    name: 'asset',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the asset to refill (gift currency, time currency or loyalty points). The API key must be allowed to use this asset.',
  }),
  field(R, ['refill'], {
    displayName: 'Amount',
    name: 'amount',
    type: 'number',
    default: 1,
    required: true,
    typeOptions: { minValue: 1, maxValue: 10000 },
    description: 'Whole number, in hundredths of the asset (100 adds 1.00 to the wallet), 10000 at most',
  }),
  field(R, ['refill'], {
    displayName: 'Idempotency Key',
    name: 'idempotencyKey',
    type: 'string',
    default: '',
    required: true,
    description:
      'Unique identifier of this refill, for example the uuid of the validated registration. A replay with the same key does not refill twice (alreadyCredited is true).',
  }),
]

export async function wallet(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation !== 'refill') throw fail(ctx, `Unknown operation: ${operation}`, i)
  const idempotencyKey = String(ctx.getNodeParameter('idempotencyKey', i, '') ?? '').trim()
  if (!idempotencyKey) {
    throw fail(ctx, 'Idempotency Key is required: TiBillet refuses a refill without one (for example the uuid of the registration).', i)
  }
  const response = await apiRequest(ctx, API, 'POST', '/api/v2/wallet-refills/', {
    body: {
      email: ctx.getNodeParameter('email', i),
      asset: ctx.getNodeParameter('asset', i),
      amount: ctx.getNodeParameter('amount', i),
    },
    headers: { 'Idempotency-Key': idempotencyKey },
    fullResponse: true,
  })
  // 201 : crédit fait. 208 : même clé et même demande déjà traitées, rien de recrédité.
  return { ...(response?.body ?? {}), alreadyCredited: response?.statusCode === 208 }
}
