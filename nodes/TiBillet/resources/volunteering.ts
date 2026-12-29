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

const RESOURCES: Record<string, { path: string; noun: string }> = {
  [TASK]: { path: '/api/v2/volunteer-tasks/', noun: 'volunteer task' },
  [PLANNING]: { path: '/api/v2/volunteer-plannings/', noun: 'volunteer schedule' },
  [NEED]: { path: '/api/v2/volunteer-needs/', noun: 'volunteer slot' },
  [SIGNUP]: { path: '/api/v2/volunteer-signups/', noun: 'volunteer registration' },
}

function property(name: string, value: unknown): IDataObject {
  return { '@type': 'PropertyValue', name, value } as IDataObject
}

/** Opérations d'une ressource bénévolat (les inscriptions ne se modifient pas). */
function crud(resource: string, withUpdate: boolean): INodeProperties {
  const { noun } = RESOURCES[resource]
  const options = [
    { name: 'Create', value: 'create', action: `Create a ${noun}` },
    { name: 'Delete', value: 'delete', action: `Delete a ${noun}` },
    { name: 'Get', value: 'get', action: `Get a ${noun}` },
    { name: 'Get Many', value: 'list', action: `Get many ${noun}s` },
  ]
  if (withUpdate) options.push({ name: 'Update', value: 'update', action: `Update a ${noun}` })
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
    displayName: 'Published',
    name: 'published',
    type: 'boolean',
    default: true,
    description: 'Whether volunteers can see the schedule and sign up',
  },
  {
    displayName: 'Cancellation Deadline (Hours)',
    name: 'delaiDesinscriptionHeures',
    type: 'number',
    typeOptions: { minValue: 0 },
    default: 24,
    description: 'A volunteer can no longer cancel less than N hours before the slot',
  },
]

/** Dates d'un créneau : journée entière (date seule) ou début et fin avec heures. */
function needDates(ctx: IExecuteFunctions, source: IDataObject, i: number): IDataObject {
  if (source.fullDay) return { startDate: dayOnly(ctx, source.startDate) }
  const endDate = isoText(source.endDate)
  if (!endDate) throw fail(ctx, 'End is required for a slot with times (or turn on "Full Day").', i)
  return { startDate: isoText(source.startDate), endDate }
}

export const volunteeringProperties: INodeProperties[] = [
  {
    displayName:
      'The API key must have the "Volunteering" right. Times without a time zone are read in the local time of the venue. Creating a registration sends a confirmation email to the volunteer.',
    name: 'volunteeringNotice',
    type: 'notice',
    default: '',
    displayOptions: { show: { resource: [TASK, PLANNING, NEED, SIGNUP] } },
  },

  // ----- Tâches -----
  crud(TASK, true),
  uuidField(TASK, ['get', 'update', 'delete'], '"Delete" fails (409) if a slot still uses the task'),
  field(TASK, ['create'], {
    displayName: 'Name',
    name: 'name',
    type: 'string',
    default: '',
    required: true,
    description: 'A single line (it is used as the subject of the emails)',
  }),
  field(TASK, ['create'], { displayName: 'Description', name: 'description', type: 'string', default: '' }),
  field(TASK, ['update'], {
    displayName: 'Update Fields',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      { displayName: 'Name', name: 'name', type: 'string', default: '' },
      { displayName: 'Description', name: 'description', type: 'string', default: '' },
    ],
  }),

  // ----- Plannings -----
  crud(PLANNING, true),
  uuidField(PLANNING, ['get', 'update', 'delete'], 'UUID or slug of the schedule. "Delete" also removes its slots and registrations.'),
  field(PLANNING, ['create'], { displayName: 'Name', name: 'name', type: 'string', default: '', required: true }),
  field(PLANNING, ['create'], {
    displayName: 'Slug',
    name: 'slug',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'festival-bar',
    description: 'End of the public address of the schedule (lowercase letters, digits, hyphens)',
  }),
  field(PLANNING, ['create'], {
    displayName: 'Additional Fields',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: planningOptions,
  }),
  field(PLANNING, ['update'], {
    displayName: 'Update Fields',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      { displayName: 'Name', name: 'name', type: 'string', default: '' },
      { displayName: 'Slug', name: 'slug', type: 'string', default: '' },
      ...planningOptions,
    ],
  }),

  // ----- Besoins (créneaux) -----
  crud(NEED, true),
  uuidField(NEED, ['get', 'update', 'delete']),
  field(NEED, ['list'], {
    displayName: 'Filters',
    name: 'filters',
    type: 'collection',
    placeholder: 'Add Filter',
    default: {},
    options: [
      { displayName: 'Schedule (UUID)', name: 'planning', type: 'string', default: '' },
      { displayName: 'Task (UUID)', name: 'task', type: 'string', default: '' },
      { displayName: 'From', name: 'dateFrom', type: 'dateTime', default: '' },
      { displayName: 'To', name: 'dateTo', type: 'dateTime', default: '' },
    ],
  }),
  field(NEED, ['create'], { displayName: 'Schedule (UUID)', name: 'planningUuid', type: 'string', default: '', required: true }),
  field(NEED, ['create'], { displayName: 'Task (UUID)', name: 'taskUuid', type: 'string', default: '', required: true }),
  field(NEED, ['create'], {
    displayName: 'Full Day',
    name: 'fullDay',
    type: 'boolean',
    default: false,
    description: 'Whether the slot covers the whole day (only the date of "Start" counts)',
  }),
  field(NEED, ['create'], { displayName: 'Start', name: 'startDate', type: 'dateTime', default: '', required: true }),
  field(NEED, ['create'], {
    displayName: 'End',
    name: 'endDate',
    type: 'dateTime',
    default: '',
    description: 'The same day or the next one (less than 24 hours). Not needed for a full day.',
  }),
  field(NEED, ['create'], {
    displayName: 'Volunteers Needed',
    name: 'nombreSouhaite',
    type: 'number',
    typeOptions: { minValue: 1 },
    default: 1,
  }),
  field(NEED, ['update'], {
    displayName: 'Update Fields',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      { displayName: 'End', name: 'endDate', type: 'dateTime', default: '' },
      {
        displayName: 'Full Day',
        name: 'fullDay',
        type: 'boolean',
        default: false,
        description: 'Whether the slot covers the whole day (needs "Start")',
      },
      { displayName: 'Start', name: 'startDate', type: 'dateTime', default: '', description: 'Needs "End", except for a full day' },
      { displayName: 'Task (UUID)', name: 'taskUuid', type: 'string', default: '' },
      {
        displayName: 'Volunteers Needed',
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
    displayName: 'Filters',
    name: 'filters',
    type: 'collection',
    placeholder: 'Add Filter',
    default: {},
    options: [
      { displayName: 'Slot (UUID)', name: 'need', type: 'string', default: '' },
      { displayName: 'Schedule (UUID)', name: 'planning', type: 'string', default: '' },
    ],
  }),
  field(SIGNUP, ['create'], {
    displayName: 'Slot (UUID)',
    name: 'needUuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the slot to join. The schedule must be published and the slot upcoming. If the person is already registered, returns the existing registration.',
  }),
  field(SIGNUP, ['create'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'name@email.com',
  }),
  field(SIGNUP, ['create'], { displayName: 'First Name', name: 'givenName', type: 'string', default: '', description: 'Required if the TiBillet account of the person has no first and last name yet (new person)' }),
  field(SIGNUP, ['create'], { displayName: 'Last Name', name: 'familyName', type: 'string', default: '', description: 'Required if the TiBillet account of the person has no first and last name yet (new person)' }),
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
  else if (fields.endDate || fields.fullDay) throw fail(ctx, 'Start is required to change the times of a slot.', i)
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
  if (!config) throw fail(ctx, `Unknown resource: ${resource}`, i)

  if (operation === 'list') {
    return results(await apiRequest(ctx, API, 'GET', config.path, { qs: listQuery(ctx, resource, i) }))
  }
  if (operation === 'create') {
    return apiRequest(ctx, API, 'POST', config.path, { body: createBody(ctx, resource, i) })
  }

  const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), `${config.noun} UUID`, i)
  const path = `${config.path}${uuid}/`
  if (operation === 'get') return apiRequest(ctx, API, 'GET', path)
  if (operation === 'delete') return deleted(await apiRequest(ctx, API, 'DELETE', path), uuid)
  if (operation === 'update' && resource !== SIGNUP) {
    const body = updateBody(ctx, resource, i)
    if (Object.keys(body).length === 0) throw fail(ctx, 'No field to update.', i)
    return apiRequest(ctx, API, 'PATCH', path, { body })
  }
  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
