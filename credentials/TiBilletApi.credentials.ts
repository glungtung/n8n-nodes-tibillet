import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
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
        "Clé API TiBillet (format prefix.secret). Cocher dans l'admin les droits des ressources utilisées (Événements, Produits, Réservations, Adhésions, Bénévolat, Webhooks pour le déclencheur) et, pour créditer, l'actif autorisé.",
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

  // Répond 200 si la clé est valide, même sans aucun droit (403 sinon). Ne pas se fier à
  // ip_valid dans la réponse : il est faux pour une clé sans restriction d'adresse IP.
  // https:// forcé : ce test envoie la clé, qui ne doit pas partir en clair.
  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl.replace(/^\\s*http:/i, "https:")}}',
      url: '/api/user/keytest/',
    },
  }
}
