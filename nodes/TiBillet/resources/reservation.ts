import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, operations, results } from '../transport'

const R = 'reservation'

/**
 * Un objet JSON reçu d'un champ n8n de type json (texte ou objet), sans ses valeurs vides :
 * TiBillet enregistrerait un null (cellule vide dans Grist) comme le texte « None ».
 */
export function jsonObject(ctx: IExecuteFunctions, value: unknown, label: string, i: number): IDataObject {
  if (value === undefined || value === null || value === '') return {}
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      throw fail(ctx, `${label}: invalid JSON.`, i)
    }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw fail(ctx, `${label}: a JSON object is expected, for example {"size": "M"}.`, i)
  }
  return Object.fromEntries(Object.entries(parsed as IDataObject).filter(([, entry]) => entry !== null && entry !== undefined))
}

export const customFormDescription =
  'Answers to the custom form of the product. The key is the question label in lowercase, without accents or punctuation, with hyphens instead of spaces ("T-shirt size" becomes t-shirt-size). The value is a text, or true / false for a yes/no question. A multiple choice question accepts only one answer through the API. TiBillet ignores an unknown key without raising an error.'

export const reservationProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Create', value: 'create', action: 'Create a reservation' },
      { name: 'Get', value: 'get', action: 'Get a reservation' },
      { name: 'Get Many', value: 'list', action: 'Get many reservations' },
    ],
    'get',
  ),
  field(R, ['get'], { displayName: 'UUID', name: 'uuid', type: 'string', default: '', required: true }),
  field(R, ['create'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'name@email.com',
    description: 'Email of the person who books',
  }),
  field(R, ['create'], {
    displayName: 'Rate (UUID)',
    name: 'priceUuid',
    type: 'string',
    default: '',
    required: true,
    description:
      'UUID of the TiBillet rate (price) to book. For a paid rate, set "Already Paid", otherwise the reservation stays pending and TiBillet returns no payment link.',
  }),
  field(R, ['create'], {
    displayName: 'Event (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    description: 'UUID of the event (or action) to book. If empty, TiBillet finds it from the rate, as long as only one upcoming event offers that rate.',
  }),
  field(R, ['create'], {
    displayName: 'Quantity',
    name: 'quantity',
    type: 'number',
    default: 1,
    typeOptions: { minValue: 1, maxValue: 50 },
  }),
  field(R, ['create'], {
    displayName: 'Additional Fields',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      {
        displayName: 'Custom Form (JSON)',
        name: 'customForm',
        type: 'json',
        default: '{}',
        description: customFormDescription,
      },
      {
        displayName: 'Already Paid (On Site)',
        name: 'paymentMethod',
        type: 'options',
        options: [
          { name: 'Cash', value: 'cash' },
          { name: 'Bank Card', value: 'card' },
        ],
        default: 'cash',
        description: 'Paid ticket settled outside TiBillet: the reservation is validated right away',
      },
    ],
  }),
  field(R, ['list'], {
    displayName: 'Event (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    description: 'Keep only the reservations of this event. If empty, returns all the reservations of the venue (most recent first).',
  }),
]

export async function reservation(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'create') {
    const add = ctx.getNodeParameter('additionalFields', i, {}) as IDataObject
    const properties: IDataObject[] = []
    // Gratuit : confirmé tout de suite. Payant : sans effet, la réservation attend son paiement.
    properties.push({ '@type': 'PropertyValue', name: 'confirmed', value: true })
    const customForm = jsonObject(ctx, add.customForm, 'Custom form', i)
    if (Object.keys(customForm).length > 0) {
      properties.push({ '@type': 'PropertyValue', name: 'customForm', value: customForm })
    }
    if (add.paymentMethod) {
      properties.push({ '@type': 'PropertyValue', name: 'paymentMethod', value: add.paymentMethod })
    }
    const body: IDataObject = {
      '@context': 'https://schema.org',
      '@type': 'Reservation',
      underName: { '@type': 'Person', email: ctx.getNodeParameter('email', i) },
      reservedTicket: [
        {
          '@type': 'Ticket',
          identifier: ctx.getNodeParameter('priceUuid', i),
          ticketQuantity: ctx.getNodeParameter('quantity', i, 1),
        },
      ],
      additionalProperty: properties,
    }
    const eventUuid = String(ctx.getNodeParameter('eventUuid', i, '') ?? '').trim()
    if (eventUuid) body.reservationFor = { '@type': 'Event', identifier: eventUuid }
    return apiRequest(ctx, API, 'POST', '/api/v2/reservations/', { body })
  }

  if (operation === 'get') {
    const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'reservation UUID', i)
    return apiRequest(ctx, API, 'GET', `/api/v2/reservations/${uuid}/`)
  }

  if (operation === 'list') {
    const eventUuid = String(ctx.getNodeParameter('eventUuid', i, '') ?? '').trim()
    const qs: IDataObject = eventUuid ? { event: eventUuid } : {}
    return results(await apiRequest(ctx, API, 'GET', '/api/v2/reservations/', { qs }))
  }

  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
