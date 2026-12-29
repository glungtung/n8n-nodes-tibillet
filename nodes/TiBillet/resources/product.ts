import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, operations, results } from '../transport'

const R = 'product'

/**
 * Prix au format TiBillet : « 7,5 » donne « 7.5 », vide donne « 0.00 ».
 * TiBillet ne contrôle pas ce champ : un texte (« 5 € ») y provoque une erreur 500.
 * Le tarif est stocké avec 2 décimales, 9999,99 au plus.
 */
export function checkedPrice(ctx: IExecuteFunctions, price: unknown, i: number): string {
  const amount =
    typeof price === 'number' ? price.toFixed(2) : String(price ?? '').trim().replace(',', '.') || '0.00'
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(amount)) {
    throw fail(ctx, `Invalid price: "${price}". Expected a number, for example 5 or 7.50 (9999.99 at most).`, i)
  }
  return amount
}

/**
 * Corps schema.org d'un produit (tarif) rattaché à un événement, prix déjà contrôlé.
 * Catégorie selon le prix : gratuit = « free booking » (réservation confirmée tout de
 * suite), payant = « ticket booking » (billet avec paiement). Ces synonymes anglais
 * sont reconnus quelle que soit la langue du lieu.
 */
export function productBody(
  name: string,
  eventUuid: string,
  amount: string,
  currency: string,
  offerName: string,
): IDataObject {
  const isFree = parseFloat(amount) === 0
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    category: isFree ? 'free booking' : 'ticket booking',
    isRelatedTo: { '@type': 'Event', identifier: eventUuid },
    offers: [{ '@type': 'Offer', name: offerName, price: amount, priceCurrency: currency }],
  }
}

export const productProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Create', value: 'create', action: 'Create a product (rate)' },
      { name: 'Get', value: 'get', action: 'Get a product' },
      { name: 'Get Many', value: 'list', action: 'Get many published products' },
    ],
    'create',
  ),
  field(R, ['get'], {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the product. Its rates are in offers (identifier is the UUID of the rate).',
  }),
  field(R, ['create'], {
    displayName: 'Name',
    name: 'name',
    type: 'string',
    default: '',
    required: true,
    description: 'Name of the product (usually the name of the event or action)',
  }),
  field(R, ['create'], {
    displayName: 'Linked Event (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the event (or action) to link the rate to',
  }),
  field(R, ['create'], {
    displayName: 'Price',
    name: 'price',
    type: 'string',
    default: '0.00',
    description: 'Price of the rate (for example "0.00" for a free registration)',
  }),
  field(R, ['create'], { displayName: 'Currency', name: 'currency', type: 'string', default: 'EUR' }),
  field(R, ['create'], { displayName: 'Rate Name', name: 'offerName', type: 'string', default: 'Inscription' }),
]

export async function product(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'create') {
    const body = productBody(
      ctx.getNodeParameter('name', i) as string,
      cleanId(ctx, ctx.getNodeParameter('eventUuid', i), 'event UUID', i),
      checkedPrice(ctx, ctx.getNodeParameter('price', i, '0.00'), i),
      ctx.getNodeParameter('currency', i, 'EUR') as string,
      ctx.getNodeParameter('offerName', i, 'Inscription') as string,
    )
    return apiRequest(ctx, API, 'POST', '/api/v2/products/', { body })
  }
  if (operation === 'list') return results(await apiRequest(ctx, API, 'GET', '/api/v2/products/'))
  if (operation === 'get') {
    const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'product UUID', i)
    return apiRequest(ctx, API, 'GET', `/api/v2/products/${uuid}/`)
  }
  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
