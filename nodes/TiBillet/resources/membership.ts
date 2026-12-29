import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, isoText, operations } from '../transport'
import { customFormDescription, jsonObject } from './reservation'

const R = 'membership'

export const membershipProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Create (Free)', value: 'create', action: 'Create a membership' },
      { name: 'Get', value: 'get', action: 'Get a membership' },
    ],
    'get',
  ),
  {
    displayName:
      'A membership created through the API is recorded as free (settled outside TiBillet), even on a paid rate. "Get" does not return the answers to the custom form: they arrive in the membership webhook (custom_form field, through TiBillet Trigger).',
    name: 'membershipNotice',
    type: 'notice',
    default: '',
    displayOptions: { show: { resource: [R] } },
  },
  field(R, ['get'], { displayName: 'UUID', name: 'uuid', type: 'string', default: '', required: true }),
  field(R, ['create'], {
    displayName: 'Email',
    name: 'email',
    type: 'string',
    default: '',
    required: true,
    placeholder: 'name@email.com',
  }),
  field(R, ['create'], {
    displayName: 'Membership Rate (UUID)',
    name: 'priceUuid',
    type: 'string',
    default: '',
    required: true,
    description: 'UUID of the rate (offers[].identifier of the membership product)',
  }),
  field(R, ['create'], {
    displayName: 'Additional Fields',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    options: [
      {
        displayName: 'Custom Amount',
        name: 'customAmount',
        type: 'number',
        typeOptions: { minValue: 0, numberPrecision: 2 },
        default: 0,
        description: 'Chosen amount, for an open price rate',
      },
      {
        displayName: 'Custom Form (JSON)',
        name: 'customForm',
        type: 'json',
        default: '{}',
        description: customFormDescription,
      },
      {
        displayName: 'First Name',
        name: 'givenName',
        type: 'string',
        default: '',
        description: 'If empty, TiBillet stores "API" instead',
      },
      {
        displayName: 'Last Name',
        name: 'familyName',
        type: 'string',
        default: '',
        description: 'If empty, TiBillet stores "Member" instead',
      },
      {
        displayName: 'Valid Until',
        name: 'validUntil',
        type: 'dateTime',
        default: '',
        description: 'Replaces the end date calculated from the rate',
      },
    ],
  }),
]

export async function membership(ctx: IExecuteFunctions, operation: string, i: number) {
  if (operation === 'create') {
    const add = ctx.getNodeParameter('additionalFields', i, {}) as IDataObject
    const member: IDataObject = { '@type': 'Person', email: ctx.getNodeParameter('email', i) }
    if (add.givenName) member.givenName = add.givenName
    if (add.familyName) member.familyName = add.familyName
    const properties: IDataObject[] = [{ '@type': 'PropertyValue', name: 'paymentMode', value: 'FREE' }]
    if (add.customAmount !== undefined) {
      properties.push({ '@type': 'PropertyValue', name: 'customAmount', value: add.customAmount })
    }
    const customForm = jsonObject(ctx, add.customForm, 'Custom form', i)
    if (Object.keys(customForm).length > 0) {
      properties.push({ '@type': 'PropertyValue', name: 'customForm', value: customForm })
    }
    const body: IDataObject = {
      '@context': 'https://schema.org',
      '@type': 'ProgramMembership',
      member,
      membershipPlan: { '@type': 'Offer', identifier: ctx.getNodeParameter('priceUuid', i) },
      additionalProperty: properties,
    }
    if (add.validUntil) body.validUntil = isoText(add.validUntil)
    return apiRequest(ctx, API, 'POST', '/api/v2/memberships/', { body })
  }

  if (operation === 'get') {
    const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), 'membership UUID', i)
    return apiRequest(ctx, API, 'GET', `/api/v2/memberships/${uuid}/`)
  }

  throw fail(ctx, `Unknown operation: ${operation}`, i)
}
