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
      { name: 'Créer', value: 'create', action: 'Créer un événement (avec tarif optionnel)' },
      { name: 'Lister', value: 'list', action: 'Lister les événements publiés' },
      { name: 'Lire', value: 'get', action: 'Lire un événement' },
      { name: 'Modifier', value: 'update', action: 'Modifier un événement' },
      { name: 'Dépublier (annuler)', value: 'cancel', action: 'Dépublier un événement' },
      { name: 'Republier', value: 'publish', action: 'Republier un événement' },
      { name: 'Lier un produit', value: 'linkProduct', action: 'Lier un produit à un événement' },
      {
        name: 'Supprimer',
        value: 'delete',
        action: 'Supprimer un événement',
        description:
          "Supprime aussi ses actions. Refusé par TiBillet si une réservation existe, même annulée : utiliser alors « Dépublier ».",
      },
    ],
    'create',
  ),
  field(R, ['get', 'update', 'cancel', 'publish', 'linkProduct', 'delete'], {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description: "UUID de l'événement (ou son slug, sauf pour Supprimer et Lier un produit)",
  }),
  field(R, ['create'], { displayName: 'Nom', name: 'name', type: 'string', default: '', required: true }),
  field(R, ['create'], {
    displayName: 'Date de début',
    name: 'startDate',
    type: 'dateTime',
    default: '',
    required: true,
  }),
  field(R, ['create'], {
    displayName: "Prix d'inscription",
    name: 'ticketPrice',
    type: 'string',
    default: '',
    placeholder: '0.00',
    description:
      "Laisser vide = aucune inscription. Renseigner crée aussi un tarif rattaché : « 0.00 » = gratuit (confirmé sans paiement), une valeur > 0 = payant (à régler sur le site TiBillet). Renvoie tarif_uuid. Ignoré si « Tarif partagé à lier » est renseigné. Si le tarif échoue, l'événement est supprimé.",
  }),
  field(R, ['create'], {
    displayName: 'Tarif partagé à lier (UUID produit)',
    name: 'linkProductId',
    type: 'string',
    default: '',
    description:
      "UUID d'un produit (tarif) EXISTANT à réutiliser : l'événement est rattaché à ce produit via link-product (aucun tarif orphelin). Prioritaire sur « Prix d'inscription ». Renvoie tarif_uuid.",
  }),
  field(R, ['create'], {
    displayName: 'Champs additionnels',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      { displayName: 'Date de fin', name: 'endDate', type: 'dateTime', default: '' },
      {
        displayName: 'Type',
        name: 'additionalType',
        type: 'options',
        options: [
          { name: 'Chantier', value: 'chantier' },
          { name: 'Action (bénévolat, avec parent)', value: 'action' },
          { name: 'Concert', value: 'concert' },
          { name: 'Conférence', value: 'conference' },
          { name: 'Réunion', value: 'reunion' },
          { name: 'Festival', value: 'festival' },
          { name: 'Restauration', value: 'restauration' },
        ],
        default: 'chantier',
        description: 'Une action demande un événement parent. Un chantier avec un parent devient une action.',
      },
      {
        displayName: 'Événement parent (UUID)',
        name: 'superEvent',
        type: 'string',
        default: '',
        description: "UUID de l'événement parent, pour une action rattachée à un chantier",
      },
      { displayName: 'Jauge max', name: 'maximumAttendeeCapacity', type: 'number', default: 0 },
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
      {
        displayName: 'Description courte',
        name: 'disambiguatingDescription',
        type: 'string',
        default: '',
        description: "Résumé affiché sur la carte de l'événement (250 caractères au plus)",
      },
      {
        displayName: 'Mots-clés',
        name: 'keywords',
        type: 'string',
        default: '',
        placeholder: 'jardin, atelier',
        description: 'Étiquettes, séparées par des virgules',
      },
      {
        displayName: 'Non publié',
        name: 'unpublished',
        type: 'boolean',
        default: false,
        description: "Whether to create the event without publishing it (brouillon)",
      },
      {
        displayName: 'Privé',
        name: 'private',
        type: 'boolean',
        default: false,
        description: "Whether the event stays private (non fédéré vers les autres lieux)",
      },
    ],
  }),
  field(R, ['list'], {
    displayName: 'Filtres',
    name: 'filters',
    type: 'collection',
    placeholder: 'Ajouter un filtre',
    default: {},
    options: [
      {
        displayName: 'À venir seulement',
        name: 'onlyFuture',
        type: 'boolean',
        default: true,
        description: "Whether to keep only upcoming events (depuis la veille)",
      },
      {
        displayName: 'Dans les N prochains jours',
        name: 'nextDays',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: 366 },
        default: 30,
        description: "Prioritaire sur « À venir seulement »",
      },
      {
        displayName: 'Texte recherché',
        name: 'search',
        type: 'string',
        default: '',
        description: 'Cherché dans le nom et les descriptions',
      },
    ],
  }),
  field(R, ['update'], {
    displayName: 'Champs à modifier',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      { displayName: 'Nom', name: 'name', type: 'string', default: '', description: 'Change aussi le slug' },
      { displayName: 'Date de début', name: 'startDate', type: 'dateTime', default: '' },
      { displayName: 'Date de fin', name: 'endDate', type: 'dateTime', default: '' },
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
      {
        displayName: 'Description courte',
        name: 'disambiguatingDescription',
        type: 'string',
        default: '',
      },
      { displayName: 'Jauge max', name: 'maximumAttendeeCapacity', type: 'number', default: 0 },
      {
        displayName: 'Mots-clés',
        name: 'keywords',
        type: 'string',
        default: '',
        description: 'Remplacent toutes les étiquettes actuelles (séparées par des virgules)',
      },
      {
        displayName: 'Statut',
        name: 'eventStatus',
        type: 'options',
        options: [
          { name: 'Programmé (publié)', value: 'EventScheduled' },
          { name: 'Annulé (dépublié)', value: 'EventCancelled' },
        ],
        default: 'EventScheduled',
      },
    ],
  }),
  field(R, ['linkProduct'], {
    displayName: 'Produit (UUID)',
    name: 'productId',
    type: 'string',
    default: '',
    required: true,
    description: "UUID du produit (tarif) à proposer sur l'événement. Renvoie tarif_uuid.",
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
    throw fail(ctx, 'Une action doit avoir un événement parent (champ « Événement parent »).', i)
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
  const productId = linkProductId ? cleanId(ctx, linkProductId, 'Tarif partagé', i) : ''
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
        `Le tarif n'a pas pu être créé (${reason}) et l'événement ${eventId} n'a pas pu être supprimé : à supprimer dans TiBillet.`,
        i,
      )
    }
    throw fail(ctx, `Le tarif n'a pas pu être créé (${reason}). L'événement a été supprimé.`, i)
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

  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), "UUID de l'événement", i)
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
    if (Object.keys(body).length === 0) throw fail(ctx, 'Aucun champ à modifier.', i)
    return apiRequest(ctx, API, 'PATCH', path, { body })
  }

  if (operation === 'cancel') return apiRequest(ctx, API, 'PATCH', path, { body: { eventStatus: CANCELLED } })
  if (operation === 'publish') return apiRequest(ctx, API, 'PATCH', path, { body: { eventStatus: SCHEDULED } })

  if (operation === 'linkProduct') {
    const productId = cleanId(ctx, ctx.getNodeParameter('productId', i), 'UUID du produit', i)
    const { linked, tarifUuid } = await linkProduct(ctx, uuid, productId)
    return { ...linked, tarif_uuid: tarifUuid }
  }

  if (operation === 'delete') {
    try {
      return deleted(await apiRequest(ctx, API, 'DELETE', path), uuid)
    } catch (error) {
      // Une réservation protège l'événement en base, et TiBillet répond 500 sans explication.
      if (describeError(error).statusCode !== 500) throw error
      throw fail(
        ctx,
        "Suppression refusée par TiBillet (erreur 500) : l'événement, ou une de ses actions, a sans doute déjà une réservation (même annulée). Utiliser « Dépublier » à la place.",
        i,
        500,
      )
    }
  }

  throw fail(ctx, `Opération inconnue : ${operation}`, i)
}
