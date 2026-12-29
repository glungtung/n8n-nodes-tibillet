import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, deleted, describeError, fail, field, operations, results } from '../transport'
import { checkedPrice, productBody } from './product'

const R = 'event'

/**
 * Type d'événement du node, traduit en @type schema.org (lu par TiBillet à la création).
 * TiBillet en déduit la catégorie (Event = Chantier, MusicEvent = Concert…).
 * « action » : un Event avec un parent (superEvent), que TiBillet classe en Action.
 */
const SCHEMA_TYPES: Record<string, string> = {
  chantier: 'Event',
  action: 'Event',
  concert: 'MusicEvent',
  conference: 'EducationEvent',
  reunion: 'SocialEvent',
  festival: 'Festival',
  restauration: 'FoodEvent',
}

const CANCELLED = 'https://schema.org/EventCancelled'
const SCHEDULED = 'https://schema.org/EventScheduled'

function keywords(value: unknown): string[] {
  return String(value ?? '')
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean)
}

export const eventProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Create', value: 'create', action: 'Create an event (with an optional rate)' },
      {
        name: 'Delete',
        value: 'delete',
        action: 'Delete an event',
        description:
          'Also deletes its actions. TiBillet refuses if a reservation exists, even a cancelled one: use "Unpublish" instead.',
      },
      { name: 'Get', value: 'get', action: 'Get an event' },
      { name: 'Get Many', value: 'list', action: 'Get many published events' },
      { name: 'Link Product', value: 'linkProduct', action: 'Link a product to an event' },
      { name: 'Republish', value: 'publish', action: 'Republish an event' },
      { name: 'Unpublish (Cancel)', value: 'cancel', action: 'Unpublish an event' },
      { name: 'Update', value: 'update', action: 'Update an event' },
    ],
    'create',
  ),
  field(R, ['get', 'update', 'cancel', 'publish', 'linkProduct', 'delete'], {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the event (or its slug, except for Delete and Link Product)',
  }),
  field(R, ['create'], { displayName: 'Name', name: 'name', type: 'string', default: '', required: true }),
  field(R, ['create'], {
    displayName: 'Start Date',
    name: 'startDate',
    type: 'dateTime',
    default: '',
    required: true,
  }),
  field(R, ['create'], {
    displayName: 'Registration Price',
    name: 'ticketPrice',
    type: 'string',
    default: '',
    placeholder: '0.00',
    description:
      'Leave empty for no registration. A value also creates a rate linked to the event: "0.00" is free (confirmed without payment), a value above 0 is paid (on the TiBillet website). Returns tarif_uuid. Ignored if "Shared Rate to Link" is set. If the rate cannot be created, the event is deleted.',
  }),
  field(R, ['create'], {
    displayName: 'Shared Rate to Link (Product UUID)',
    name: 'linkProductId',
    type: 'string',
    default: '',
    description:
      'UUID of an existing product (rate) to reuse: the event is linked to it through link-product, so no orphan rate is created. Takes priority over "Registration Price". Returns tarif_uuid.',
  }),
  field(R, ['create'], {
    displayName: 'Additional Fields',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
      { displayName: 'End Date', name: 'endDate', type: 'dateTime', default: '' },
      {
        displayName: 'Keywords',
        name: 'keywords',
        type: 'string',
        default: '',
        placeholder: 'garden, workshop',
        description: 'Tags, separated by commas',
      },
      { displayName: 'Maximum Capacity', name: 'maximumAttendeeCapacity', type: 'number', default: 0 },
      {
        displayName: 'Parent Event (UUID)',
        name: 'superEvent',
        type: 'string',
        default: '',
        description: 'UUID of the parent event, for an action linked to a workcamp',
      },
      {
        displayName: 'Private',
        name: 'private',
        type: 'boolean',
        default: false,
        description: 'Whether the event stays private (not shared with the other venues)',
      },
      {
        displayName: 'Short Description',
        name: 'disambiguatingDescription',
        type: 'string',
        default: '',
        description: 'Summary shown on the event card (250 characters at most)',
      },
      {
        displayName: 'Type',
        name: 'additionalType',
        type: 'options',
        options: [
          { name: 'Action (Volunteering, With Parent)', value: 'action' },
          { name: 'Catering', value: 'restauration' },
          { name: 'Concert', value: 'concert' },
          { name: 'Conference', value: 'conference' },
          { name: 'Festival', value: 'festival' },
          { name: 'Meeting', value: 'reunion' },
          { name: 'Workcamp', value: 'chantier' },
        ],
        default: 'chantier',
        description: 'An action needs a parent event. A workcamp with a parent becomes an action.',
      },
      {
        displayName: 'Unpublished',
        name: 'unpublished',
        type: 'boolean',
        default: false,
        description: 'Whether to create the event without publishing it (draft)',
      },
    ],
  }),
  field(R, ['list'], {
    displayName: 'Filters',
    name: 'filters',
    type: 'collection',
    placeholder: 'Add Filter',
    default: {},
    options: [
      {
        displayName: 'Upcoming Only',
        name: 'onlyFuture',
        type: 'boolean',
        default: true,
        description: 'Whether to keep only upcoming events (starting from yesterday)',
      },
      {
        displayName: 'Within the Next N Days',
        name: 'nextDays',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: 366 },
        default: 30,
        description: 'Takes priority over "Upcoming Only"',
      },
      {
        displayName: 'Search Text',
        name: 'search',
        type: 'string',
        default: '',
        description: 'Searched in the name and the descriptions',
      },
    ],
  }),
  field(R, ['update'], {
    displayName: 'Update Fields',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
      { displayName: 'End Date', name: 'endDate', type: 'dateTime', default: '' },
      {
        displayName: 'Keywords',
        name: 'keywords',
        type: 'string',
        default: '',
        description: 'Replace all the current tags (separated by commas)',
      },
      { displayName: 'Maximum Capacity', name: 'maximumAttendeeCapacity', type: 'number', default: 0 },
      { displayName: 'Name', name: 'name', type: 'string', default: '', description: 'Also changes the slug' },
      {
        displayName: 'Short Description',
        name: 'disambiguatingDescription',
        type: 'string',
        default: '',
      },
      { displayName: 'Start Date', name: 'startDate', type: 'dateTime', default: '' },
      {
        displayName: 'Status',
        name: 'eventStatus',
        type: 'options',
        options: [
          { name: 'Scheduled (Published)', value: 'EventScheduled' },
          { name: 'Cancelled (Unpublished)', value: 'EventCancelled' },
        ],
        default: 'EventScheduled',
      },
    ],
  }),
  field(R, ['linkProduct'], {
    displayName: 'Product (UUID)',
    name: 'productId',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the product (rate) to offer on the event. Returns tarif_uuid.',
  }),
]

/**
 * Rattache un produit existant à l'événement. Renvoie l'événement à jour et l'uuid
 * de la première offre du produit (le tarif à donner pour réserver).
 */
async function linkProduct(
  ctx: IExecuteFunctions,
  eventId: string,
  productId: string,
): Promise<{ linked: IDataObject; tarifUuid: string }> {
  const linked = await apiRequest(ctx, API, 'POST', `/api/v2/events/${eventId}/link-product/`, {
    body: { productId },
  })
  const product = await apiRequest(ctx, API, 'GET', `/api/v2/products/${productId}/`)
  return { linked, tarifUuid: product?.offers?.[0]?.identifier ?? '' }
}

async function create(ctx: IExecuteFunctions, i: number): Promise<IDataObject> {
  const add = ctx.getNodeParameter('additionalFields', i, {}) as IDataObject
  const name = ctx.getNodeParameter('name', i) as string
  const body: IDataObject = { name, startDate: ctx.getNodeParameter('startDate', i) }
  const rawType = String(add.additionalType ?? '').trim()
  // « Conférence » ou « conference » : même type (valeur venue d'une expression).
  const type = rawType.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const superEvent = String(add.superEvent ?? '').trim()
  if (type === 'action' && !superEvent) {
    throw fail(ctx, 'An action must have a parent event ("Parent Event" field).', i)
  }
  if (SCHEMA_TYPES[type]) body['@type'] = SCHEMA_TYPES[type]
  // Autre valeur : transmise telle quelle comme libellé de catégorie TiBillet (ex : volontariat).
  else if (rawType) body.additionalType = rawType
  if (add.endDate) body.endDate = add.endDate
  // superEvent seulement si renseigné : un événement sans parent reste de premier niveau.
  if (superEvent) body.superEvent = superEvent
  if (add.maximumAttendeeCapacity) body.maximumAttendeeCapacity = add.maximumAttendeeCapacity
  if (add.description) body.description = add.description
  if (add.disambiguatingDescription) body.disambiguatingDescription = add.disambiguatingDescription
  if (add.keywords) body.keywords = keywords(add.keywords)
  if (add.unpublished) body.eventStatus = CANCELLED
  if (add.private) body.audience = { '@type': 'Audience', audienceType: 'private' }

  // Tarif d'inscription : produit partagé existant (link-product), ou tarif dédié créé ici.
  // Contrôlé avant de créer l'événement, pour ne pas en créer un pour rien.
  const linkProductId = String(ctx.getNodeParameter('linkProductId', i, '') ?? '').trim()
  const productId = linkProductId ? cleanId(ctx, linkProductId, 'shared rate', i) : ''
  const rawPrice = ctx.getNodeParameter('ticketPrice', i, '')
  const price = !productId && String(rawPrice ?? '').trim() !== '' ? checkedPrice(ctx, rawPrice, i) : ''

  const event = await apiRequest(ctx, API, 'POST', '/api/v2/events/', { body })
  const eventId = String(event?.identifier ?? '')
  if (!eventId) return event

  if (!productId && !price) return event
  try {
    if (productId) {
      event.tarif_uuid = (await linkProduct(ctx, eventId, productId)).tarifUuid
    } else {
      const product = await apiRequest(ctx, API, 'POST', '/api/v2/products/', {
        body: productBody(name, eventId, price, 'EUR', 'Inscription'),
      })
      event.tarif_uuid = product?.offers?.[0]?.identifier ?? ''
    }
  } catch (error) {
    // Pas d'événement sans tarif : on le retire, pour qu'un nouvel essai reparte de zéro.
    const reason = describeError(error).message
    try {
      await apiRequest(ctx, API, 'DELETE', `/api/v2/events/${eventId}/`)
    } catch {
      throw fail(
        ctx,
        `The rate could not be created (${reason}) and the event ${eventId} could not be deleted: delete it in TiBillet.`,
        i,
      )
    }
    throw fail(ctx, `The rate could not be created (${reason}). The event was deleted.`, i)
  }
  return event
}

export async function event(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'create') return create(ctx, i)

  if (operation === 'list') {
    const filters = ctx.getNodeParameter('filters', i, {}) as IDataObject
    const qs: IDataObject = {}
    if (filters.nextDays) qs.next_days = filters.nextDays
    else if (filters.onlyFuture) qs.only_futur = 1
    if (filters.search) qs.filter = filters.search
    return results(await apiRequest(ctx, API, 'GET', '/api/v2/events/', { qs }))
  }

  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'event UUID', i)
  const path = `/api/v2/events/${uuid}/`

  if (operation === 'get') return apiRequest(ctx, API, 'GET', path)

  if (operation === 'update') {
    const fields = ctx.getNodeParameter('updateFields', i, {}) as IDataObject
    const body: IDataObject = {}
    for (const key of ['name', 'startDate', 'endDate', 'description', 'disambiguatingDescription']) {
      if (fields[key] !== undefined && fields[key] !== '') body[key] = fields[key]
    }
    if (fields.maximumAttendeeCapacity !== undefined) body.maximumAttendeeCapacity = fields.maximumAttendeeCapacity
    if (fields.keywords !== undefined) body.keywords = keywords(fields.keywords)
    if (fields.eventStatus) body.eventStatus = `https://schema.org/${fields.eventStatus as string}`
    if (Object.keys(body).length === 0) throw fail(ctx, 'No field to update.', i)
    return apiRequest(ctx, API, 'PATCH', path, { body })
  }

  if (operation === 'cancel') return apiRequest(ctx, API, 'PATCH', path, { body: { eventStatus: CANCELLED } })
  if (operation === 'publish') return apiRequest(ctx, API, 'PATCH', path, { body: { eventStatus: SCHEDULED } })

  if (operation === 'linkProduct') {
    const productId = cleanId(ctx, ctx.getNodeParameter('productId', i), 'product UUID', i)
    const { linked, tarifUuid } = await linkProduct(ctx, uuid, productId)
    return { ...linked, tarif_uuid: tarifUuid }
  }

  if (operation === 'delete') {
    try {
      return deleted(await apiRequest(ctx, API, 'DELETE', path), uuid)
    } catch (error) {
      // Une réservation protège l'événement en base, et TiBillet répond 500 sans explication.
      const { message, statusCode } = describeError(error)
      throw fail(
        ctx,
        statusCode === 500
          ? 'TiBillet refused the deletion (error 500): the event, or one of its actions, probably already has a reservation (even a cancelled one). Use "Unpublish" instead.'
          : message,
        i,
        statusCode,
      )
    }
  }

  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
