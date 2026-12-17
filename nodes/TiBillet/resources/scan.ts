import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { SCAN, apiRequest, fail, field, operations, results } from '../transport'

const R = 'scan'

/** Taille de page maximale acceptée par /scan/list_tickets/. */
const MAX_PAGE_SIZE = 200

/**
 * Retire qrcode_data des billets : c'est un QR signé qui permet de copier un billet.
 * Il n'a rien à faire dans l'historique des exécutions n8n.
 */
function withoutQr(tickets: IDataObject[]): IDataObject[] {
  return tickets.map(({ qrcode_data: _qr, ...ticket }) => ticket)
}

export const scanProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Lister les événements', value: 'listEvents', action: 'Lister les événements à scanner' },
      { name: 'Lister les billets', value: 'listTickets', action: "Lister les billets d'un événement" },
      { name: 'Chercher des billets', value: 'searchTickets', action: 'Chercher des billets' },
      { name: 'Valider un billet', value: 'validateTicket', action: 'Valider la présence sur un billet' },
      {
        name: 'Valider une réservation',
        value: 'validateReservation',
        action: "Valider la présence sur tous les billets d'une réservation",
      },
      { name: 'Statistiques', value: 'stats', action: "Compter les billets scannés d'un événement" },
    ],
    'validateReservation',
  ),
  {
    displayName:
      "Ces opérations utilisent une clé d'appareil de scan (credential « TiBillet Scan API »), comme l'application de contrôle d'accès. Une validation refusée (billet déjà scanné, annulé…) ne lève pas d'erreur : lire success et code dans la réponse.",
    name: 'scanNotice',
    type: 'notice',
    default: '',
    displayOptions: { show: { resource: [R] } },
  },
  field(R, ['listTickets', 'searchTickets', 'validateTicket', 'validateReservation', 'stats'], {
    displayName: 'Événement (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    required: true,
  }),
  field(R, ['validateTicket'], {
    displayName: 'Billet (UUID)',
    name: 'ticketUuid',
    type: 'string',
    default: '',
    required: true,
  }),
  field(R, ['validateReservation'], {
    displayName: 'Réservation (UUID)',
    name: 'reservationUuid',
    type: 'string',
    default: '',
    required: true,
    description: "UUID de la réservation (champ uuid du webhook, identifier de Réservation : Lire). Tous ses billets valides pas encore scannés passent en « scanné ».",
  }),
  field(R, ['searchTickets'], {
    displayName: 'Texte recherché',
    name: 'search',
    type: 'string',
    default: '',
    required: true,
    description: "Nom, prénom, email, tarif, produit, ou début de l'UUID du billet ou de la réservation (50 résultats au plus)",
  }),
  field(R, ['listTickets'], {
    displayName: 'Tout récupérer',
    name: 'returnAll',
    type: 'boolean',
    default: true,
    description: 'Whether to return all tickets (toutes les pages) or only one page',
  }),
  field(R, ['listTickets'], {
    displayName: 'Options',
    name: 'listOptions',
    type: 'collection',
    placeholder: 'Ajouter une option',
    default: {},
    options: [
      {
        displayName: 'Page',
        name: 'page',
        type: 'number',
        typeOptions: { minValue: 1 },
        default: 1,
        description: 'Ignoré si « Tout récupérer » est activé',
      },
      {
        displayName: 'Billets par page',
        name: 'pageSize',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: MAX_PAGE_SIZE },
        default: 40,
        description: 'Ignoré si « Tout récupérer » est activé',
      },
      {
        displayName: 'Trier par',
        name: 'orderBy',
        type: 'options',
        options: [
          { name: 'Date de réservation', value: 'reservation__datetime' },
          { name: 'Nom', value: 'last_name' },
          { name: 'Prénom', value: 'first_name' },
          { name: 'Statut', value: 'status' },
          { name: 'Réservation', value: 'reservation__uuid' },
          { name: 'UUID du billet', value: 'uuid' },
        ],
        default: 'reservation__datetime',
      },
      {
        displayName: 'Sens',
        name: 'orderDir',
        type: 'options',
        options: [
          { name: 'Décroissant', value: 'desc' },
          { name: 'Croissant', value: 'asc' },
        ],
        default: 'desc',
      },
    ],
  }),
]

export async function scan(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'listEvents') return results(await apiRequest(ctx, SCAN, 'GET', '/scan/events/'))

  const eventUuid = String(ctx.getNodeParameter('eventUuid', i) ?? '').trim()

  if (operation === 'listTickets') {
    const options = ctx.getNodeParameter('listOptions', i, {}) as IDataObject
    const returnAll = ctx.getNodeParameter('returnAll', i, true) as boolean
    const query: IDataObject = {
      event_uuid: eventUuid,
      page_size: returnAll ? MAX_PAGE_SIZE : (options.pageSize ?? 40),
      order_by: options.orderBy ?? 'reservation__datetime',
      order_dir: options.orderDir ?? 'desc',
    }
    if (!returnAll) {
      const page = await apiRequest(ctx, SCAN, 'POST', '/scan/list_tickets/', {
        body: { ...query, page: options.page ?? 1 },
      })
      return withoutQr(results(page))
    }
    const tickets: IDataObject[] = []
    // Garde-fou : 500 pages de 200 billets, bien au-delà d'une jauge réelle.
    for (let pageNumber = 1; pageNumber <= 500; pageNumber++) {
      const page = await apiRequest(ctx, SCAN, 'POST', '/scan/list_tickets/', {
        body: { ...query, page: pageNumber },
      })
      tickets.push(...withoutQr(results(page)))
      if (pageNumber >= (Number(page?.total_pages) || 0)) break
    }
    return tickets
  }

  if (operation === 'searchTickets') {
    const search = String(ctx.getNodeParameter('search', i) ?? '').trim()
    const found = await apiRequest(ctx, SCAN, 'POST', '/scan/search_ticket/', {
      body: { event_uuid: eventUuid, search },
    })
    return withoutQr(results(found))
  }

  if (operation === 'validateTicket') {
    const ticketUuid = String(ctx.getNodeParameter('ticketUuid', i) ?? '').trim()
    return apiRequest(ctx, SCAN, 'POST', '/scan/validate_ticket/', {
      body: { event_uuid: eventUuid, ticket_uuid: ticketUuid },
    })
  }

  if (operation === 'validateReservation') {
    const reservationUuid = String(ctx.getNodeParameter('reservationUuid', i) ?? '').trim().toLowerCase()
    // validate_reservation part d'un billet : on cherche un billet de la réservation
    // (la recherche reconnaît le début de l'UUID de la réservation).
    const found = await apiRequest(ctx, SCAN, 'POST', '/scan/search_ticket/', {
      body: { event_uuid: eventUuid, search: reservationUuid },
    })
    const ticket = results(found).find((entry) => String(entry.reservation_uuid).toLowerCase() === reservationUuid)
    if (!ticket) {
      throw fail(ctx, `Aucun billet de la réservation ${reservationUuid} dans l'événement ${eventUuid}.`, i, 404)
    }
    return apiRequest(ctx, SCAN, 'POST', '/scan/validate_reservation/', {
      body: { event_uuid: eventUuid, ticket_uuid: ticket.uuid },
    })
  }

  if (operation === 'stats') {
    return apiRequest(ctx, SCAN, 'POST', '/scan/event_stats/', { body: { event_uuid: eventUuid } })
  }

  throw fail(ctx, `Opération inconnue : ${operation}`, i)
}
