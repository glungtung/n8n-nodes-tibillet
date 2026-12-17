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
      throw fail(ctx, `${label} : JSON invalide.`, i)
    }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw fail(ctx, `${label} : un objet JSON est attendu, par exemple {"taille": "M"}.`, i)
  }
  return Object.fromEntries(Object.entries(parsed as IDataObject).filter(([, entry]) => entry !== null && entry !== undefined))
}

export const customFormDescription =
  "Réponses au formulaire complémentaire du produit. Clé = libellé de la question en minuscules, sans accents ni ponctuation, espaces remplacés par des tirets (« Taille de t-shirt » donne taille-de-t-shirt). Valeur = texte, ou true / false pour un oui/non. Une question à choix multiples n'accepte qu'une seule réponse par l'API. Une clé inconnue est ignorée par TiBillet, sans erreur."

export const reservationProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Créer', value: 'create', action: 'Créer une réservation' },
      { name: 'Lire', value: 'get', action: 'Lire une réservation' },
      { name: 'Lister', value: 'list', action: 'Lister les réservations' },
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
    placeholder: 'nom@exemple.fr',
    description: 'Email de la personne qui réserve',
  }),
  field(R, ['create'], {
    displayName: 'Tarif (UUID)',
    name: 'priceUuid',
    type: 'string',
    default: '',
    required: true,
    description:
      "UUID du tarif (price) à réserver, côté TiBillet. Tarif payant : renseigner « Déjà payé », sinon la réservation reste en attente et TiBillet ne renvoie pas de lien de paiement.",
  }),
  field(R, ['create'], {
    displayName: 'Événement (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    description: "UUID de l'événement (ou de l'action) réservé. Vide : déduit du tarif s'il n'est proposé que sur un événement à venir.",
  }),
  field(R, ['create'], {
    displayName: 'Quantité',
    name: 'quantity',
    type: 'number',
    default: 1,
    typeOptions: { minValue: 1, maxValue: 50 },
  }),
  field(R, ['create'], {
    displayName: 'Champs additionnels',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      {
        displayName: 'Formulaire complémentaire (JSON)',
        name: 'customForm',
        type: 'json',
        default: '{}',
        description: customFormDescription,
      },
      {
        displayName: 'Déjà payé (sur place)',
        name: 'paymentMethod',
        type: 'options',
        options: [
          { name: 'Espèces', value: 'cash' },
          { name: 'Carte bancaire', value: 'card' },
        ],
        default: 'cash',
        description: 'Billet payant réglé hors TiBillet : la réservation est validée tout de suite',
      },
    ],
  }),
  field(R, ['list'], {
    displayName: 'Événement (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    description: "Ne garder que les réservations de cet événement. Vide : toutes les réservations du lieu (les plus récentes d'abord).",
  }),
]

export async function reservation(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'create') {
    const add = ctx.getNodeParameter('additionalFields', i, {}) as IDataObject
    const properties: IDataObject[] = [
      // Gratuit : confirmé tout de suite. Payant : sans effet, la réservation attend son paiement.
      { '@type': 'PropertyValue', name: 'confirmed', value: true },
    ]
    const customForm = jsonObject(ctx, add.customForm, 'Formulaire complémentaire', i)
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
    const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'UUID de la réservation', i)
    return apiRequest(ctx, API, 'GET', `/api/v2/reservations/${uuid}/`)
  }

  if (operation === 'list') {
    const eventUuid = String(ctx.getNodeParameter('eventUuid', i, '') ?? '').trim()
    const qs: IDataObject = eventUuid ? { event: eventUuid } : {}
    return results(await apiRequest(ctx, API, 'GET', '/api/v2/reservations/', { qs }))
  }

  throw fail(ctx, `Opération inconnue : ${operation}`, i)
}
