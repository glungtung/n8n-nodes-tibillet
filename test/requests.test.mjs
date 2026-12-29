// Batterie simulée : vérifie chaque requête envoyée à TiBillet, sans réseau.
// Un faux contexte n8n enregistre les appels et renvoie une réponse préparée.
// Lancer : npm test (compile puis exécute).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { NodeHelpers, Workflow } = require('n8n-workflow')
const { TiBillet } = require('../dist/nodes/TiBillet/TiBillet.node.js')
const { TiBilletTrigger } = require('../dist/nodes/TiBilletTrigger/TiBilletTrigger.node.js')
const { TiBilletApi } = require('../dist/credentials/TiBilletApi.credentials.js')
const { TiBilletScanApi } = require('../dist/credentials/TiBilletScanApi.credentials.js')

const EVENT = '11111111-1111-1111-1111-111111111111'
const PRICE = '22222222-2222-2222-2222-222222222222'
const PRODUCT = '33333333-3333-3333-3333-333333333333'
const RESA = '44444444-4444-4444-4444-444444444444'
const PROP = (name, value) => ({ '@type': 'PropertyValue', name, value })

/** Erreur HTTP comme la lève n8n (NodeApiError : httpCode + context.data). */
function httpError(status, data) {
  const error = new Error('Bad request - please check your parameters')
  error.httpCode = String(status)
  if (data !== undefined) error.context = { data }
  return error
}

/**
 * Exécute le node avec des paramètres (un item). `respond(request)` renvoie la réponse
 * (ou lève une erreur). Rend { output, calls, error }.
 */
async function run(params, respond = () => ({}), { continueOnFail = false, onError, baseUrl } = {}) {
  const calls = []
  const ctx = {
    getInputData: () => [{ json: {} }],
    getNode: () => ({ id: '1', name: 'TiBillet', type: 'n8n-nodes-tibillet.tiBillet', typeVersion: 1, position: [0, 0], parameters: {}, onError }),
    getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
    getCredentials: async (name) => ({ baseUrl: baseUrl ?? `https://${name}.test/`, apiKey: 'secret' }),
    continueOnFail: () => continueOnFail,
    getTimezone: () => 'Indian/Reunion',
    helpers: {
      httpRequestWithAuthentication: async (credential, request) => {
        calls.push({ credential, ...request })
        return respond({ credential, ...request })
      },
    },
  }
  try {
    const [output] = await new TiBillet().execute.call(ctx)
    return { output: output.map((item) => item.json), calls }
  } catch (error) {
    return { error, calls }
  }
}

/** Raccourci : une seule requête attendue, renvoyée avec la sortie. */
async function one(params, respond) {
  const result = await run(params, respond)
  if (result.error) throw result.error
  assert.equal(result.calls.length, 1, 'une seule requête attendue')
  return { call: result.calls[0], output: result.output }
}

// ===================== Description du node =====================

test('description : chaque opération résout ses champs dans n8n, sans conflit de type', () => {
  const description = new TiBillet().description
  const types = {}
  for (const p of description.properties) (types[p.name] ??= new Set()).add(p.type)
  const clashes = Object.entries(types).filter(([, set]) => set.size > 1)
  assert.deepEqual(clashes, [])
  const resources = description.properties.find((p) => p.name === 'resource').options.map((o) => o.value)
  const node = { name: 'TiBillet', type: 'tiBillet', typeVersion: 1, parameters: {} }
  let count = 0
  for (const resource of resources) {
    const selectors = description.properties.filter((p) => p.name === 'operation' && p.displayOptions.show.resource.includes(resource))
    assert.equal(selectors.length, 1, `un sélecteur d'opération pour ${resource}`)
    for (const op of selectors[0].options) {
      const params = NodeHelpers.getNodeParameters(description.properties, { resource, operation: op.value }, true, false, node)
      assert.ok(params, `${resource}.${op.value}`)
      count++
    }
  }
  assert.equal(count, 43)
})

test('description : la clé de scan ne sert qu\'à la ressource Scan', () => {
  const { credentials, properties } = new TiBillet().description
  // Chaque ressource affiche une seule credential : une nouvelle ressource doit être ajoutée à la liste.
  for (const { value } of properties.find((p) => p.name === 'resource').options) {
    const shown = credentials.filter((c) => c.required && c.displayOptions.show.resource.includes(value)).map((c) => c.name)
    assert.deepEqual(shown, [value === 'scan' ? 'tiBilletScanApi' : 'tiBilletApi'], value)
  }
  assert.equal(new TiBilletApi().authenticate.properties.headers.Authorization, '=Api-Key {{$credentials.apiKey}}')
  assert.equal(new TiBilletScanApi().authenticate.properties.headers.Authorization, '=Api-Key {{$credentials.apiKey}}')
  assert.equal(new TiBilletScanApi().test.request.url, '/scan/check_api_scan/')
})

test('credential : la clé API est testée sur la route keytest, sans lire la réponse', () => {
  const { request, rules } = new TiBilletApi().test
  assert.equal(request.url, '/api/user/keytest/')
  assert.equal(rules, undefined)
})

test('credential en http:// : le test des deux clés part en https://', () => {
  const { expression } = new Workflow({ nodes: [], connections: {}, active: false, nodeTypes: {} })
  for (const { test: { request } } of [new TiBilletApi(), new TiBilletScanApi()]) {
    const resolve = (baseUrl) =>
      expression.getParameterValue(request.baseURL, null, 0, 0, 'n8n', [], 'internal', { $credentials: { baseUrl } })
    assert.equal(resolve('http://tibillet.test'), 'https://tibillet.test')
    assert.equal(resolve(' HTTP://tibillet.test/'), 'https://tibillet.test/')
    assert.equal(resolve('https://tibillet.test'), 'https://tibillet.test')
  }
})

test('credential en http:// ou sans URL : refusée, la clé ne part pas en clair', async () => {
  for (const baseUrl of ['http://tibillet.test', 'tibillet.test', '']) {
    const { calls, error } = await run({ resource: 'event', operation: 'list' }, undefined, { baseUrl })
    assert.equal(calls.length, 0)
    assert.match(error.message, /must start with https:\/\//)
  }
})

// ===================== Événement =====================

test('événement créer : chaque type part en @type schema.org', async () => {
  const expected = { chantier: 'Event', action: 'Event', concert: 'MusicEvent', conference: 'EducationEvent', reunion: 'SocialEvent', festival: 'Festival', restauration: 'FoodEvent' }
  for (const [type, schemaType] of Object.entries(expected)) {
    const additionalFields = type === 'action' ? { additionalType: type, superEvent: EVENT } : { additionalType: type }
    const { call } = await one({ resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10T09:00:00', additionalFields }, () => ({ identifier: 'x' }))
    assert.equal(call.body['@type'], schemaType, type)
    assert.equal(call.body.additionalType, undefined, type)
  }
})

test('événement créer : tous les champs additionnels', async () => {
  const { call, output } = await one(
    {
      resource: 'event', operation: 'create', name: 'Chantier', startDate: '2027-01-10T09:00:00',
      additionalFields: {
        endDate: '2027-01-10T17:00:00', maximumAttendeeCapacity: 30, description: 'Long', disambiguatingDescription: 'Court',
        keywords: ' jardin, , atelier ', unpublished: true, private: true,
      },
    },
    () => ({ identifier: EVENT }),
  )
  assert.equal(call.method, 'POST')
  assert.equal(call.baseURL, 'https://tiBilletApi.test')
  assert.equal(call.url, '/api/v2/events/')
  assert.deepEqual(call.body, {
    name: 'Chantier', startDate: '2027-01-10T09:00:00', endDate: '2027-01-10T17:00:00', maximumAttendeeCapacity: 30,
    description: 'Long', disambiguatingDescription: 'Court', keywords: ['jardin', 'atelier'],
    eventStatus: 'https://schema.org/EventCancelled', audience: { '@type': 'Audience', audienceType: 'private' },
  })
  assert.deepEqual(output, [{ identifier: EVENT }])
})

test('événement créer : valeurs venues d\'expressions (vides, accents, libellé TiBillet)', async () => {
  const empty = await one({ resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10', additionalFields: { endDate: '', additionalType: '', superEvent: '', maximumAttendeeCapacity: '', description: '' } }, () => ({ identifier: 'x' }))
  assert.deepEqual(empty.call.body, { name: 'E', startDate: '2027-01-10' })
  const accent = await one({ resource: 'event', operation: 'create', name: 'R', startDate: '2027-01-10', additionalFields: { additionalType: 'Réunion' } }, () => ({}))
  assert.equal(accent.call.body['@type'], 'SocialEvent')
  const label = await one({ resource: 'event', operation: 'create', name: 'V', startDate: '2027-01-10', additionalFields: { additionalType: 'volontariat' } }, () => ({}))
  assert.equal(label.call.body['@type'], undefined)
  assert.equal(label.call.body.additionalType, 'volontariat')
})

test('événement créer : une action sans parent est refusée avant tout appel', async () => {
  const { error, calls } = await run({ resource: 'event', operation: 'create', name: 'A', startDate: '2027-01-10', additionalFields: { additionalType: 'action' } })
  assert.equal(calls.length, 0)
  assert.match(error.message, /parent/)
})

test('événement créer : prix « 0,00 » crée un tarif free booking et renvoie tarif_uuid', async () => {
  const { output, calls } = await run(
    { resource: 'event', operation: 'create', name: 'Chantier', startDate: '2027-01-10', ticketPrice: '0,00', additionalFields: {} },
    (r) => (r.url === '/api/v2/events/' ? { identifier: EVENT } : { offers: [{ identifier: PRICE }] }),
  )
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[1].body, {
    '@context': 'https://schema.org', '@type': 'Product', name: 'Chantier', category: 'free booking',
    isRelatedTo: { '@type': 'Event', identifier: EVENT },
    offers: [{ '@type': 'Offer', name: 'Inscription', price: '0.00', priceCurrency: 'EUR' }],
  })
  assert.equal(output[0].tarif_uuid, PRICE)
})

test('événement créer : si le tarif échoue, l\'événement est supprimé', async () => {
  const { error, calls } = await run(
    { resource: 'event', operation: 'create', name: 'Concert', startDate: '2027-01-10', ticketPrice: '5', additionalFields: {} },
    (r) => {
      if (r.url === '/api/v2/events/') return { identifier: EVENT }
      if (r.url === '/api/v2/products/') throw httpError(400, { offers: ['Prix invalide.'] })
      return ''
    },
  )
  assert.equal(calls[1].body.category, 'ticket booking')
  assert.equal(calls[2].method, 'DELETE')
  assert.equal(calls[2].url, `/api/v2/events/${EVENT}/`)
  assert.match(error.message, /offers: Prix invalide\..*The event was deleted/)
})

test('événement créer : si le tarif ET la suppression échouent, le message le dit', async () => {
  const { error } = await run(
    { resource: 'event', operation: 'create', name: 'Concert', startDate: '2027-01-10', ticketPrice: '5', additionalFields: {} },
    (r) => {
      if (r.url === '/api/v2/events/') return { identifier: EVENT }
      throw httpError(500, '<html>Server Error</html>')
    },
  )
  assert.match(error.message, new RegExp(`error 500.*${EVENT} could not be deleted`))
})

test('prix : contrôlé avant tout appel (TiBillet répond 500 sur un texte)', async () => {
  for (const ticketPrice of ['abc', '5 €', '-3', '10000', '7.505', '5.']) {
    const { error, calls } = await run({ resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10', ticketPrice, additionalFields: {} })
    assert.equal(calls.length, 0, ticketPrice)
    assert.match(error.message, /Invalid price/, ticketPrice)
  }
  const product = await run({ resource: 'product', operation: 'create', name: 'P', eventUuid: EVENT, price: '5 €' })
  assert.equal(product.calls.length, 0)
  assert.match(product.error.message, /Invalid price/)
  // Nombre venu d'une expression : arrondi au centime.
  const numeric = await run(
    { resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10', ticketPrice: 7.5, additionalFields: {} },
    (r) => (r.url === '/api/v2/events/' ? { identifier: EVENT } : { offers: [{ identifier: PRICE }] }),
  )
  assert.equal(numeric.calls[1].body.offers[0].price, '7.50')
  // Tarif partagé renseigné : le prix est ignoré, même invalide.
  const shared = await run(
    { resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10', linkProductId: PRODUCT, ticketPrice: 'abc', additionalFields: {} },
    (r) => (r.method === 'GET' ? { offers: [{ identifier: PRICE }] } : { identifier: EVENT }),
  )
  assert.equal(shared.error, undefined)
  assert.equal(shared.calls[1].url, `/api/v2/events/${EVENT}/link-product/`)
})

test('événement créer : tarif partagé lié par link-product', async () => {
  const { output, calls } = await run(
    { resource: 'event', operation: 'create', name: 'Action', startDate: '2027-01-10', linkProductId: PRODUCT, ticketPrice: '3', additionalFields: {} },
    (r) => (r.method === 'GET' ? { offers: [{ identifier: PRICE }] } : { identifier: EVENT }),
  )
  assert.equal(calls.length, 3)
  assert.equal(calls[1].url, `/api/v2/events/${EVENT}/link-product/`)
  assert.deepEqual(calls[1].body, { productId: PRODUCT })
  assert.equal(calls[2].url, `/api/v2/products/${PRODUCT}/`)
  assert.equal(output[0].tarif_uuid, PRICE)
})

test('événement lister : déplie results, filtres en query string', async () => {
  const all = await one({ resource: 'event', operation: 'list', filters: {} }, () => ({ results: [{ identifier: 'a' }, { identifier: 'b' }] }))
  assert.equal(all.call.url, '/api/v2/events/')
  assert.deepEqual(all.call.qs, {})
  assert.equal(all.output.length, 2)
  const future = await one({ resource: 'event', operation: 'list', filters: { onlyFuture: true, search: 'jardin' } }, () => ({ results: [] }))
  assert.deepEqual(future.call.qs, { only_futur: 1, filter: 'jardin' })
  assert.deepEqual(future.output, [])
  const days = await one({ resource: 'event', operation: 'list', filters: { onlyFuture: true, nextDays: 30 } }, () => ({ results: [] }))
  assert.deepEqual(days.call.qs, { next_days: 30 })
})

test('événement lire : par UUID ou par slug', async () => {
  const byUuid = await one({ resource: 'event', operation: 'get', uuid: EVENT }, () => ({ identifier: EVENT }))
  assert.equal(byUuid.call.method, 'GET')
  assert.equal(byUuid.call.url, `/api/v2/events/${EVENT}/`)
  const bySlug = await one({ resource: 'event', operation: 'get', uuid: ' concert-du-10-janvier ' }, () => ({}))
  assert.equal(bySlug.call.url, '/api/v2/events/concert-du-10-janvier/')
})

test('événement modifier : PATCH v2 de tous les champs', async () => {
  const { call } = await one({
    resource: 'event', operation: 'update', uuid: EVENT,
    updateFields: {
      name: 'X', startDate: '2027-01-11T09:00:00', endDate: '2027-01-11T12:00:00', description: 'D', disambiguatingDescription: 'C',
      maximumAttendeeCapacity: 0, keywords: '', eventStatus: 'EventScheduled',
    },
  })
  assert.equal(call.method, 'PATCH')
  assert.equal(call.url, `/api/v2/events/${EVENT}/`)
  assert.deepEqual(call.body, {
    name: 'X', startDate: '2027-01-11T09:00:00', endDate: '2027-01-11T12:00:00', description: 'D', disambiguatingDescription: 'C',
    maximumAttendeeCapacity: 0, keywords: [], eventStatus: 'https://schema.org/EventScheduled',
  })
})

test('événement modifier : champs vides ignorés, rien à modifier refusé', async () => {
  const legacy = await one({ resource: 'event', operation: 'update', uuid: EVENT, updateFields: { name: 'X', startDate: '', endDate: '', description: '' } })
  assert.deepEqual(legacy.call.body, { name: 'X' })
  const { error, calls } = await run({ resource: 'event', operation: 'update', uuid: EVENT, updateFields: { endDate: '' } })
  assert.equal(calls.length, 0)
  assert.match(error.message, /No field/)
})

test('événement : dépublier et republier', async () => {
  const cancel = await one({ resource: 'event', operation: 'cancel', uuid: EVENT })
  assert.equal(cancel.call.method, 'PATCH')
  assert.deepEqual(cancel.call.body, { eventStatus: 'https://schema.org/EventCancelled' })
  const publish = await one({ resource: 'event', operation: 'publish', uuid: EVENT })
  assert.deepEqual(publish.call.body, { eventStatus: 'https://schema.org/EventScheduled' })
})

test('événement lier un produit : renvoie l\'événement et tarif_uuid', async () => {
  const { output, calls } = await run(
    { resource: 'event', operation: 'linkProduct', uuid: EVENT, productId: PRODUCT },
    (r) => (r.method === 'GET' ? { offers: [{ identifier: PRICE }] } : { identifier: EVENT, name: 'E' }),
  )
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].url, `/api/v2/events/${EVENT}/link-product/`)
  assert.deepEqual(output, [{ identifier: EVENT, name: 'E', tarif_uuid: PRICE }])
})

test('événement supprimer : objet exploitable sur un 204', async () => {
  const { call, output } = await one({ resource: 'event', operation: 'delete', uuid: EVENT }, () => '')
  assert.equal(call.method, 'DELETE')
  assert.deepEqual(output, [{ success: true, uuid: EVENT }])
})

test('événement supprimer : refus de TiBillet (500) expliqué, code HTTP gardé', async () => {
  const refused = await run({ resource: 'event', operation: 'delete', uuid: EVENT }, () => { throw httpError(500) }, { continueOnFail: true })
  assert.match(refused.output[0].error, /reservation.*Unpublish/)
  assert.equal(refused.output[0].statusCode, 500)
  const missing = await run({ resource: 'event', operation: 'delete', uuid: EVENT }, () => { throw httpError(404, { detail: 'Pas trouvé.' }) }, { continueOnFail: true })
  assert.deepEqual(missing.output, [{ error: 'Pas trouvé.', statusCode: 404 }])
})

test('sécurité : un identifiant hors UUID/slug est refusé sans appel, partout', async () => {
  const cases = [
    { resource: 'event', operation: 'delete', uuid: '../pages/accueil' },
    { resource: 'event', operation: 'update', uuid: 'a/b', updateFields: { name: 'x' } },
    { resource: 'event', operation: 'linkProduct', uuid: EVENT, productId: '?x=1' },
    { resource: 'event', operation: 'create', name: 'E', startDate: '2027-01-10', linkProductId: '../x', additionalFields: {} },
    { resource: 'product', operation: 'get', uuid: '%2e%2e' },
    { resource: 'reservation', operation: 'get', uuid: '' },
    { resource: 'membership', operation: 'get', uuid: 'a b' },
    { resource: 'ticket', operation: 'get', uuid: '..' },
    { resource: 'volunteerPlanning', operation: 'delete', uuid: '../../events' },
  ]
  for (const params of cases) {
    const { error, calls } = await run(params)
    assert.match(error.message, /^Invalid /, JSON.stringify(params))
    assert.equal(calls.length, 0, JSON.stringify(params))
  }
})

// ===================== Produit =====================

test('produit : créer (payant, virgule), lister, lire', async () => {
  const created = await one({ resource: 'product', operation: 'create', name: 'Repas', eventUuid: EVENT, price: '7,50', currency: 'EUR', offerName: 'Plein tarif' })
  assert.equal(created.call.url, '/api/v2/products/')
  assert.equal(created.call.body.category, 'ticket booking')
  assert.deepEqual(created.call.body.offers, [{ '@type': 'Offer', name: 'Plein tarif', price: '7.50', priceCurrency: 'EUR' }])
  const free = await one({ resource: 'product', operation: 'create', name: 'Libre', eventUuid: EVENT })
  assert.equal(free.call.body.category, 'free booking')
  assert.equal(free.call.body.offers[0].price, '0.00')
  const list = await one({ resource: 'product', operation: 'list' }, () => ({ results: [{ identifier: PRODUCT }] }))
  assert.equal(list.call.url, '/api/v2/products/')
  assert.deepEqual(list.output, [{ identifier: PRODUCT }])
  const get = await one({ resource: 'product', operation: 'get', uuid: PRODUCT }, () => ({ identifier: PRODUCT }))
  assert.equal(get.call.url, `/api/v2/products/${PRODUCT}/`)
})

// ===================== Réservation =====================

test('réservation créer : corps schema.org complet', async () => {
  const { call } = await one({ resource: 'reservation', operation: 'create', email: 'a@b.fr', priceUuid: PRICE, eventUuid: EVENT, quantity: 2, additionalFields: {} })
  assert.equal(call.url, '/api/v2/reservations/')
  assert.deepEqual(call.body, {
    '@context': 'https://schema.org', '@type': 'Reservation',
    underName: { '@type': 'Person', email: 'a@b.fr' },
    reservedTicket: [{ '@type': 'Ticket', identifier: PRICE, ticketQuantity: 2 }],
    additionalProperty: [PROP('confirmed', true)],
    reservationFor: { '@type': 'Event', identifier: EVENT },
  })
})

test('réservation créer : formulaire complémentaire, paiement sur place, événement facultatif', async () => {
  const { call } = await one({
    resource: 'reservation', operation: 'create', email: 'a@b.fr', priceUuid: PRICE, eventUuid: '', quantity: 1,
    additionalFields: { customForm: '{"taille":"M"}', paymentMethod: 'card' },
  })
  assert.equal(call.body.reservationFor, undefined)
  assert.deepEqual(call.body.additionalProperty, [PROP('confirmed', true), PROP('customForm', { taille: 'M' }), PROP('paymentMethod', 'card')])
  const empty = await one({ resource: 'reservation', operation: 'create', email: 'a@b.fr', priceUuid: PRICE, additionalFields: { customForm: '{}' } })
  assert.deepEqual(empty.call.body.additionalProperty, [PROP('confirmed', true)])
})

test('formulaire complémentaire : les réponses vides (null) ne partent pas, false et 0 oui', async () => {
  const customForm = { taille: null, repas: undefined, accord: false, enfants: 0 }
  for (const resource of ['reservation', 'membership']) {
    const { call } = await one({ resource, operation: 'create', email: 'a@b.fr', priceUuid: PRICE, additionalFields: { customForm } })
    assert.deepEqual(call.body.additionalProperty.find((p) => p.name === 'customForm').value, { accord: false, enfants: 0 })
  }
})

test('réservation créer : formulaire complémentaire invalide refusé sans appel', async () => {
  for (const customForm of ['{taille: M}', '["M"]', '"M"']) {
    const { error, calls } = await run({ resource: 'reservation', operation: 'create', email: 'a@b.fr', priceUuid: PRICE, additionalFields: { customForm } })
    assert.equal(calls.length, 0)
    assert.match(error.message, /Custom form/)
  }
})

test('réservation : lire, lister (tout ou par événement)', async () => {
  const get = await one({ resource: 'reservation', operation: 'get', uuid: RESA }, () => ({ identifier: RESA }))
  assert.equal(get.call.url, `/api/v2/reservations/${RESA}/`)
  const all = await one({ resource: 'reservation', operation: 'list', eventUuid: '' }, () => ({ results: [{ identifier: RESA }, { identifier: 'b' }] }))
  assert.equal(all.call.url, '/api/v2/reservations/')
  assert.deepEqual(all.call.qs, {})
  assert.equal(all.output.length, 2)
  const byEvent = await one({ resource: 'reservation', operation: 'list', eventUuid: EVENT }, () => ({ results: [] }))
  assert.deepEqual(byEvent.call.qs, { event: EVENT })
})

// ===================== Adhésion =====================

test('adhésion créer : minimale puis complète (offerte)', async () => {
  const minimal = await one({ resource: 'membership', operation: 'create', email: 'a@b.fr', priceUuid: PRICE, additionalFields: {} })
  assert.equal(minimal.call.url, '/api/v2/memberships/')
  assert.deepEqual(minimal.call.body, {
    '@context': 'https://schema.org', '@type': 'ProgramMembership',
    member: { '@type': 'Person', email: 'a@b.fr' },
    membershipPlan: { '@type': 'Offer', identifier: PRICE },
    additionalProperty: [PROP('paymentMode', 'FREE')],
  })
  const full = await one({
    resource: 'membership', operation: 'create', email: 'a@b.fr', priceUuid: PRICE,
    additionalFields: { givenName: 'Ana', familyName: 'Lune', customAmount: 12.5, customForm: { 'num-adherent': '12' }, validUntil: '2027-12-31T00:00:00' },
  })
  assert.deepEqual(full.call.body.member, { '@type': 'Person', email: 'a@b.fr', givenName: 'Ana', familyName: 'Lune' })
  assert.deepEqual(full.call.body.additionalProperty, [PROP('paymentMode', 'FREE'), PROP('customAmount', 12.5), PROP('customForm', { 'num-adherent': '12' })])
  assert.equal(full.call.body.validUntil, '2027-12-31T00:00:00')
})

test('adhésion lire', async () => {
  const { call } = await one({ resource: 'membership', operation: 'get', uuid: RESA }, () => ({ identifier: RESA }))
  assert.equal(call.method, 'GET')
  assert.equal(call.url, `/api/v2/memberships/${RESA}/`)
})

// ===================== Portefeuille =====================

test('portefeuille : la clé d\'idempotence est obligatoire', async () => {
  const { error, calls } = await run({ resource: 'wallet', operation: 'refill', email: 'a@b.fr', asset: PRODUCT, amount: 3, idempotencyKey: '  ' })
  assert.equal(calls.length, 0)
  assert.match(error.message, /Idempotency Key is required/)
})

test('portefeuille : crédit (201) puis rejeu (208)', async () => {
  const first = await one({ resource: 'wallet', operation: 'refill', email: 'a@b.fr', asset: PRODUCT, amount: 3, idempotencyKey: RESA }, () => ({ statusCode: 201, body: { identifier: 'x', amount: 3 } }))
  assert.equal(first.call.url, '/api/v2/wallet-refills/')
  assert.deepEqual(first.call.body, { email: 'a@b.fr', asset: PRODUCT, amount: 3 })
  assert.equal(first.call.headers['Idempotency-Key'], RESA)
  assert.equal(first.call.returnFullResponse, true)
  assert.deepEqual(first.output, [{ identifier: 'x', amount: 3, alreadyCredited: false }])
  const replay = await one({ resource: 'wallet', operation: 'refill', email: 'a@b.fr', asset: PRODUCT, amount: 3, idempotencyKey: RESA }, () => ({ statusCode: 208, body: { identifier: 'x', amount: 3 } }))
  assert.equal(replay.output[0].alreadyCredited, true)
})

// ===================== Billet (ancienne API) =====================

test('billet : lire en v1', async () => {
  const { call } = await one({ resource: 'ticket', operation: 'get', uuid: RESA }, () => ({ uuid: RESA }))
  assert.equal(call.credential, 'tiBilletApi')
  assert.equal(call.url, `/api/ticket/${RESA}/`)
})

// ===================== Scan =====================

test('scan : lister les événements avec la clé de scan', async () => {
  const { call, output } = await one({ resource: 'scan', operation: 'listEvents' }, () => ({ success: true, results: [{ uuid: EVENT }] }))
  assert.equal(call.credential, 'tiBilletScanApi')
  assert.equal(call.baseURL, 'https://tiBilletScanApi.test')
  assert.equal(call.method, 'GET')
  assert.equal(call.url, '/scan/events/')
  assert.deepEqual(output, [{ uuid: EVENT }])
})

test('scan : lister une page de billets (options de tri)', async () => {
  const { call, output } = await one(
    { resource: 'scan', operation: 'listTickets', eventUuid: EVENT, returnAll: false, listOptions: { page: 3, pageSize: 10, orderBy: 'last_name', orderDir: 'asc' } },
    () => ({ page: 3, total_pages: 9, results: [{ uuid: 't', qrcode_data: 'secret' }] }),
  )
  assert.equal(call.url, '/scan/list_tickets/')
  assert.deepEqual(call.body, { event_uuid: EVENT, page: 3, page_size: 10, order_by: 'last_name', order_dir: 'asc' })
  assert.deepEqual(output, [{ uuid: 't' }])
})

test('scan : lister tous les billets parcourt les pages et retire qrcode_data', async () => {
  const { output, calls } = await run(
    { resource: 'scan', operation: 'listTickets', eventUuid: EVENT, returnAll: true, listOptions: { page: 5, pageSize: 3 } },
    (r) => ({ page: r.body.page, total_pages: 3, results: [{ uuid: `p${r.body.page}`, qrcode_data: 'secret' }] }),
  )
  assert.deepEqual(calls.map((c) => [c.body.page, c.body.page_size]), [[1, 200], [2, 200], [3, 200]])
  assert.deepEqual(output, [{ uuid: 'p1' }, { uuid: 'p2' }, { uuid: 'p3' }])
  const empty = await run({ resource: 'scan', operation: 'listTickets', eventUuid: EVENT, returnAll: true, listOptions: {} }, () => ({ page: 1, total_pages: 0, results: [] }))
  assert.equal(empty.calls.length, 1)
  assert.deepEqual(empty.output, [])
})

test('scan : chercher des billets', async () => {
  const { call, output } = await one({ resource: 'scan', operation: 'searchTickets', eventUuid: EVENT, search: ' dupont ' }, () => ({ success: true, results: [{ uuid: 't', qrcode_data: 'x' }] }))
  assert.equal(call.url, '/scan/search_ticket/')
  assert.deepEqual(call.body, { event_uuid: EVENT, search: 'dupont' })
  assert.deepEqual(output, [{ uuid: 't' }])
})

test('scan : valider un billet, refus rendu tel quel', async () => {
  const { call, output } = await one(
    { resource: 'scan', operation: 'validateTicket', eventUuid: EVENT, ticketUuid: RESA },
    () => ({ success: false, code: 'ticket_already_scanned', message: 'Ticket already scanned' }),
  )
  assert.equal(call.url, '/scan/validate_ticket/')
  assert.deepEqual(call.body, { event_uuid: EVENT, ticket_uuid: RESA })
  assert.equal(output[0].code, 'ticket_already_scanned')
})

test('scan : valider une réservation passe par un de ses billets', async () => {
  const { output, calls } = await run(
    { resource: 'scan', operation: 'validateReservation', eventUuid: EVENT, reservationUuid: RESA.toUpperCase() },
    (r) =>
      r.url === '/scan/search_ticket/'
        ? { success: true, results: [{ uuid: 'other', reservation_uuid: '4444' }, { uuid: 'tk1', reservation_uuid: RESA, qrcode_data: 'secret' }] }
        : { success: true, code: 'reservation_validated', validated_count: 2 },
  )
  assert.ok(calls.every((c) => c.credential === 'tiBilletScanApi'))
  assert.deepEqual(calls[0].body, { event_uuid: EVENT, search: RESA })
  assert.equal(calls[1].url, '/scan/validate_reservation/')
  assert.deepEqual(calls[1].body, { event_uuid: EVENT, ticket_uuid: 'tk1' })
  assert.equal(output[0].validated_count, 2)
})

test('scan : réservation sans billet dans l\'événement, erreur 404 claire', async () => {
  const { output, calls } = await run(
    { resource: 'scan', operation: 'validateReservation', eventUuid: EVENT, reservationUuid: RESA },
    () => ({ success: true, results: [] }),
    { continueOnFail: true },
  )
  assert.equal(calls.length, 1)
  assert.match(output[0].error, /No ticket of reservation/)
  assert.equal(output[0].statusCode, 404)
})

test('scan : statistiques', async () => {
  const { call } = await one({ resource: 'scan', operation: 'stats', eventUuid: EVENT }, () => ({ success: true, valid_tickets: 3, scanned_tickets: 1 }))
  assert.equal(call.url, '/scan/event_stats/')
  assert.deepEqual(call.body, { event_uuid: EVENT })
})

// ===================== Bénévolat =====================

test('bénévolat tâches : lister, lire, créer, modifier, supprimer', async () => {
  const list = await one({ resource: 'volunteerTask', operation: 'list' }, () => ({ results: [{ identifier: 't' }] }))
  assert.equal(list.call.url, '/api/v2/volunteer-tasks/')
  assert.deepEqual(list.call.qs, {})
  assert.deepEqual(list.output, [{ identifier: 't' }])
  const get = await one({ resource: 'volunteerTask', operation: 'get', uuid: EVENT })
  assert.equal(get.call.url, `/api/v2/volunteer-tasks/${EVENT}/`)
  const create = await one({ resource: 'volunteerTask', operation: 'create', name: 'Bar', description: 'Service' })
  assert.deepEqual(create.call.body, { name: 'Bar', description: 'Service' })
  const update = await one({ resource: 'volunteerTask', operation: 'update', uuid: EVENT, updateFields: { description: '' } })
  assert.equal(update.call.method, 'PATCH')
  assert.deepEqual(update.call.body, { description: '' })
  const remove = await one({ resource: 'volunteerTask', operation: 'delete', uuid: EVENT }, () => '')
  assert.equal(remove.call.method, 'DELETE')
  assert.deepEqual(remove.output, [{ success: true, uuid: EVENT }])
})

test('bénévolat plannings : créer, lire par slug, modifier, supprimer', async () => {
  const create = await one({ resource: 'volunteerPlanning', operation: 'create', name: 'Bar', slug: 'bar', additionalFields: { description: 'Festival', published: true, delaiDesinscriptionHeures: 12 } })
  assert.equal(create.call.url, '/api/v2/volunteer-plannings/')
  assert.deepEqual(create.call.body, {
    name: 'Bar', description: 'Festival',
    additionalProperty: [PROP('slug', 'bar'), PROP('published', true), PROP('delaiDesinscriptionHeures', 12)],
  })
  const get = await one({ resource: 'volunteerPlanning', operation: 'get', uuid: 'bar' })
  assert.equal(get.call.url, '/api/v2/volunteer-plannings/bar/')
  const update = await one({ resource: 'volunteerPlanning', operation: 'update', uuid: EVENT, updateFields: { name: 'Bar 2', published: false } })
  assert.deepEqual(update.call.body, { name: 'Bar 2', additionalProperty: [PROP('published', false)] })
  const empty = await run({ resource: 'volunteerPlanning', operation: 'update', uuid: EVENT, updateFields: {} })
  assert.match(empty.error.message, /No field/)
  const remove = await one({ resource: 'volunteerPlanning', operation: 'delete', uuid: EVENT }, () => '')
  assert.equal(remove.call.url, `/api/v2/volunteer-plannings/${EVENT}/`)
  const list = await one({ resource: 'volunteerPlanning', operation: 'list' }, () => ({ results: [] }))
  assert.deepEqual(list.call.qs, {})
})

test('bénévolat créneaux : horaire ou journée entière, fin obligatoire', async () => {
  const slot = await one({ resource: 'volunteerNeed', operation: 'create', planningUuid: EVENT, taskUuid: PRODUCT, fullDay: false, startDate: '2027-03-01T09:00:00', endDate: '2027-03-01T12:00:00', nombreSouhaite: 3 })
  assert.equal(slot.call.url, '/api/v2/volunteer-needs/')
  assert.deepEqual(slot.call.body, {
    superEvent: { identifier: EVENT }, about: { identifier: PRODUCT },
    startDate: '2027-03-01T09:00:00', endDate: '2027-03-01T12:00:00',
    additionalProperty: [PROP('nombreSouhaite', 3)],
  })
  const day = await one({ resource: 'volunteerNeed', operation: 'create', planningUuid: EVENT, taskUuid: PRODUCT, fullDay: true, startDate: '2027-03-01T00:00:00', endDate: '2027-03-01T12:00:00' })
  assert.equal(day.call.body.startDate, '2027-03-01')
  assert.equal(day.call.body.endDate, undefined)
  const missing = await run({ resource: 'volunteerNeed', operation: 'create', planningUuid: EVENT, taskUuid: PRODUCT, fullDay: false, startDate: '2027-03-01T09:00:00', endDate: '' })
  assert.equal(missing.calls.length, 0)
  assert.match(missing.error.message, /End is required/)
})

test('bénévolat créneaux : lister avec filtres, lire, modifier, supprimer', async () => {
  const list = await one({ resource: 'volunteerNeed', operation: 'list', filters: { planning: EVENT, task: PRODUCT, dateFrom: '2027-03-01T00:00:00', dateTo: new Date('2027-03-31T10:00:00Z') } }, () => ({ results: [] }))
  assert.deepEqual(list.call.qs, { planning: EVENT, task: PRODUCT, dateFrom: '2027-03-01', dateTo: '2027-03-31' })
  const get = await one({ resource: 'volunteerNeed', operation: 'get', uuid: EVENT })
  assert.equal(get.call.url, `/api/v2/volunteer-needs/${EVENT}/`)
  const update = await one({ resource: 'volunteerNeed', operation: 'update', uuid: EVENT, updateFields: { taskUuid: PRODUCT, startDate: '2027-03-02T14:00:00', endDate: '2027-03-02T18:00:00', nombreSouhaite: 2 } })
  assert.deepEqual(update.call.body, {
    about: { identifier: PRODUCT }, startDate: '2027-03-02T14:00:00', endDate: '2027-03-02T18:00:00',
    additionalProperty: [PROP('nombreSouhaite', 2)],
  })
  const fullDay = await one({ resource: 'volunteerNeed', operation: 'update', uuid: EVENT, updateFields: { fullDay: true, startDate: '2027-03-05T00:00:00' } })
  assert.deepEqual(fullDay.call.body, { startDate: '2027-03-05' })
  const remove = await one({ resource: 'volunteerNeed', operation: 'delete', uuid: EVENT }, () => '')
  assert.equal(remove.call.method, 'DELETE')
})

test('bénévolat créneaux : jour lu dans le fuseau du workflow pour une date UTC', async () => {
  const day = async (startDate) =>
    (await one({ resource: 'volunteerNeed', operation: 'create', planningUuid: EVENT, taskUuid: PRODUCT, fullDay: true, startDate })).call.body.startDate
  assert.equal(await day('2027-02-28T20:00:00.000Z'), '2027-03-01') // minuit à La Réunion
  assert.equal(await day(new Date('2027-02-28T20:00:00Z')), '2027-03-01')
  assert.equal(await day('2027-03-01T00:00:00.000+04:00'), '2027-03-01')
  assert.equal(await day('2027-03-01T23:30:00'), '2027-03-01')
  assert.equal(await day('2027-03-01'), '2027-03-01')
})

test('bénévolat créneaux : horaire modifié sans début, refusé au lieu d\'être ignoré', async () => {
  for (const updateFields of [{ endDate: '2027-03-01T12:00:00', nombreSouhaite: 2 }, { fullDay: true }]) {
    const { error, calls } = await run({ resource: 'volunteerNeed', operation: 'update', uuid: EVENT, updateFields })
    assert.equal(calls.length, 0)
    assert.match(error.message, /Start is required/)
  }
})

test('bénévolat inscriptions : créer, lister, lire, supprimer', async () => {
  const create = await one({ resource: 'volunteerSignup', operation: 'create', needUuid: EVENT, email: 'a@b.fr', givenName: 'Ana', familyName: '' })
  assert.equal(create.call.url, '/api/v2/volunteer-signups/')
  assert.deepEqual(create.call.body, { object: { identifier: EVENT }, agent: { email: 'a@b.fr', givenName: 'Ana' } })
  const list = await one({ resource: 'volunteerSignup', operation: 'list', filters: { need: EVENT, planning: PRODUCT } }, () => ({ results: [{ identifier: 's' }] }))
  assert.deepEqual(list.call.qs, { planning: PRODUCT, need: EVENT })
  assert.equal(list.output.length, 1)
  const get = await one({ resource: 'volunteerSignup', operation: 'get', uuid: EVENT })
  assert.equal(get.call.url, `/api/v2/volunteer-signups/${EVENT}/`)
  const remove = await one({ resource: 'volunteerSignup', operation: 'delete', uuid: EVENT }, () => '')
  assert.equal(remove.call.method, 'DELETE')
  const update = await run({ resource: 'volunteerSignup', operation: 'update', uuid: EVENT })
  assert.equal(update.calls.length, 0)
  assert.match(update.error.message, /Unknown operation/)
})

// ===================== Erreurs =====================

test('erreurs : champs DRF lisibles et code HTTP en continueOnFail', async () => {
  const { output } = await run(
    { resource: 'reservation', operation: 'get', uuid: RESA },
    () => { throw httpError(400, { underName: ['email is required.'], non_field_errors: ['Complet.'] }) },
    { continueOnFail: true },
  )
  assert.deepEqual(output, [{ error: 'underName: email is required. | Complet.', statusCode: 400 }])
})

test('erreurs : vers la sortie d\'erreur de n8n, seul le champ error', async () => {
  // Avec un autre champ, n8n envoie l'item vers la sortie normale.
  const options = { continueOnFail: true, onError: 'continueErrorOutput' }
  const refused = await run({ resource: 'reservation', operation: 'get', uuid: RESA }, () => { throw httpError(400, { non_field_errors: ['Complet.'] }) }, options)
  assert.deepEqual(refused.output, [{ error: 'Complet.' }])
  const invalid = await run({ resource: 'reservation', operation: 'get', uuid: 'a/b' }, undefined, options)
  assert.deepEqual(Object.keys(invalid.output[0]), ['error'])
})

test('erreurs : detail, API de scan, page HTML, texte, 403 expliqué', async () => {
  const cases = [
    [httpError(404, { detail: 'Pas trouvé.' }), 'Pas trouvé.'],
    [httpError(400, { success: false, error: 'Invalid uuid', code: 'invalid_uuid' }), 'Invalid uuid (invalid_uuid)'],
    [httpError(500, '<!DOCTYPE html><html>Server Error</html>'), 'TiBillet returned error 500.'],
    [httpError(502, 'Bad gateway'), 'Bad gateway'],
    [httpError(400, '{"amount": ["Doit être positif."]}'), 'amount: Doit être positif.'],
    [httpError(403, { detail: "Informations d'authentification non fournies." }), "Informations d'authentification non fournies. (key refused: check the key and its rights in the TiBillet admin)"],
    [Object.assign(new Error('getaddrinfo ENOTFOUND x.test'), {}), 'getaddrinfo ENOTFOUND x.test'],
  ]
  for (const [thrown, message] of cases) {
    const { output } = await run({ resource: 'event', operation: 'get', uuid: EVENT }, () => { throw thrown }, { continueOnFail: true })
    assert.equal(output[0].error, message)
  }
})

test('erreurs : sans continueOnFail, l\'erreur du node porte le message TiBillet', async () => {
  const { error } = await run({ resource: 'event', operation: 'get', uuid: EVENT }, () => { throw httpError(404, { detail: 'Pas trouvé.' }) })
  assert.equal(error.constructor.name, 'NodeOperationError')
  assert.equal(error.message, 'Pas trouvé.')
})

test('plusieurs items : un appel par item, sorties rattachées à leur item', async () => {
  const calls = []
  const ctx = {
    getInputData: () => [{ json: {} }, { json: {} }],
    getNode: () => ({ id: '1', name: 'TiBillet', type: 't', typeVersion: 1, position: [0, 0], parameters: {} }),
    getNodeParameter: (name, i, fallback) => ({ resource: 'reservation', operation: 'list', eventUuid: i ? EVENT : '' })[name] ?? fallback,
    getCredentials: async () => ({ baseUrl: 'https://x.test', apiKey: 'k' }),
    continueOnFail: () => false,
    helpers: { httpRequestWithAuthentication: async (_c, r) => { calls.push(r); return { results: [{ n: 1 }, { n: 2 }] } } },
  }
  const [output] = await new TiBillet().execute.call(ctx)
  assert.equal(calls.length, 2)
  assert.deepEqual(output.map((item) => item.pairedItem.item), [0, 0, 1, 1])
})

// ===================== Déclencheur =====================

test('trigger : filtre par type, acquitte les autres sans lancer le workflow', async () => {
  const fire = (events, body) =>
    new TiBilletTrigger().webhook.call({
      getBodyData: () => body,
      getNodeParameter: (name, fallback) => (name === 'events' ? events : fallback),
      helpers: { returnJsonArray: (list) => list.map((json) => ({ json })) },
    })
  assert.deepEqual(await fire('membership', { object: 'reservation', uuid: RESA }), {})
  assert.deepEqual(await fire('reservation', { object: 'membership', uuid: RESA }), {})
  const kept = await fire('membership', { object: 'membership', uuid: RESA, custom_form: { Taille: 'M' } })
  assert.equal(kept.workflowData[0][0].json.custom_form.Taille, 'M')
  const resa = await fire('reservation', { object: 'reservation', uuid: RESA, state: 'FA' })
  assert.equal(resa.workflowData[0][0].json.state, 'FA')
  const all = await fire('all', { object: 'reservation', uuid: RESA })
  assert.equal(all.workflowData[0][0].json.uuid, RESA)
})

/**
 * Appelle une méthode du déclencheur (checkExists, create, delete) comme n8n.
 * `webhooks` : ceux que TiBillet connaît déjà. `respond` remplace la réponse de TiBillet.
 */
async function hook(method, { events = 'all', manual = false, webhooks = [], respond } = {}) {
  const calls = []
  const node = { id: '1', name: 'TiBillet Trigger', type: 't', typeVersion: 1, position: [0, 0], parameters: {} }
  if (!manual) node.credentials = { tiBilletApi: { id: '1', name: 'TiBillet' } }
  const ctx = {
    getNode: () => node,
    getNodeParameter: () => events,
    getNodeWebhookUrl: () => HOOK,
    getCredentials: async () => ({ baseUrl: 'https://x.test', apiKey: 'k' }),
    helpers: {
      httpRequestWithAuthentication: async (credential, request) => {
        calls.push({ credential, ...request })
        return respond ? respond(request) : { results: webhooks }
      },
    },
  }
  try {
    return { result: await new TiBilletTrigger().webhookMethods.default[method].call(ctx), calls }
  } catch (error) {
    return { error, calls }
  }
}
const HOOK = 'https://n8n.test/webhook/abc/tibillet'
const WEBHOOK = (identifier, object, { target = HOOK, active = true } = {}) => ({
  identifier, object, target, additionalProperty: [PROP('active', active)],
})

test('trigger sans credential : aucun appel, l\'URL reste copiée à la main', async () => {
  assert.deepEqual(new TiBilletTrigger().description.credentials, [{ name: 'tiBilletApi', required: false }])
  // checkExists répond oui : n8n n'appelle pas create.
  for (const method of ['checkExists', 'delete']) {
    assert.deepEqual(await hook(method, { manual: true }), { result: true, calls: [] })
  }
})

test('trigger activé : un webhook par type demandé, vers son URL', async () => {
  const bodies = async (events) => (await hook('create', { events })).calls.map(({ method, url, body }) => [method, url, body])
  const post = (object) => ['POST', '/api/v2/webhooks/', { object, target: HOOK }]
  assert.deepEqual(await bodies('all'), [post('reservation'), post('membership')])
  assert.deepEqual(await bodies('membership'), [post('membership')])
})

test('trigger déjà en place : chaque type demandé doit avoir son webhook actif', async () => {
  const exists = async (events, webhooks) => (await hook('checkExists', { events, webhooks })).result
  const resa = WEBHOOK('1', 'reservation')
  assert.equal(await exists('all', [resa, WEBHOOK('2', 'membership')]), true)
  assert.equal(await exists('reservation', [resa]), true)
  assert.equal(await exists('all', [resa]), false)
  assert.equal(await exists('all', [resa, WEBHOOK('2', 'membership', { active: false })]), false)
  assert.equal(await exists('reservation', [WEBHOOK('1', 'reservation', { target: 'https://autre.test/' })]), false)
})

test('trigger arrêté : supprime ses webhooks, pas ceux des autres', async () => {
  const webhooks = [
    WEBHOOK('1', 'reservation'),
    WEBHOOK('2', 'membership', { target: 'https://autre.test/' }),
    WEBHOOK('3', 'membership', { active: false }),
  ]
  const { calls } = await hook('delete', { webhooks })
  assert.deepEqual(calls.slice(1).map(({ method, url }) => [method, url]), [
    ['DELETE', '/api/v2/webhooks/1/'],
    ['DELETE', '/api/v2/webhooks/3/'],
  ])
})

test('trigger : une erreur de TiBillet reste lisible à l\'activation', async () => {
  const failure = (status, data) => hook('create', { respond: () => { throw httpError(status, data) } })
  assert.match((await failure(403, { detail: 'Droit manquant' })).error.message, /^Droit manquant \(key refused/)
  assert.match((await failure(404, '<html>')).error.message, /cannot create webhooks through the API yet/)
})
