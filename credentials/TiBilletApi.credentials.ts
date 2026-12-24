import type {
  IAuthenticateGeneric,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow'

export class TiBilletApi implements ICredentialType {
  name = 'tiBilletApi'

  displayName = 'TiBillet API'

  documentationUrl = 'https://github.com/TiBillet/Lespass/blob/main/api_v2/README.md'

  properties: INodeProperties[] = [
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://lespass.demo-tibillet.ovh',
      placeholder: 'https://lespass.demo-tibillet.ovh',
      description: "URL de l'instance TiBillet, en https://, sans slash final",
      required: true,
    },
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description:
        "Clé API TiBillet (format prefix.secret). Cocher dans l'admin les droits des ressources utilisées (Événements, Produits, Réservations, Adhésions, Bénévolat) et, pour créditer, l'actif autorisé.",
      required: true,
    },
  ]

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        Authorization: '=Api-Key {{$credentials.apiKey}}',
      },
    },
  }
}
