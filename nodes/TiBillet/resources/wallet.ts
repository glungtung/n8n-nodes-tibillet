import type { IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, fail, field, operations } from '../transport'

const R = 'wallet'

export const walletProperties: INodeProperties[] = [
  operations(R, [{ name: 'Créditer', value: 'refill', action: 'Créditer un portefeuille' }], 'refill'),
  field(R, ['refill'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'nom@exemple.fr',
  }),
  field(R, ['refill'], {
    displayName: 'Asset (UUID)',
    name: 'asset',
    type: 'string',
    default: '',
    required: true,
    description: "UUID de l'actif à créditer (monnaie cadeau ou monnaie temps). La clé API doit avoir le droit sur cet actif.",
  }),
  field(R, ['refill'], {
    displayName: 'Montant',
    name: 'amount',
    type: 'number',
    default: 1,
    required: true,
    typeOptions: { minValue: 1, maxValue: 10000 },
    description: "Entier, en unité brute de l'actif (transmis tel quel à Fedow, 10000 au plus)",
  }),
  field(R, ['refill'], {
    displayName: 'Idempotency Key',
    name: 'idempotencyKey',
    type: 'string',
    default: '',
    required: true,
    description:
      "Obligatoire. Identifiant unique de ce crédit (ex : uuid de l'inscription validée) : un rejeu avec la même clé ne crédite pas deux fois (alreadyCredited = true).",
  }),
]

export async function wallet(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation !== 'refill') throw fail(ctx, `Opération inconnue : ${operation}`, i)
  const idempotencyKey = String(ctx.getNodeParameter('idempotencyKey', i, '') ?? '').trim()
  if (!idempotencyKey) {
    throw fail(ctx, "Idempotency Key obligatoire : TiBillet refuse un crédit sans (ex : uuid de l'inscription).", i)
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
