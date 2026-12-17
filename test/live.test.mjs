// Batterie en conditions réelles : le vrai code du node contre une instance TiBillet.
// Le transport reproduit celui de n8n (en-tête Api-Key, JSON, erreurs NodeApiError).
//
// Lancer : npm run test:live, avec les variables d'environnement :
//   TIBILLET_API_KEY            clé API (droits Événements, Produits, Réservations, Adhésions, Bénévolat)
//   TIBILLET_URL                instance (défaut : la démo https://lespass.demo-tibillet.ovh)
//   TIBILLET_SCAN_KEY           facultatif : clé d'un appareil de scan (tests Scan et Billet v1)
//   TIBILLET_ASSET              facultatif, avec TIBILLET_CREDIT_EMAIL : crédit réel de
//   TIBILLET_CREDIT_EMAIL       TIBILLET_CREDIT_AMOUNT unités (défaut 1). À lancer seulement
//   TIBILLET_CREDIT_AMOUNT      avec l'accord de la personne responsable de l'actif.
//   TIBILLET_MEMBERSHIP_PRICE   facultatif : tarif d'adhésion à utiliser (sinon cherché)
//
// Crée des données « n8n-test <horodatage> » (emails @example.com). À la fin, supprime les
// objets du bénévolat et les événements, ou dépublie ceux qui ont des réservations (TiBillet
// refuse de les supprimer). Les produits, les réservations, les adhésions et les comptes
// créés restent (pas de suppression par l'API).
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { NodeApiError } = require('n8n-workflow')
const { TiBillet } = require('../dist/nodes/TiBillet/TiBillet.node.js')

const BASE_URL = (process.env.TIBILLET_URL || 'https://lespass.demo-tibillet.ovh').replace(/\/+$/, '')
const API_KEY = process.env.TIBILLET_API_KEY || ''
const SCAN_KEY = process.env.TIBILLET_SCAN_KEY || ''
const ASSET = process.env.TIBILLET_ASSET || ''
const CREDIT_EMAIL = process.env.TIBILLET_CREDIT_EMAIL || ''
const CREDIT_AMOUNT = Number(process.env.TIBILLET_CREDIT_AMOUNT || 1)

// Garde-fou : la batterie crée et supprime des événements. Hors démo, il faut le demander.
const IS_DEMO = /demo/.test(BASE_URL)
const SKIP_ALL = !API_KEY
  ? 'TIBILLET_API_KEY absente'
  : !IS_DEMO && process.env.TIBILLET_ALLOW_ANY_URL !== '1'
    ? `instance hors démo (${BASE_URL}) : définir TIBILLET_ALLOW_ANY_URL=1 pour forcer`
    : false

const NODE = { id: 'live', name: 'TiBillet', type: 'n8n-nodes-tibillet.tiBillet', typeVersion: 1, position: [0, 0], parameters: {} }
const CREDENTIALS = {
  tiBilletApi: { baseUrl: BASE_URL, apiKey: API_KEY },
  tiBilletScanApi: { baseUrl: BASE_URL, apiKey: SCAN_KEY },
}

/** Erreur comme celle d'axios, que n8n enveloppe dans un NodeApiError. */
class AxiosError extends Error {
  constructor(message, response) {
    super(message)
    this.isAxiosError = true
    this.response = response
  }
}

const journal = []

/** Équivalent de helpers.httpRequestWithAuthentication de n8n. */
async function httpRequestWithAuthentication(credentialName, request) {
  const credential = CREDENTIALS[credentialName]
  const url = new URL(request.url, `${request.baseURL}/`)
  for (const [key, value] of Object.entries(request.qs ?? {})) url.searchParams.set(key, String(value))
  const headers = { Accept: 'application/json', ...(request.headers ?? {}), Authorization: `Api-Key ${credential.apiKey}` }
  let body
  if (request.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(request.body)
  }
  const response = await fetch(url, { method: request.method ?? 'GET', headers, body })
  const text = await response.text()
  let data = text
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      // corps non JSON (page HTML d'erreur…)
    }
  }
  journal.push(`${response.status} ${request.method ?? 'GET'} ${url.pathname}${url.search}`)
  if (response.status < 200 || response.status >= 300) {
    const axiosError = new AxiosError(`Request failed with status code ${response.status}`, {
      status: response.status,
      statusText: response.statusText,
      data,
      headers: Object.fromEntries(response.headers),
    })
    throw new NodeApiError(NODE, axiosError)
  }
  if (request.returnFullResponse) {
    return { body: data, headers: Object.fromEntries(response.headers), statusCode: response.status, statusMessage: response.statusText }
  }
  return data
}

/** Exécute le node pour un item. Rend la liste des sorties, ou lève l'erreur du node. */
async function node(params) {
  const ctx = {
    getInputData: () => [{ json: {} }],
    getNode: () => NODE,
    getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
    getCredentials: async (name) => CREDENTIALS[name],
    continueOnFail: () => false,
    getTimezone: () => 'Indian/Reunion',
    helpers: { httpRequestWithAuthentication },
  }
  const [output] = await new TiBillet().execute.call(ctx)
  return output.map((item) => item.json)
}

/** Comme node(), mais rend { error, statusCode } (continueOnFail) au lieu de lever. */
async function nodeError(params) {
  try {
    await node(params)
  } catch (error) {
    return { error: error.message, node: error.constructor.name }
  }
  throw new Error(`une erreur était attendue pour ${params.resource}.${params.operation}`)
}

/** Appel direct à l'API (préparation des données que le node ne crée pas). */
function raw(method, path, body) {
  return httpRequestWithAuthentication('tiBilletApi', { method, baseURL: BASE_URL, url: path, body, json: true })
}

const STAMP = new Date().toISOString().replace(/\D/g, '').slice(2, 14)
const PREFIX = `n8n-test ${STAMP}`
const email = (n) => `n8n-test-${STAMP}-${n}@example.com`
const created = { events: [], tasks: [], plannings: [], needs: [], signups: [] }
const state = {}
const notes = []

/** Date locale (heure du lieu, sans fuseau) dans N jours. */
function at(days, hour, minute = 0) {
  const d = new Date(Date.now() + days * 86400000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:${pad(minute)}:00`
}

const norm = (text) => String(text ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const LABELS = {
  chantier: ['chantier', 'workcamp'],
  action: ['volontariat', 'volunteering', 'action'],
  concert: ['concert'],
  conference: ['conference'],
  reunion: ['reunion', 'meeting'],
  festival: ['festival'],
  restauration: ['restauration', 'catering'],
}

async function createEvent(name, startDate, additionalFields = {}, extra = {}) {
  const [event] = await node({ resource: 'event', operation: 'create', name: `${PREFIX} ${name}`, startDate, additionalFields, ...extra })
  assert.ok(event.identifier, 'identifier renvoyé')
  created.events.push(event.identifier)
  return event
}

async function productOf(priceUuid) {
  const products = await node({ resource: 'product', operation: 'list' })
  return products.find((p) => (p.offers ?? []).some((o) => o.identifier === priceUuid))
}

const live = (name, fn, options = {}) => test(name, { skip: SKIP_ALL || options.skip, ...options }, fn)

before(() => {
  if (!SKIP_ALL) console.log(`# Instance : ${BASE_URL}  préfixe : ${PREFIX}`)
})

after(async () => {
  if (SKIP_ALL) return
  // Nettoyage : ce que l'API permet de supprimer, dans l'ordre des dépendances.
  const remove = async (resource, uuids) => {
    for (const uuid of [...uuids].reverse()) {
      try {
        await node({ resource, operation: 'delete', uuid })
      } catch (error) {
        if (!/404|Pas trouv|Not found/i.test(error.message)) notes.push(`nettoyage ${resource} ${uuid} : ${error.message}`)
      }
    }
  }
  await remove('volunteerSignup', created.signups)
  await remove('volunteerNeed', created.needs)
  await remove('volunteerPlanning', created.plannings)
  await remove('volunteerTask', created.tasks)
  await remove('event', created.events)
  console.log('# Requêtes :', journal.length)
  for (const note of notes) console.log(`# NOTE ${note}`)
})

// ===================== Connexion =====================

live('connexion : la clé API est acceptée', async () => {
  const events = await node({ resource: 'event', operation: 'list', filters: {} })
  assert.ok(Array.isArray(events))
  state.apiOk = true
})

// ===================== Événements =====================

live('événement : lister (tout, à venir, 30 jours, recherche)', async () => {
  const all = await node({ resource: 'event', operation: 'list', filters: {} })
  const future = await node({ resource: 'event', operation: 'list', filters: { onlyFuture: true } })
  const month = await node({ resource: 'event', operation: 'list', filters: { nextDays: 30 } })
  assert.ok(future.length <= all.length && month.length <= all.length)
  const found = await node({ resource: 'event', operation: 'list', filters: { search: 'tibillet' } })
  for (const e of found) assert.match(norm(JSON.stringify([e.name, e.description, e.disambiguatingDescription])), /tibillet/)
  notes.push(`événements publiés : ${all.length} (à venir ${future.length}, 30 jours ${month.length}, « tibillet » ${found.length})`)
})

live('événement : créer un chantier avec tous les champs', async () => {
  const event = await createEvent('chantier', at(45, 9), {
    additionalType: 'chantier', endDate: at(45, 17), maximumAttendeeCapacity: 30,
    description: 'Créé par la batterie de test du node n8n.', disambiguatingDescription: 'Test automatique', keywords: 'n8n-test, n8n-batterie',
  })
  assert.ok(LABELS.chantier.includes(norm(event.additionalType)), `catégorie : ${event.additionalType}`)
  assert.equal(event.maximumAttendeeCapacity, 30)
  assert.equal(event.disambiguatingDescription, 'Test automatique')
  assert.deepEqual([...(event.keywords ?? [])].sort(), ['n8n-batterie', 'n8n-test'])
  assert.ok(String(event.startDate).startsWith(at(45, 9).slice(0, 10)))
  assert.ok(event.endDate)
  assert.equal(event.eventStatus, 'https://schema.org/EventScheduled')
  state.parent = event
})

live('événement : chaque type donne la bonne catégorie', async () => {
  const types = ['concert', 'conference', 'reunion', 'festival', 'restauration']
  for (const [index, type] of types.entries()) {
    const event = await createEvent(type, at(46, 8 + index), { additionalType: type })
    assert.ok(LABELS[type].includes(norm(event.additionalType)), `${type} : ${event.additionalType}`)
  }
})

live('événement : action rattachée au chantier, avec tarif gratuit', async () => {
  const action = await createEvent('action', at(45, 10), { additionalType: 'action', superEvent: state.parent.identifier, maximumAttendeeCapacity: 10 }, { ticketPrice: '0' })
  assert.ok(LABELS.action.includes(norm(action.additionalType)), `catégorie : ${action.additionalType}`)
  assert.equal(action.superEvent?.identifier, state.parent.identifier)
  assert.ok(action.tarif_uuid, 'tarif_uuid')
  state.action = action
  state.freePrice = action.tarif_uuid
})

live('événement : une action sans parent est refusée avant tout appel', async () => {
  const before = journal.length
  const { error } = await nodeError({ resource: 'event', operation: 'create', name: `${PREFIX} orpheline`, startDate: at(45, 11), additionalFields: { additionalType: 'action' } })
  assert.match(error, /parent/)
  assert.equal(journal.length, before)
})

live('produit : le tarif gratuit créé est une réservation gratuite', async () => {
  const product = await productOf(state.freePrice)
  assert.ok(product, 'produit retrouvé par son tarif')
  assert.match(norm(product.category), /gratuit|free/)
  assert.equal(product.offers.find((o) => o.identifier === state.freePrice).price, '0.00')
  state.freeProduct = product.identifier
  const [same] = await node({ resource: 'product', operation: 'get', uuid: product.identifier })
  assert.equal(same.identifier, product.identifier)
})

live('événement : tarif payant de 5 € (billet)', async () => {
  const event = await createEvent('payant', at(47, 20), { additionalType: 'concert' }, { ticketPrice: '5' })
  assert.ok(event.tarif_uuid)
  const product = await productOf(event.tarif_uuid)
  assert.match(norm(product.category), /billet|ticket/)
  assert.equal(product.offers.find((o) => o.identifier === event.tarif_uuid).price, '5.00')
  state.paidEvent = event
  state.paidPrice = event.tarif_uuid
  state.paidProduct = product.identifier
})

live('événement : prix invalide refusé avant tout appel', async () => {
  const before = journal.length
  const { error } = await nodeError({ resource: 'event', operation: 'create', name: `${PREFIX} prix`, startDate: at(47, 9), ticketPrice: '5 €', additionalFields: {} })
  assert.match(error, /Prix invalide/)
  assert.equal(journal.length, before)
})

live('événement : tarif refusé par TiBillet, l\'événement est retiré', async () => {
  const name = `${PREFIX} tarif-refuse`
  const { error } = await nodeError({
    resource: 'event', operation: 'create', name, startDate: at(47, 9),
    linkProductId: '00000000-0000-0000-0000-000000000000', additionalFields: {},
  })
  assert.match(error, /Le tarif n'a pas pu être créé .*L'événement a été supprimé/)
  const left = await node({ resource: 'event', operation: 'list', filters: { search: name } })
  assert.equal(left.length, 0)
  notes.push(`tarif refusé : ${error}`)
})

live('événement : tarif partagé existant (link-product)', async () => {
  const event = await createEvent('tarif-partage', at(48, 10), {}, { linkProductId: state.freeProduct })
  assert.equal(event.tarif_uuid, state.freePrice)
  state.linkedEvent = event
})

live('événement : lire par UUID et par slug', async () => {
  const [byUuid] = await node({ resource: 'event', operation: 'get', uuid: state.parent.identifier })
  assert.equal(byUuid.identifier, state.parent.identifier)
  const slug = String(byUuid.url ?? '').split('/').filter(Boolean).pop()
  assert.ok(slug, `slug lisible dans url : ${byUuid.url}`)
  const [bySlug] = await node({ resource: 'event', operation: 'get', uuid: slug })
  assert.equal(bySlug.identifier, state.parent.identifier)
})

live('événement : modifier tous les champs', async () => {
  await node({
    resource: 'event', operation: 'update', uuid: state.parent.identifier,
    updateFields: {
      name: `${PREFIX} chantier modifié`, startDate: at(45, 8, 30), endDate: at(45, 18), description: 'Description modifiée',
      disambiguatingDescription: 'Résumé modifié', maximumAttendeeCapacity: 25, keywords: 'n8n-test',
    },
  })
  const [event] = await node({ resource: 'event', operation: 'get', uuid: state.parent.identifier })
  assert.equal(event.name, `${PREFIX} chantier modifié`)
  assert.equal(event.disambiguatingDescription, 'Résumé modifié')
  assert.match(String(event.description), /Description modifiée/)
  assert.equal(event.maximumAttendeeCapacity, 25)
  assert.deepEqual(event.keywords, ['n8n-test'])
  assert.match(String(event.startDate), /T08:30/)
})

live('événement : dépublier puis republier', async () => {
  const uuid = state.linkedEvent.identifier
  const [cancelled] = await node({ resource: 'event', operation: 'cancel', uuid })
  assert.equal(cancelled.eventStatus, 'https://schema.org/EventCancelled')
  const hidden = await node({ resource: 'event', operation: 'list', filters: { search: `${PREFIX} tarif-partage` } })
  assert.equal(hidden.length, 0, 'absent de la liste publique')
  const [published] = await node({ resource: 'event', operation: 'publish', uuid })
  assert.equal(published.eventStatus, 'https://schema.org/EventScheduled')
  const shown = await node({ resource: 'event', operation: 'list', filters: { search: `${PREFIX} tarif-partage` } })
  assert.equal(shown.length, 1)
})

live('événement : brouillon privé', async () => {
  const draft = await createEvent('brouillon', at(49, 10), { unpublished: true, private: true })
  assert.equal(draft.eventStatus, 'https://schema.org/EventCancelled')
  assert.equal(draft.audience?.audienceType, 'private')
})

live('événement : lier un produit existant', async () => {
  const [linked] = await node({ resource: 'event', operation: 'linkProduct', uuid: state.linkedEvent.identifier, productId: state.paidProduct })
  assert.equal(linked.identifier, state.linkedEvent.identifier)
  assert.equal(linked.tarif_uuid, state.paidPrice)
})

live('produit : créer (7,50 €), lister, lire', async () => {
  const [product] = await node({ resource: 'product', operation: 'create', name: `${PREFIX} repas`, eventUuid: state.parent.identifier, price: '7,50', currency: 'EUR', offerName: 'Repas' })
  assert.equal(product.offers[0].price, '7.50')
  assert.equal(product.offers[0].name, 'Repas')
  assert.match(norm(product.category), /billet|ticket/)
  const products = await node({ resource: 'product', operation: 'list' })
  assert.ok(products.some((p) => p.identifier === product.identifier))
  const [same] = await node({ resource: 'product', operation: 'get', uuid: product.identifier })
  assert.equal(same.name, `${PREFIX} repas`)
})

// ===================== Réservations =====================

live('réservation : gratuite confirmée, 2 places', async () => {
  const [resa] = await node({ resource: 'reservation', operation: 'create', email: email(1), priceUuid: state.freePrice, eventUuid: state.action.identifier, quantity: 2, additionalFields: {} })
  assert.ok(resa.identifier)
  assert.equal(resa.reservationStatus, 'https://schema.org/ReservationConfirmed')
  assert.equal(resa.underName?.email, email(1))
  assert.equal(resa.reservationFor?.identifier, state.action.identifier)
  assert.equal(resa.reservedTicket?.reduce((n, t) => n + Number(t.ticketQuantity ?? 0), 0), 2)
  state.resa1 = resa
})

live('réservation : événement déduit du tarif, et cas ambigu refusé', async () => {
  const [product] = await node({ resource: 'product', operation: 'create', name: `${PREFIX} gratuit-parent`, eventUuid: state.parent.identifier, price: '0' })
  const soloPrice = product.offers[0].identifier
  const [resa] = await node({ resource: 'reservation', operation: 'create', email: email(2), priceUuid: soloPrice, eventUuid: '', quantity: 1, additionalFields: {} })
  assert.equal(resa.reservationFor?.identifier, state.parent.identifier)
  // Le tarif gratuit partagé est proposé sur deux événements : TiBillet demande lequel.
  const { error } = await nodeError({ resource: 'reservation', operation: 'create', email: email(2), priceUuid: state.freePrice, eventUuid: '', quantity: 1, additionalFields: {} })
  notes.push(`réservation ambiguë : ${error}`)
})

live('réservation : billet payant réglé sur place (espèces)', async () => {
  const [resa] = await node({ resource: 'reservation', operation: 'create', email: email(3), priceUuid: state.paidPrice, eventUuid: state.paidEvent.identifier, quantity: 1, additionalFields: { paymentMethod: 'cash' } })
  assert.equal(resa.reservationStatus, 'https://schema.org/ReservationConfirmed')
  assert.equal(resa.totalPrice, '5.00')
})

live('réservation : formulaire complémentaire transmis et relu', async () => {
  const event = await createEvent('formulaire', at(50, 10))
  const product = await raw('POST', '/api/v2/products/', {
    '@context': 'https://schema.org', '@type': 'Product', name: `${PREFIX} formulaire`, category: 'free booking',
    isRelatedTo: { '@type': 'Event', identifier: event.identifier },
    offers: [{ '@type': 'Offer', name: 'Inscription', price: '0.00', priceCurrency: 'EUR' }],
    additionalProperty: [{ '@type': 'PropertyValue', name: 'formFields', value: [
      { label: 'Taille de t-shirt', fieldType: 'shorttext', required: true },
      { label: 'Allergie', fieldType: 'shorttext' },
      { label: 'Accord photo', fieldType: 'boolean' },
      { label: 'Repas', fieldType: 'singleselect', options: ['Végé', 'Carné'] },
    ] }],
  })
  const price = product.offers[0].identifier
  const [resa] = await node({
    resource: 'reservation', operation: 'create', email: email(4), priceUuid: price, eventUuid: event.identifier, quantity: 1,
    additionalFields: { customForm: { 'taille-de-t-shirt': 'M', allergie: null, 'accord-photo': true, repas: 'Végé' } },
  })
  const [read] = await node({ resource: 'reservation', operation: 'get', uuid: resa.identifier })
  const form = (read.additionalProperty ?? []).find((p) => p.name === 'customForm')?.value
  assert.deepEqual(form, { 'Taille de t-shirt': 'M', 'Accord photo': true, Repas: 'Végé' })
  const { error } = await nodeError({ resource: 'reservation', operation: 'create', email: email(5), priceUuid: price, eventUuid: event.identifier, quantity: 1, additionalFields: {} })
  assert.match(error, /taille-de-t-shirt/)
})

live('réservation : lire', async () => {
  const [resa] = await node({ resource: 'reservation', operation: 'get', uuid: state.resa1.identifier })
  assert.equal(resa.identifier, state.resa1.identifier)
  assert.equal(resa.reservationFor?.identifier, state.action.identifier)
  assert.equal(resa.underName?.email, email(1))
})

live('réservation : lister par événement et en entier', async () => {
  const byEvent = await node({ resource: 'reservation', operation: 'list', eventUuid: state.action.identifier })
  assert.ok(byEvent.some((r) => r.identifier === state.resa1.identifier))
  assert.ok(byEvent.every((r) => r.reservationFor?.identifier === state.action.identifier))
  const all = await node({ resource: 'reservation', operation: 'list', eventUuid: '' })
  assert.ok(all.some((r) => r.identifier === state.resa1.identifier))
})

live('réservation : jauge dépassée, message lisible', async () => {
  const event = await createEvent('jauge', at(51, 10), { maximumAttendeeCapacity: 1 }, { ticketPrice: '0' })
  const { error } = await nodeError({ resource: 'reservation', operation: 'create', email: email(6), priceUuid: event.tarif_uuid, eventUuid: event.identifier, quantity: 2, additionalFields: {} })
  assert.doesNotMatch(error, /^TiBillet a renvoyé une erreur/)
  notes.push(`jauge dépassée : ${error}`)
})

// ===================== Adhésions =====================

live('adhésion : créer (offerte), puis lire', async () => {
  let price = process.env.TIBILLET_MEMBERSHIP_PRICE
  if (!price) {
    const products = await node({ resource: 'product', operation: 'list' })
    const membership = products.find((p) => /adh|member|abonnement|subscription/.test(norm(p.category)) && p.offers?.length)
    price = membership?.offers[0].identifier
    if (membership) notes.push(`adhésion testée sur le produit « ${membership.name} » / tarif « ${membership.offers[0].name} »`)
  }
  assert.ok(price, "aucun produit d'adhésion publié sur l'instance (définir TIBILLET_MEMBERSHIP_PRICE)")
  const [membership] = await node({
    resource: 'membership', operation: 'create', email: email(7), priceUuid: price,
    additionalFields: { givenName: 'Test', familyName: 'N8n' },
  })
  assert.ok(membership.identifier)
  assert.equal(membership.member?.email, email(7))
  assert.equal(membership.membershipPlan?.identifier, price)
  assert.ok(membership.validUntil, 'date de fin calculée')
  const [read] = await node({ resource: 'membership', operation: 'get', uuid: membership.identifier })
  assert.equal(read.identifier, membership.identifier)
  assert.equal(read.member?.givenName, 'Test')
})

live('adhésion : formulaire complémentaire contrôlé par TiBillet', async () => {
  const product = await raw('POST', '/api/v2/products/', {
    '@context': 'https://schema.org', '@type': 'Product', name: `${PREFIX} adhésion`, category: 'membership',
    offers: [{ '@type': 'Offer', name: 'Annuelle', price: '10.00', priceCurrency: 'EUR', subscriptionType: 'Y' }],
    additionalProperty: [{ '@type': 'PropertyValue', name: 'formFields', value: [{ label: 'Compétences à partager', fieldType: 'longtext', required: true }] }],
  })
  const params = { resource: 'membership', operation: 'create', email: email(10), priceUuid: product.offers[0].identifier }
  const { error } = await nodeError({ ...params, additionalFields: { givenName: 'Test', familyName: 'N8n' } })
  assert.match(error, /competences-a-partager/)
  const [membership] = await node({ ...params, additionalFields: { customForm: '{"competences-a-partager": "Menuiserie"}', validUntil: '2027-12-31T12:00:00' } })
  assert.match(membership.validUntil, /^2027-12-31/)
  // Sans prénom ni nom, TiBillet met « API » et « Member ».
  assert.deepEqual([membership.member.givenName, membership.member.familyName], ['API', 'Member'])
})

// ===================== Scan =====================

const scan = (name, fn) => live(name, fn, { skip: SKIP_ALL || (!SCAN_KEY && 'TIBILLET_SCAN_KEY absente') })

scan('scan : la clé de scan est acceptée (test de la credential)', async () => {
  const data = await httpRequestWithAuthentication('tiBilletScanApi', { method: 'GET', baseURL: BASE_URL, url: '/scan/check_api_scan/' })
  assert.ok(data.scan_app)
  notes.push(`appareil de scan : ${data.scan_app}`)
})

scan('scan : lister les événements', async () => {
  const events = await node({ resource: 'scan', operation: 'listEvents' })
  assert.ok(events.some((e) => e.uuid === state.action.identifier))
})

scan('scan : lister et chercher les billets', async () => {
  const tickets = await node({ resource: 'scan', operation: 'listTickets', eventUuid: state.action.identifier, returnAll: true, listOptions: {} })
  const mine = tickets.filter((t) => t.reservation_uuid === state.resa1.identifier)
  assert.equal(mine.length, 2)
  assert.ok(tickets.every((t) => !('qrcode_data' in t)))
  assert.equal(mine[0].email, email(1))
  assert.equal(mine[0].state, 'not_scanned')
  const page = await node({ resource: 'scan', operation: 'listTickets', eventUuid: state.action.identifier, returnAll: false, listOptions: { pageSize: 1, orderBy: 'uuid', orderDir: 'asc' } })
  assert.equal(page.length, 1)
  const found = await node({ resource: 'scan', operation: 'searchTickets', eventUuid: state.action.identifier, search: email(1) })
  assert.equal(found.length, 2)
  state.ticket = mine[0]
})

scan('scan : statistiques avant validation', async () => {
  const [stats] = await node({ resource: 'scan', operation: 'stats', eventUuid: state.action.identifier })
  assert.equal(stats.scanned_tickets, 0)
  assert.ok(stats.valid_tickets >= 2)
  state.validBefore = stats.valid_tickets
})

scan('scan : valider la présence sur une réservation entière', async () => {
  const [first] = await node({ resource: 'scan', operation: 'validateReservation', eventUuid: state.action.identifier, reservationUuid: state.resa1.identifier })
  assert.equal(first.success, true)
  assert.equal(first.validated_count, 2)
  const [again] = await node({ resource: 'scan', operation: 'validateReservation', eventUuid: state.action.identifier, reservationUuid: state.resa1.identifier })
  assert.equal(again.success, false)
  assert.equal(again.code, 'nothing_to_validate')
})

scan('scan : valider un billet seul', async () => {
  const [resa] = await node({ resource: 'reservation', operation: 'create', email: email(8), priceUuid: state.freePrice, eventUuid: state.action.identifier, quantity: 1, additionalFields: {} })
  const [ticket] = await node({ resource: 'scan', operation: 'searchTickets', eventUuid: state.action.identifier, search: resa.identifier })
  const [first] = await node({ resource: 'scan', operation: 'validateTicket', eventUuid: state.action.identifier, ticketUuid: ticket.uuid })
  assert.equal(first.success, true)
  assert.equal(first.code, 'ticket_scanned')
  const [again] = await node({ resource: 'scan', operation: 'validateTicket', eventUuid: state.action.identifier, ticketUuid: ticket.uuid })
  assert.equal(again.code, 'ticket_already_scanned')
  const [stats] = await node({ resource: 'scan', operation: 'stats', eventUuid: state.action.identifier })
  assert.equal(stats.scanned_tickets, 3)
})

scan('scan : réservation absente de l\'événement, erreur claire', async () => {
  const { error } = await nodeError({ resource: 'scan', operation: 'validateReservation', eventUuid: state.paidEvent.identifier, reservationUuid: state.resa1.identifier })
  assert.match(error, /Aucun billet de la réservation/)
  const invalid = await nodeError({ resource: 'scan', operation: 'stats', eventUuid: 'pas-un-uuid' })
  assert.match(invalid.error, /invalid_uuid/)
})

scan('billet (ancienne API) : lire', async () => {
  try {
    const [ticket] = await node({ resource: 'ticket', operation: 'get', uuid: state.ticket.uuid })
    assert.ok(ticket)
    notes.push('billet v1 : lecture autorisée pour cette clé')
  } catch (error) {
    // Réservé aux clés d'un admin du lieu : un refus est attendu sinon.
    assert.match(error.message, /clé refusée|403|Informations/)
    notes.push(`billet v1 : ${error.message}`)
  }
})

// ===================== Bénévolat =====================

live('bénévolat : tâches', async () => {
  const [task] = await node({ resource: 'volunteerTask', operation: 'create', name: `${PREFIX} bar`, description: 'Service au bar' })
  assert.ok(task.identifier)
  created.tasks.push(task.identifier)
  const [updated] = await node({ resource: 'volunteerTask', operation: 'update', uuid: task.identifier, updateFields: { description: 'Service au bar (modifié)' } })
  assert.equal(updated.description, 'Service au bar (modifié)')
  const tasks = await node({ resource: 'volunteerTask', operation: 'list' })
  assert.ok(tasks.some((t) => t.identifier === task.identifier))
  const [read] = await node({ resource: 'volunteerTask', operation: 'get', uuid: task.identifier })
  assert.equal(read.name, `${PREFIX} bar`)
  state.task = task
  const bad = await nodeError({ resource: 'volunteerTask', operation: 'create', name: 'deux\nlignes' })
  notes.push(`tâche sur deux lignes : ${bad.error}`)
})

live('bénévolat : plannings', async () => {
  const slug = `n8n-test-${STAMP}`
  const [planning] = await node({
    resource: 'volunteerPlanning', operation: 'create', name: `${PREFIX} planning`, slug,
    additionalFields: { description: 'Planning de test', published: true, delaiDesinscriptionHeures: 12 },
  })
  assert.ok(planning.identifier)
  created.plannings.push(planning.identifier)
  const [bySlug] = await node({ resource: 'volunteerPlanning', operation: 'get', uuid: slug })
  assert.equal(bySlug.identifier, planning.identifier)
  const [updated] = await node({ resource: 'volunteerPlanning', operation: 'update', uuid: planning.identifier, updateFields: { name: `${PREFIX} planning modifié` } })
  assert.equal(updated.name, `${PREFIX} planning modifié`)
  const plannings = await node({ resource: 'volunteerPlanning', operation: 'list' })
  assert.ok(plannings.some((p) => p.identifier === planning.identifier))
  state.planning = planning
})

live('bénévolat : créneaux', async () => {
  const [slot] = await node({
    resource: 'volunteerNeed', operation: 'create', planningUuid: state.planning.identifier, taskUuid: state.task.identifier,
    fullDay: false, startDate: at(52, 9), endDate: at(52, 12), nombreSouhaite: 2,
  })
  assert.ok(slot.identifier)
  created.needs.push(slot.identifier)
  assert.equal(slot.superEvent?.identifier, state.planning.identifier)
  assert.equal(slot.about?.identifier, state.task.identifier)
  const [day] = await node({
    resource: 'volunteerNeed', operation: 'create', planningUuid: state.planning.identifier, taskUuid: state.task.identifier,
    fullDay: true, startDate: at(53, 0), endDate: '', nombreSouhaite: 1,
  })
  created.needs.push(day.identifier)
  assert.equal(String(day.startDate).slice(0, 10), at(53, 0).slice(0, 10))
  const listed = await node({ resource: 'volunteerNeed', operation: 'list', filters: { planning: state.planning.identifier, dateFrom: at(52, 0), dateTo: at(52, 23) } })
  assert.deepEqual(listed.map((n) => n.identifier), [slot.identifier])
  const [updated] = await node({ resource: 'volunteerNeed', operation: 'update', uuid: slot.identifier, updateFields: { startDate: at(52, 14), endDate: at(52, 18), nombreSouhaite: 3 } })
  assert.match(String(updated.startDate), /T14:00/)
  const [read] = await node({ resource: 'volunteerNeed', operation: 'get', uuid: slot.identifier })
  assert.equal(read.identifier, slot.identifier)
  state.need = slot
})

live('bénévolat : inscriptions', async () => {
  const signup = { resource: 'volunteerSignup', operation: 'create', needUuid: state.need.identifier, email: email(9), givenName: 'Test', familyName: 'Bénévole' }
  const [first] = await node(signup)
  assert.ok(first.identifier)
  created.signups.push(first.identifier)
  assert.equal(first.agent?.email, email(9))
  const [again] = await node(signup)
  assert.equal(again.identifier, first.identifier, 'une seule inscription par personne et créneau')
  const listed = await node({ resource: 'volunteerSignup', operation: 'list', filters: { need: state.need.identifier } })
  assert.deepEqual(listed.map((s) => s.identifier), [first.identifier])
  const [read] = await node({ resource: 'volunteerSignup', operation: 'get', uuid: first.identifier })
  assert.equal(read.object?.identifier, state.need.identifier)
  const [removed] = await node({ resource: 'volunteerSignup', operation: 'delete', uuid: first.identifier })
  assert.equal(removed.success, true)
  created.signups.pop()
})

live('bénévolat : suppressions (tâche encore utilisée refusée)', async () => {
  const { error } = await nodeError({ resource: 'volunteerTask', operation: 'delete', uuid: state.task.identifier })
  notes.push(`tâche utilisée : ${error}`)
  for (const uuid of created.needs.splice(0)) await node({ resource: 'volunteerNeed', operation: 'delete', uuid })
  await node({ resource: 'volunteerPlanning', operation: 'delete', uuid: created.plannings.pop() })
  const [removed] = await node({ resource: 'volunteerTask', operation: 'delete', uuid: created.tasks.pop() })
  assert.equal(removed.success, true)
})

// ===================== Portefeuille =====================

live('portefeuille : sans clé d\'idempotence, refusé avant tout appel', async () => {
  const before = journal.length
  const { error } = await nodeError({ resource: 'wallet', operation: 'refill', email: email(1), asset: '00000000-0000-0000-0000-000000000000', amount: 1, idempotencyKey: '' })
  assert.match(error, /Idempotency Key obligatoire/)
  assert.equal(journal.length, before)
})

const credit = (name, fn) => live(name, fn, { skip: SKIP_ALL || ((!ASSET || !CREDIT_EMAIL) && 'TIBILLET_ASSET ou TIBILLET_CREDIT_EMAIL absent') })

credit('portefeuille : crédit, rejeu sans double crédit, clé réutilisée refusée', async () => {
  const params = { resource: 'wallet', operation: 'refill', email: CREDIT_EMAIL, asset: ASSET, amount: CREDIT_AMOUNT, idempotencyKey: `n8n-test-${STAMP}` }
  const [first] = await node(params)
  assert.equal(first.alreadyCredited, false)
  assert.equal(Number(first.amount), CREDIT_AMOUNT)
  const [replay] = await node(params)
  assert.equal(replay.alreadyCredited, true)
  const conflict = await nodeError({ ...params, amount: CREDIT_AMOUNT + 1 })
  notes.push(`même clé, autre montant : ${conflict.error}`)
  const wrongAsset = await nodeError({ ...params, asset: '00000000-0000-0000-0000-000000000000', idempotencyKey: `n8n-test-${STAMP}-b` })
  notes.push(`actif inconnu : ${wrongAsset.error}`)
})

// ===================== Sécurité =====================

live('sécurité : identifiant suspect refusé sans appel', async () => {
  const before = journal.length
  const { error } = await nodeError({ resource: 'event', operation: 'delete', uuid: '../pages/accueil' })
  assert.match(error, /invalide/)
  assert.equal(journal.length, before)
})

live('sécurité : clé refusée, message clair (API et scan)', async () => {
  const saved = { ...CREDENTIALS }
  CREDENTIALS.tiBilletApi = { baseUrl: BASE_URL, apiKey: 'fausse.cle' }
  CREDENTIALS.tiBilletScanApi = { baseUrl: BASE_URL, apiKey: 'fausse.cle' }
  try {
    for (const params of [{ resource: 'event', operation: 'list', filters: {} }, { resource: 'scan', operation: 'listEvents' }]) {
      assert.match((await nodeError(params)).error, /clé refusée/)
    }
  } finally {
    Object.assign(CREDENTIALS, saved)
  }
})

// ===================== Nettoyage =====================

live('nettoyage : supprimer les événements, dépublier ceux qui ont des réservations', async () => {
  for (const uuid of [...created.events].reverse()) {
    const booked = await node({ resource: 'reservation', operation: 'list', eventUuid: uuid })
    if (booked.length) {
      const { error } = await nodeError({ resource: 'event', operation: 'delete', uuid })
      assert.match(error, /réservation.*Dépublier/)
      await node({ resource: 'event', operation: 'cancel', uuid })
    } else {
      const [removed] = await node({ resource: 'event', operation: 'delete', uuid })
      assert.equal(removed.success, true)
    }
    created.events.splice(created.events.indexOf(uuid), 1)
  }
  const left = await node({ resource: 'event', operation: 'list', filters: { search: PREFIX } })
  assert.equal(left.length, 0)
})
