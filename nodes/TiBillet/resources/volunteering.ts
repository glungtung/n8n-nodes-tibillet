import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, dayOnly, deleted, fail, field, isoText, operations, results } from '../transport'

/**
 * API bénévolat v2 (droit « Bénévolat » de la clé API) :
 * tâches (DefinedTerm), plannings (EventSeries), besoins ou créneaux (Event) et
 * inscriptions (RsvpAction). Heures sans décalage = heure locale du lieu.
 */

const TASK = 'volunteerTask'
const PLANNING = 'volunteerPlanning'
const NEED = 'volunteerNeed'
const SIGNUP = 'volunteerSignup'

const RESOURCES: Record<string, { path: string; one: string; many: string; of: string }> = {
  [TASK]: { path: '/api/v2/volunteer-tasks/', one: 'une tâche', many: 'les tâches', of: 'de la tâche' },
  [PLANNING]: { path: '/api/v2/volunteer-plannings/', one: 'un planning', many: 'les plannings', of: 'du planning' },
  [NEED]: { path: '/api/v2/volunteer-needs/', one: 'un créneau', many: 'les créneaux', of: 'du créneau' },
  [SIGNUP]: { path: '/api/v2/volunteer-signups/', one: 'une inscription', many: 'les inscriptions', of: "de l'inscription" },
}

function property(name: string, value: unknown): IDataObject {
  return { '@type': 'PropertyValue', name, value } as IDataObject
}

/** Opérations d'une ressource bénévolat (les inscriptions ne se modifient pas). */
function crud(resource: string, withUpdate: boolean): INodeProperties {
  const { one, many } = RESOURCES[resource]
  const options = [
    { name: 'Lister', value: 'list', action: `Lister ${many}` },
    { name: 'Lire', value: 'get', action: `Lire ${one}` },
    { name: 'Créer', value: 'create', action: `Créer ${one}` },
  ]
  if (withUpdate) options.push({ name: 'Modifier', value: 'update', action: `Modifier ${one}` })
  options.push({ name: 'Supprimer', value: 'delete', action: `Supprimer ${one}` })
  return operations(resource, options, 'list')
}

function uuidField(resource: string, ops: string[], description?: string): INodeProperties {
  return field(resource, ops, {
    displayName: 'UUID',
    name: 'uuid',
    type: 'string',
    default: '',
    required: true,
    description,
  })
}

const planningOptions: INodeProperties[] = [
  { displayName: 'Description', name: 'description', type: 'string', default: '' },
  {
    displayName: 'Publié',
    name: 'published',
    type: 'boolean',
    default: true,
    description: 'Whether volunteers can see the planning and sign up',
  },
  {
    displayName: 'Délai de désinscription (heures)',
    name: 'delaiDesinscriptionHeures',
    type: 'number',
    typeOptions: { minValue: 0 },
    default: 24,
    description: 'Un bénévole ne peut plus se désinscrire moins de N heures avant le créneau',
  },
]

/** Dates d'un créneau : journée entière (date seule) ou début et fin avec heures. */
function needDates(ctx: IExecuteFunctions, source: IDataObject, i: number): IDataObject {
  if (source.fullDay) return { startDate: dayOnly(ctx, source.startDate) }
  const endDate = isoText(source.endDate)
  if (!endDate) throw fail(ctx, 'Fin obligatoire pour un créneau horaire (ou cocher « Journée entière »).', i)
  return { startDate: isoText(source.startDate), endDate }
}

export const volunteeringProperties: INodeProperties[] = [
  {
    displayName:
      "API bénévolat : la clé API doit avoir le droit « Bénévolat ». Heures sans fuseau = heure locale du lieu. Créer une inscription envoie un email de confirmation au bénévole.",
    name: 'volunteeringNotice',
    type: 'notice',
    default: '',
    displayOptions: { show: { resource: [TASK, PLANNING, NEED, SIGNUP] } },
  },

  // ----- Tâches -----
  crud(TASK, true),
  uuidField(TASK, ['get', 'update', 'delete'], "Supprimer échoue (409) si la tâche sert encore à un créneau."),
  field(TASK, ['create'], {
    displayName: 'Nom',
    name: 'name',
    type: 'string',
    default: '',
    required: true,
    description: 'Une seule ligne (il sert de sujet aux emails)',
  }),
  field(TASK, ['create'], { displayName: 'Description', name: 'description', type: 'string', default: '' }),
  field(TASK, ['update'], {
    displayName: 'Champs à modifier',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      { displayName: 'Nom', name: 'name', type: 'string', default: '' },
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
    ],
  }),

  // ----- Plannings -----
  crud(PLANNING, true),
  uuidField(PLANNING, ['get', 'update', 'delete'], 'UUID ou slug du planning. Supprimer retire aussi ses créneaux et inscriptions.'),
  field(PLANNING, ['create'], { displayName: 'Nom', name: 'name', type: 'string', default: '', required: true }),
  field(PLANNING, ['create'], {
    displayName: 'Slug',
    name: 'slug',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'bar-du-festival',
    description: "Fin de l'adresse publique du planning (minuscules, chiffres, tirets)",
  }),
  field(PLANNING, ['create'], {
    displayName: 'Champs additionnels',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: planningOptions,
  }),
  field(PLANNING, ['update'], {
    displayName: 'Champs à modifier',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      { displayName: 'Nom', name: 'name', type: 'string', default: '' },
      { displayName: 'Slug', name: 'slug', type: 'string', default: '' },
      ...planningOptions,
    ],
  }),

  // ----- Besoins (créneaux) -----
  crud(NEED, true),
  uuidField(NEED, ['get', 'update', 'delete']),
  field(NEED, ['list'], {
    displayName: 'Filtres',
    name: 'filters',
    type: 'collection',
    placeholder: 'Ajouter un filtre',
    default: {},
    options: [
      { displayName: 'Planning (UUID)', name: 'planning', type: 'string', default: '' },
      { displayName: 'Tâche (UUID)', name: 'task', type: 'string', default: '' },
      { displayName: 'À partir du', name: 'dateFrom', type: 'dateTime', default: '' },
      { displayName: "Jusqu'au", name: 'dateTo', type: 'dateTime', default: '' },
    ],
  }),
  field(NEED, ['create'], { displayName: 'Planning (UUID)', name: 'planningUuid', type: 'string', default: '', required: true }),
  field(NEED, ['create'], { displayName: 'Tâche (UUID)', name: 'taskUuid', type: 'string', default: '', required: true }),
  field(NEED, ['create'], {
    displayName: 'Journée entière',
    name: 'fullDay',
    type: 'boolean',
    default: false,
    description: 'Whether the slot covers the whole day (seule la date du début compte)',
  }),
  field(NEED, ['create'], { displayName: 'Début', name: 'startDate', type: 'dateTime', default: '', required: true }),
  field(NEED, ['create'], {
    displayName: 'Fin',
    name: 'endDate',
    type: 'dateTime',
    default: '',
    description: 'Le jour même ou le lendemain (moins de 24 h). Inutile pour une journée entière.',
  }),
  field(NEED, ['create'], {
    displayName: 'Nombre de bénévoles souhaités',
    name: 'nombreSouhaite',
    type: 'number',
    typeOptions: { minValue: 1 },
    default: 1,
  }),
  field(NEED, ['update'], {
    displayName: 'Champs à modifier',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      { displayName: 'Tâche (UUID)', name: 'taskUuid', type: 'string', default: '' },
      {
        displayName: 'Journée entière',
        name: 'fullDay',
        type: 'boolean',
        default: false,
        description: 'Whether the slot covers the whole day (avec Début)',
      },
      { displayName: 'Début', name: 'startDate', type: 'dateTime', default: '', description: 'Avec Fin, sauf journée entière' },
      { displayName: 'Fin', name: 'endDate', type: 'dateTime', default: '' },
      {
        displayName: 'Nombre de bénévoles souhaités',
        name: 'nombreSouhaite',
        type: 'number',
        typeOptions: { minValue: 1 },
        default: 1,
      },
    ],
  }),

  // ----- Inscriptions -----
  crud(SIGNUP, false),
  uuidField(SIGNUP, ['get', 'delete']),
  field(SIGNUP, ['list'], {
    displayName: 'Filtres',
    name: 'filters',
    type: 'collection',
    placeholder: 'Ajouter un filtre',
    default: {},
    options: [
      { displayName: 'Créneau (UUID)', name: 'need', type: 'string', default: '' },
      { displayName: 'Planning (UUID)', name: 'planning', type: 'string', default: '' },
    ],
  }),
  field(SIGNUP, ['create'], {
    displayName: 'Créneau (UUID)',
    name: 'needUuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID du créneau à rejoindre. Le planning doit être publié et le créneau à venir. Déjà inscrit : renvoie l\'inscription existante.',
  }),
  field(SIGNUP, ['create'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'nom@exemple.fr',
  }),
  field(SIGNUP, ['create'], { displayName: 'Prénom', name: 'givenName', type: 'string', default: '', description: 'Obligatoire si le compte TiBillet de la personne n\'a pas encore de prénom et de nom (nouvelle personne)' }),
  field(SIGNUP, ['create'], { displayName: 'Nom', name: 'familyName', type: 'string', default: '', description: 'Obligatoire si le compte TiBillet de la personne n\'a pas encore de prénom et de nom (nouvelle personne)' }),
]

function planningBody(fields: IDataObject): IDataObject {
  const body: IDataObject = {}
  if (fields.name) body.name = fields.name
  if (fields.description !== undefined) body.description = fields.description
  const properties: IDataObject[] = []
  for (const key of ['slug', 'published', 'delaiDesinscriptionHeures']) {
    if (fields[key] !== undefined && fields[key] !== '') properties.push(property(key, fields[key]))
  }
  if (properties.length > 0) body.additionalProperty = properties
  return body
}

function createBody(ctx: IExecuteFunctions, resource: string, i: number): IDataObject {
  if (resource === TASK) {
    const body: IDataObject = { name: ctx.getNodeParameter('name', i) }
    const description = ctx.getNodeParameter('description', i, '') as string
    if (description) body.description = description
    return body
  }
  if (resource === PLANNING) {
    return planningBody({
      ...(ctx.getNodeParameter('additionalFields', i, {}) as IDataObject),
      name: ctx.getNodeParameter('name', i),
      slug: ctx.getNodeParameter('slug', i),
    })
  }
  if (resource === NEED) {
    const dates = needDates(
      ctx,
      {
        fullDay: ctx.getNodeParameter('fullDay', i, false),
        startDate: ctx.getNodeParameter('startDate', i),
        endDate: ctx.getNodeParameter('endDate', i, ''),
      },
      i,
    )
    return {
      superEvent: { identifier: ctx.getNodeParameter('planningUuid', i) },
      about: { identifier: ctx.getNodeParameter('taskUuid', i) },
      ...dates,
      additionalProperty: [property('nombreSouhaite', ctx.getNodeParameter('nombreSouhaite', i, 1))],
    }
  }
  // Inscription
  const agent: IDataObject = { email: ctx.getNodeParameter('email', i) }
  const givenName = ctx.getNodeParameter('givenName', i, '') as string
  const familyName = ctx.getNodeParameter('familyName', i, '') as string
  if (givenName) agent.givenName = givenName
  if (familyName) agent.familyName = familyName
  return { object: { identifier: ctx.getNodeParameter('needUuid', i) }, agent }
}

function updateBody(ctx: IExecuteFunctions, resource: string, i: number): IDataObject {
  const fields = ctx.getNodeParameter('updateFields', i, {}) as IDataObject
  if (resource === PLANNING) return planningBody(fields)
  const body: IDataObject = {}
  if (resource === TASK) {
    if (fields.name) body.name = fields.name
    if (fields.description !== undefined) body.description = fields.description
    return body
  }
  // Créneau (le planning d'un créneau ne change pas)
  if (fields.taskUuid) body.about = { identifier: fields.taskUuid }
  if (fields.startDate) Object.assign(body, needDates(ctx, fields, i))
  // Sans début, TiBillet ignorerait la fin ou la journée entière sans le dire.
  else if (fields.endDate || fields.fullDay) throw fail(ctx, "Début obligatoire pour changer l'horaire d'un créneau.", i)
  if (fields.nombreSouhaite !== undefined) body.additionalProperty = [property('nombreSouhaite', fields.nombreSouhaite)]
  return body
}

function listQuery(ctx: IExecuteFunctions, resource: string, i: number): IDataObject {
  if (resource !== NEED && resource !== SIGNUP) return {}
  const filters = ctx.getNodeParameter('filters', i, {}) as IDataObject
  const qs: IDataObject = {}
  for (const key of ['planning', 'task', 'need']) {
    if (filters[key]) qs[key] = String(filters[key]).trim()
  }
  if (filters.dateFrom) qs.dateFrom = dayOnly(ctx, filters.dateFrom)
  if (filters.dateTo) qs.dateTo = dayOnly(ctx, filters.dateTo)
  return qs
}

export async function volunteering(ctx: IExecuteFunctions, resource: string, operation: string, i: number) {
  const config = RESOURCES[resource]
  if (!config) throw fail(ctx, `Ressource inconnue : ${resource}`, i)

  if (operation === 'list') {
    return results(await apiRequest(ctx, API, 'GET', config.path, { qs: listQuery(ctx, resource, i) }))
  }
  if (operation === 'create') {
    return apiRequest(ctx, API, 'POST', config.path, { body: createBody(ctx, resource, i) })
  }

  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), `UUID ${config.of}`, i)
  const path = `${config.path}${uuid}/`
  if (operation === 'get') return apiRequest(ctx, API, 'GET', path)
  if (operation === 'delete') return deleted(await apiRequest(ctx, API, 'DELETE', path), uuid)
  if (operation === 'update' && resource !== SIGNUP) {
    const body = updateBody(ctx, resource, i)
    if (Object.keys(body).length === 0) throw fail(ctx, 'Aucun champ à modifier.', i)
    return apiRequest(ctx, API, 'PATCH', path, { body })
  }
  throw fail(ctx, `Opération inconnue : ${operation}`, i)
}
