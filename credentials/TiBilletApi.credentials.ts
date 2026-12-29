import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  Icon,
  INodeProperties,
} from 'n8n-workflow'

export class TiBilletApi implements ICredentialType {
  name = 'tiBilletApi'

  displayName = 'TiBillet API'

  icon: Icon = { light: 'file:../nodes/TiBillet/tibillet.svg', dark: 'file:../nodes/TiBillet/tibillet.svg' }

  documentationUrl = 'https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/getting-started.md'

  properties: INodeProperties[] = [
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://lespass.demo-tibillet.ovh',
      placeholder: 'https://lespass.demo-tibillet.ovh',
      description: 'URL of the TiBillet instance, starting with https://, without a trailing slash',
      required: true,
    },
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description:
        'TiBillet API key (prefix.secret format). In the TiBillet admin, tick the rights for the resources you use (Events, Products, Bookings, Memberships, Volunteering, Webhooks for the trigger) and, to refill wallets, the allowed asset.',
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
