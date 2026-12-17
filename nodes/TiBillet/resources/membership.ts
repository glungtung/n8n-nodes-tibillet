import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow'
import { API, apiRequest, cleanId, fail, field, isoText, operations } from '../transport'
import { customFormDescription, jsonObject } from './reservation'

const R = 'membership'

export const membershipProperties: INodeProperties[] = [
  operations(
    R,
    [
      { name: 'Créer (offerte)', value: 'create', action: 'Créer une adhésion' },
      { name: 'Lire', value: 'get', action: 'Lire une adhésion' },
    ],
    'get',
  ),
  {
    displayName:
      "L'adhésion créée par l'API est enregistrée comme offerte (réglée hors TiBillet), même sur un tarif payant. Les réponses au formulaire complémentaire ne sont pas renvoyées par Lire : elles arrivent dans le webhook d'adhésion (champ custom_form, via TiBillet Trigger).",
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
    placeholder: 'nom@exemple.fr',
  }),
  field(R, ['create'], {
    displayName: "Tarif d'adhésion (UUID)",
    name: 'priceUuid',
    type: 'string',
    default: '',
    required: true,
    description: "UUID du tarif (offers[].identifier du produit d'adhésion)",
  }),
  field(R, ['create'], {
    displayName: 'Champs additionnels',
    name: 'additionalFields',
    type: 'collection',
    placeholder: 'Ajouter un champ',
    default: {},
    options: [
      {
        displayName: 'Prénom',
        name: 'givenName',
        type: 'string',
        default: '',
        description: 'Vide : TiBillet enregistre « API » à la place',
      },
      {
        displayName: 'Nom',
        name: 'familyName',
        type: 'string',
        default: '',
        description: 'Vide : TiBillet enregistre « Member » à la place',
      },
      {
        displayName: 'Montant libre',
        name: 'customAmount',
        type: 'number',
        typeOptions: { minValue: 0, numberPrecision: 2 },
        default: 0,
        description: 'Montant choisi, pour un tarif à prix libre',
      },
      {
        displayName: 'Formulaire complémentaire (JSON)',
        name: 'customForm',
        type: 'json',
        default: '{}',
        description: customFormDescription,
      },
      {
        displayName: "Valable jusqu'au",
        name: 'validUntil',
        type: 'dateTime',
        default: '',
        description: "Remplace la date de fin calculée d'après le tarif",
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
    const customForm = jsonObject(ctx, add.customForm, 'Formulaire complémentaire', i)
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
    const uuid = cleanId(ctx, ctx.getNodeParameter('uuid', i), "UUID de l'adhésion", i)
    return apiRequest(ctx, API, 'GET', `/api/v2/memberships/${uuid}/`)
  }

  throw fail(ctx, `Opération inconnue : ${operation}`, i)
}
