import type {
  IDataObject,
  IExecuteFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow'
import { NodeOperationError } from 'n8n-workflow'

/** Appel authentifié à l'API TiBillet (la credential injecte l'en-tête Api-Key). */
async function tibilletRequest(
  ctx: IExecuteFunctions,
  baseURL: string,
  method: IHttpRequestMethods,
  url: string,
  body?: IDataObject,
  headers?: IDataObject,
): Promise<any> {
  const options: IHttpRequestOptions = { method, baseURL, url, json: true }
  if (body !== undefined) options.body = body
  if (headers !== undefined) options.headers = headers
  return ctx.helpers.httpRequestWithAuthentication.call(ctx, 'tiBilletApi', options)
}

/** Corps schema.org d'un produit (tarif) rattaché à un événement.
 *  Catégorie selon le prix : gratuit → « Réservation gratuite » (réservation
 *  confirmée tout de suite) ; payant → « Ticket booking » (billet, paiement). */
function productBody(
  name: string,
  eventUuid: string,
  price: string,
  currency: string,
  offerName: string,
): IDataObject {
  const isFree = !price || parseFloat(price) === 0
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    category: isFree ? 'Réservation gratuite' : 'Ticket booking',
    isRelatedTo: { '@type': 'Event', identifier: eventUuid },
    offers: [{ '@type': 'Offer', name: offerName, price, priceCurrency: currency }],
  }
}

export class TiBillet implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'TiBillet',
    name: 'tiBillet',
    icon: 'file:tibillet.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"] + " : " + $parameter["resource"]}}',
    description: "Interagir avec l'API TiBillet (événements, tarifs, réservations, portefeuilles)",
    defaults: { name: 'TiBillet' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'tiBilletApi', required: true }],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Événement', value: 'event' },
          { name: 'Produit (tarif)', value: 'product' },
          { name: 'Réservation', value: 'reservation' },
          { name: 'Billet', value: 'ticket' },
          { name: 'Portefeuille', value: 'wallet' },
        ],
        default: 'event',
      },

      // ===================== ÉVÉNEMENT =====================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['event'] } },
        options: [
          { name: 'Créer', value: 'create', action: 'Créer un événement (avec tarif optionnel)' },
          { name: 'Lister', value: 'list', action: 'Lister les événements' },
          { name: 'Lire', value: 'get', action: 'Lire un événement' },
          { name: 'Modifier (v1)', value: 'update', action: 'Modifier un événement' },
          { name: 'Supprimer', value: 'delete', action: 'Supprimer un événement' },
        ],
        default: 'create',
      },
      {
        displayName: 'UUID',
        name: 'uuid',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['event'], operation: ['get', 'update', 'delete'] } },
      },
      {
        displayName: 'Nom',
        name: 'name',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['event'], operation: ['create'] } },
      },
      {
        displayName: 'Date de début',
        name: 'startDate',
        type: 'dateTime',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['event'], operation: ['create'] } },
      },
      {
        displayName: "Prix d'inscription",
        name: 'ticketPrice',
        type: 'string',
        default: '',
        placeholder: '0.00',
        description:
          "Laisser vide = aucune inscription. Renseigner crée aussi un tarif rattaché : « 0.00 » = gratuit (confirmé sans paiement), une valeur > 0 = payant (lien Stripe). Renvoie tarif_uuid. Ignoré si « Tarif partagé à lier » est renseigné.",
        displayOptions: { show: { resource: ['event'], operation: ['create'] } },
      },
      {
        displayName: 'Tarif partagé à lier (UUID produit)',
        name: 'linkProductId',
        type: 'string',
        default: '',
        description:
          "UUID d'un produit (tarif) EXISTANT à réutiliser : au lieu de créer un tarif dédié, l'événement est rattaché à ce produit via link-product (aucun tarif orphelin). Prioritaire sur « Prix d'inscription ». Renvoie tarif_uuid (l'offre du produit partagé).",
        displayOptions: { show: { resource: ['event'], operation: ['create'] } },
      },
      {
        displayName: 'Champs additionnels',
        name: 'additionalFields',
        type: 'collection',
        placeholder: 'Ajouter un champ',
        default: {},
        displayOptions: { show: { resource: ['event'], operation: ['create'] } },
        options: [
          { displayName: 'Date de fin', name: 'endDate', type: 'dateTime', default: '' },
          {
            displayName: 'Type',
            name: 'additionalType',
            type: 'options',
            options: [
              { name: 'Chantier', value: 'chantier' },
              { name: 'Action (bénévolat)', value: 'action' },
              { name: 'Concert', value: 'concert' },
              { name: 'Conférence', value: 'conference' },
              { name: 'Réunion', value: 'reunion' },
              { name: 'Festival', value: 'festival' },
              { name: 'Restauration', value: 'restauration' },
            ],
            default: 'chantier',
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
        ],
      },
      {
        displayName: 'Champs à modifier',
        name: 'updateFields',
        type: 'collection',
        placeholder: 'Ajouter un champ',
        default: {},
        displayOptions: { show: { resource: ['event'], operation: ['update'] } },
        options: [
          { displayName: 'Nom', name: 'name', type: 'string', default: '' },
          { displayName: 'Date de début', name: 'startDate', type: 'dateTime', default: '' },
          { displayName: 'Date de fin', name: 'endDate', type: 'dateTime', default: '' },
          { displayName: 'Description', name: 'description', type: 'string', default: '' },
          {
            displayName: 'Statut',
            name: 'eventStatus',
            type: 'options',
            options: [
              { name: 'Programmé', value: 'EventScheduled' },
              { name: 'Annulé', value: 'EventCancelled' },
            ],
            default: 'EventScheduled',
          },
        ],
      },

      // ===================== PRODUIT (TARIF) =====================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['product'] } },
        options: [
          { name: 'Créer', value: 'create', action: 'Créer un produit (tarif)' },
        ],
        default: 'create',
      },
      {
        displayName: 'Nom',
        name: 'name',
        type: 'string',
        default: '',
        required: true,
        description: "Nom du produit (en général le nom de l'événement ou de l'action)",
        displayOptions: { show: { resource: ['product'], operation: ['create'] } },
      },
      {
        displayName: 'Événement lié (UUID)',
        name: 'eventUuid',
        type: 'string',
        default: '',
        required: true,
        description: "UUID de l'événement (ou action) auquel rattacher le tarif",
        displayOptions: { show: { resource: ['product'], operation: ['create'] } },
      },
      {
        displayName: 'Prix',
        name: 'price',
        type: 'string',
        default: '0.00',
        description: 'Prix du tarif (ex : "0.00" pour une inscription gratuite)',
        displayOptions: { show: { resource: ['product'], operation: ['create'] } },
      },
      {
        displayName: 'Devise',
        name: 'currency',
        type: 'string',
        default: 'EUR',
        displayOptions: { show: { resource: ['product'], operation: ['create'] } },
      },
      {
        displayName: 'Nom du tarif',
        name: 'offerName',
        type: 'string',
        default: 'Inscription',
        displayOptions: { show: { resource: ['product'], operation: ['create'] } },
      },

      // ===================== RÉSERVATION =====================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['reservation'] } },
        options: [
          { name: 'Créer', value: 'create', action: 'Créer une réservation' },
          { name: 'Lire', value: 'get', action: 'Lire une réservation' },
          { name: 'Lister (v1)', value: 'list', action: 'Lister les réservations' },
        ],
        default: 'get',
      },
      {
        displayName: 'UUID',
        name: 'uuid',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['reservation'], operation: ['get'] } },
      },
      {
        displayName: 'Email',
        name: 'email',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'nom@exemple.fr',
        description: 'Email de la personne qui réserve',
        displayOptions: { show: { resource: ['reservation'], operation: ['create'] } },
      },
      {
        displayName: 'Tarif (UUID)',
        name: 'priceUuid',
        type: 'string',
        default: '',
        required: true,
        description: 'UUID du tarif (price) à réserver, côté TiBillet',
        displayOptions: { show: { resource: ['reservation'], operation: ['create'] } },
      },
      {
        displayName: 'Événement (UUID)',
        name: 'eventUuid',
        type: 'string',
        default: '',
        required: true,
        description: "UUID de l'événement (ou de l'action) réservé",
        displayOptions: { show: { resource: ['reservation'], operation: ['create'] } },
      },
      {
        displayName: 'Quantité',
        name: 'quantity',
        type: 'number',
        default: 1,
        typeOptions: { minValue: 1, maxValue: 50 },
        displayOptions: { show: { resource: ['reservation'], operation: ['create'] } },
      },

      // ===================== BILLET =====================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['ticket'] } },
        options: [{ name: 'Lire', value: 'get', action: 'Lire un billet' }],
        default: 'get',
      },
      {
        displayName: 'UUID',
        name: 'uuid',
        type: 'string',
        default: '',
        required: true,
        description: "UUID du billet (présent dans le détail v1 d'une réservation)",
        displayOptions: { show: { resource: ['ticket'], operation: ['get'] } },
      },

      // ===================== PORTEFEUILLE =====================
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['wallet'] } },
        options: [{ name: 'Créditer', value: 'refill', action: 'Créditer un portefeuille' }],
        default: 'refill',
      },
      {
        displayName: 'Email',
        name: 'email',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'nom@exemple.fr',
        displayOptions: { show: { resource: ['wallet'], operation: ['refill'] } },
      },
      {
        displayName: 'Asset (UUID)',
        name: 'asset',
        type: 'string',
        default: '',
        required: true,
        description: "UUID de l'actif Fedow à créditer (cadeau TNF, temps TIM…)",
        displayOptions: { show: { resource: ['wallet'], operation: ['refill'] } },
      },
      {
        displayName: 'Montant',
        name: 'amount',
        type: 'number',
        default: 1,
        required: true,
        typeOptions: { minValue: 1, maxValue: 10000 },
        displayOptions: { show: { resource: ['wallet'], operation: ['refill'] } },
      },
      {
        displayName: 'Idempotency Key',
        name: 'idempotencyKey',
        type: 'string',
        default: '',
        description: 'Évite un double-crédit en cas de rejeu (ex: uuid de la réservation)',
        displayOptions: { show: { resource: ['wallet'], operation: ['refill'] } },
      },
    ],
  }

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData()
    const out: INodeExecutionData[] = []
    const creds = await this.getCredentials('tiBilletApi')
    const baseURL = String(creds.baseUrl || '').replace(/\/$/, '')

    for (let i = 0; i < items.length; i++) {
      try {
        const resource = this.getNodeParameter('resource', i) as string
        const operation = this.getNodeParameter('operation', i) as string
        let data: any

        if (resource === 'event') {
          if (operation === 'create') {
            const add = this.getNodeParameter('additionalFields', i, {}) as IDataObject
            const name = this.getNodeParameter('name', i) as string
            const body: IDataObject = { name, startDate: this.getNodeParameter('startDate', i) }
            if (add.endDate) body.endDate = add.endDate
            if (add.additionalType) body.additionalType = add.additionalType
            // superEvent : seulement si renseigné (un parent reste top-level ; jamais "undefined").
            if (add.superEvent) body.superEvent = add.superEvent
            if (add.maximumAttendeeCapacity) body.maximumAttendeeCapacity = add.maximumAttendeeCapacity
            if (add.description) body.description = add.description
            data = await tibilletRequest(this, baseURL, 'POST', '/api/v2/events/', body)

            // Tarif d'inscription. Deux cas :
            //  - linkProductId fourni : on RÉUTILISE un tarif partagé existant via
            //    link-product (aucun orphelin) — cas des inscriptions gratuites.
            //  - sinon, si un prix est fourni : on crée un tarif dédié — cas payant.
            const linkProductId = String(this.getNodeParameter('linkProductId', i, '') ?? '').trim()
            if (linkProductId && data && data.identifier) {
              await tibilletRequest(
                this,
                baseURL,
                'POST',
                `/api/v2/events/${data.identifier as string}/link-product/`,
                { productId: linkProductId },
              )
              // tarif_uuid = uuid de l'offre du produit partagé (requis pour réserver).
              const product = await tibilletRequest(
                this,
                baseURL,
                'GET',
                `/api/v2/products/${linkProductId}/`,
              )
              data.tarif_uuid = product?.offers?.[0]?.identifier ?? ''
            } else {
              const price = String(this.getNodeParameter('ticketPrice', i, '') ?? '').trim()
              if (price !== '' && data && data.identifier) {
                const product = await tibilletRequest(
                  this,
                  baseURL,
                  'POST',
                  '/api/v2/products/',
                  productBody(name, data.identifier as string, price, 'EUR', 'Inscription'),
                )
                data.tarif_uuid = product?.offers?.[0]?.identifier ?? ''
              }
            }
          } else if (operation === 'list') {
            data = await tibilletRequest(this, baseURL, 'GET', '/api/v2/events/')
          } else if (operation === 'get') {
            const uuid = this.getNodeParameter('uuid', i) as string
            data = await tibilletRequest(this, baseURL, 'GET', `/api/v2/events/${uuid}/`)
          } else if (operation === 'update') {
            const uuid = this.getNodeParameter('uuid', i) as string
            const updateFields = this.getNodeParameter('updateFields', i, {}) as IDataObject
            data = await tibilletRequest(this, baseURL, 'PATCH', `/api/events/${uuid}/`, updateFields)
          } else if (operation === 'delete') {
            const uuid = this.getNodeParameter('uuid', i) as string
            data = await tibilletRequest(this, baseURL, 'DELETE', `/api/v2/events/${uuid}/`)
            // 204 No Content -> corps vide : on renvoie un objet exploitable en aval.
            if (data === undefined || data === null || data === '') data = { success: true, uuid }
          }
        } else if (resource === 'product') {
          // create
          data = await tibilletRequest(
            this,
            baseURL,
            'POST',
            '/api/v2/products/',
            productBody(
              this.getNodeParameter('name', i) as string,
              this.getNodeParameter('eventUuid', i) as string,
              this.getNodeParameter('price', i, '0.00') as string,
              this.getNodeParameter('currency', i, 'EUR') as string,
              this.getNodeParameter('offerName', i, 'Inscription') as string,
            ),
          )
        } else if (resource === 'reservation') {
          if (operation === 'create') {
            const body: IDataObject = {
              '@context': 'https://schema.org',
              '@type': 'Reservation',
              reservationFor: { '@type': 'Event', identifier: this.getNodeParameter('eventUuid', i) },
              underName: { '@type': 'Person', email: this.getNodeParameter('email', i) },
              reservedTicket: [
                {
                  '@type': 'Ticket',
                  identifier: this.getNodeParameter('priceUuid', i),
                  ticketQuantity: this.getNodeParameter('quantity', i, 1),
                },
              ],
              // Gratuit -> confirmé sans Stripe ; payant -> TiBillet ignore ce flag et renvoie un lien.
              additionalProperty: [{ '@type': 'PropertyValue', name: 'confirmed', value: true }],
            }
            data = await tibilletRequest(this, baseURL, 'POST', '/api/v2/reservations/', body)
          } else if (operation === 'get') {
            const uuid = this.getNodeParameter('uuid', i) as string
            data = await tibilletRequest(this, baseURL, 'GET', `/api/v2/reservations/${uuid}/`)
          } else if (operation === 'list') {
            data = await tibilletRequest(this, baseURL, 'GET', '/api/reservations/')
          }
        } else if (resource === 'ticket') {
          const uuid = this.getNodeParameter('uuid', i) as string
          data = await tibilletRequest(this, baseURL, 'GET', `/api/ticket/${uuid}/`)
        } else if (resource === 'wallet') {
          const body: IDataObject = {
            email: this.getNodeParameter('email', i),
            asset: this.getNodeParameter('asset', i),
            amount: this.getNodeParameter('amount', i),
          }
          const idem = String(this.getNodeParameter('idempotencyKey', i, '') ?? '').trim()
          const headers = idem ? { 'Idempotency-Key': idem } : undefined
          data = await tibilletRequest(this, baseURL, 'POST', '/api/v2/wallet-refills/', body, headers)
        }

        if (Array.isArray(data)) {
          for (const entry of data) out.push({ json: entry as IDataObject, pairedItem: { item: i } })
        } else {
          out.push({ json: (data ?? {}) as IDataObject, pairedItem: { item: i } })
        }
      } catch (error) {
        // Remonte le message de l'API TiBillet (ex: « Nombre de places disponibles : 1 »)
        // au lieu du générique « Bad request », pour l'afficher proprement côté site.
        const data: any =
          (error as any)?.context?.data ?? (error as any)?.response?.body ?? (error as any)?.cause
        // Code HTTP : donnée stable (le texte de l'API peut changer), à exposer pour que les
        // consommateurs se branchent sur le code plutôt que sur le libellé.
        const statusCode =
          Number(
            (error as any)?.httpCode ??
              (error as any)?.response?.statusCode ??
              (error as any)?.statusCode,
          ) || undefined
        let detail = (error as Error).message
        if (data) {
          // On ignore un corps HTML (page d'erreur Django) : inexploitable comme message.
          if (typeof data === 'string' && !data.trimStart().startsWith('<')) detail = data
          else if (Array.isArray(data.non_field_errors)) detail = String(data.non_field_errors[0])
          else if (data.detail) detail = String(data.detail)
        }
        // Pas de détail JSON exploitable (ex: 500 + page HTML) : on s'appuie sur le code HTTP
        // (stable) plutôt que sur le message générique de n8n.
        if (detail === (error as Error).message && statusCode) {
          detail = `TiBillet a renvoyé une erreur ${statusCode}.`
        }
        if (this.continueOnFail()) {
          out.push({ json: { error: detail, statusCode }, pairedItem: { item: i } })
          continue
        }
        throw new NodeOperationError(this.getNode(), detail, { itemIndex: i })
      }
    }

    return [out]
  }
}
