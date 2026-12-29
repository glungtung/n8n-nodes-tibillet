import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  Icon,
  INodeProperties,
} from 'n8n-workflow'

export class TiBilletScanApi implements ICredentialType {
  name = 'tiBilletScanApi'

  displayName = 'TiBillet Scan API'

  icon: Icon = { light: 'file:../nodes/TiBillet/tibillet.svg', dark: 'file:../nodes/TiBillet/tibillet.svg' }

  documentationUrl = 'https://github.com/glungtung/n8n-nodes-tibillet/blob/main/docs/en/access-control.md'

  properties: INodeProperties[] = [
    {
      displayName:
        'Key of a scan device. In the TiBillet admin, create a device (Scan app): its pairing QR code contains an address like https://VENUE/scan/TOKEN/pair. Open it in a browser within 5 minutes (it works only once): the response contains api_key. Archiving the device in the admin revokes the key.',
      name: 'notice',
      type: 'notice',
      default: '',
    },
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
      displayName: 'Scan API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description: 'The api_key received when the device was paired',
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

  // Renvoie le nom de l'appareil si la clé est valide (403 sinon).
  // https:// forcé : ce test envoie la clé, qui ne doit pas partir en clair.
  test: ICredentialTestRequest = {
    request: {
      baseURL: '={{$credentials.baseUrl.replace(/^\\s*http:/i, "https:")}}',
      url: '/scan/check_api_scan/',
    },
  }
}
