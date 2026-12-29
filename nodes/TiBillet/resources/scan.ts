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
      { name: 'Get Many Events', value: 'listEvents', action: 'Get many events to scan' },
      { name: 'Get Many Tickets', value: 'listTickets', action: 'Get many tickets of an event' },
      { name: 'Get Statistics', value: 'stats', action: 'Count the scanned tickets of an event' },
      { name: 'Search Tickets', value: 'searchTickets', action: 'Search tickets' },
      {
        name: 'Validate Reservation',
        value: 'validateReservation',
        action: 'Validate all the tickets of a reservation',
      },
      { name: 'Validate Ticket', value: 'validateTicket', action: 'Validate a ticket' },
    ],
    'validateReservation',
  ),
  {
    displayName:
      'These operations use the key of a scan device ("TiBillet Scan API" credential), like the access control app. A refused validation (ticket already scanned, cancelled…) does not raise an error: read success and code in the response.',
    name: 'scanNotice',
    type: 'notice',
    default: '',
    displayOptions: { show: { resource: [R] } },
  },
  field(R, ['listTickets', 'searchTickets', 'validateTicket', 'validateReservation', 'stats'], {
    displayName: 'Event (UUID)',
    name: 'eventUuid',
    type: 'string',
    default: '',
    required: true,
  }),
  field(R, ['validateTicket'], {
    displayName: 'Ticket (UUID)',
    name: 'ticketUuid',
    type: 'string',
    default: '',
    required: true,
  }),
  field(R, ['validateReservation'], {
    displayName: 'Reservation (UUID)',
    name: 'reservationUuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the reservation (uuid in the webhook, identifier in the Reservation resource). All its valid tickets that are not scanned yet become scanned.',
  }),
  field(R, ['searchTickets'], {
    displayName: 'Search Text',
    name: 'search',
    type: 'string',
    default: '',
    required: true,
    description: 'Last name, first name, email, rate, product, or start of the UUID of the ticket or reservation (50 results at most)',
  }),
  field(R, ['listTickets'], {
    displayName: 'Return All',
    name: 'returnAll',
    type: 'boolean',
    default: true,
    description: 'Whether to return all results or only up to a given limit',
  }),
  field(R, ['listTickets'], {
    displayName: 'Options',
    name: 'listOptions',
    type: 'collection',
    placeholder: 'Add Option',
    default: {},
    options: [
      {
        displayName: 'Page',
        name: 'page',
        type: 'number',
        typeOptions: { minValue: 1 },
        default: 1,
        description: 'Ignored if "Return All" is on',
      },
      {
        displayName: 'Tickets per Page',
        name: 'pageSize',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: MAX_PAGE_SIZE },
        default: 40,
        description: 'Ignored if "Return All" is on',
      },
      {
        displayName: 'Sort By',
        name: 'orderBy',
        type: 'options',
        options: [
          { name: 'First Name', value: 'first_name' },
          { name: 'Last Name', value: 'last_name' },
          { name: 'Reservation', value: 'reservation__uuid' },
          { name: 'Reservation Date', value: 'reservation__datetime' },
          { name: 'Status', value: 'status' },
          { name: 'Ticket UUID', value: 'uuid' },
        ],
        default: 'reservation__datetime',
      },
      {
        displayName: 'Direction',
        name: 'orderDir',
        type: 'options',
        options: [
          { name: 'Descending', value: 'desc' },
          { name: 'Ascending', value: 'asc' },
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
      throw fail(ctx, `No ticket of reservation ${reservationUuid} in event ${eventUuid}.`, i, 404)
    }
    return apiRequest(ctx, SCAN, 'POST', '/scan/validate_reservation/', {
      body: { event_uuid: eventUuid, ticket_uuid: ticket.uuid },
    })
  }

  if (operation === 'stats') {
    return apiRequest(ctx, SCAN, 'POST', '/scan/event_stats/', { body: { event_uuid: eventUuid } })
  }

  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
