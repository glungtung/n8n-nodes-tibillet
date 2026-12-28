import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow'

export class TiBilletScanApi implements ICredentialType {
  name = 'tiBilletScanApi'

  displayName = 'TiBillet Scan API'

  documentationUrl = 'https://github.com/TiBillet/Lespass/blob/main/BaseBillet/views_scan.py'

  properties: INodeProperties[] = [
    {
      displayName:
        "Clé d'un appareil de scan. Dans l'admin TiBillet, créer un appareil (Scan app) : son QR code d'appairage contient une adresse https://<lieu>/scan/<jeton>/pair. L'ouvrir dans un navigateur dans les 5 minutes (une seule fois) : la réponse contient api_key. Archiver l'appareil dans l'admin coupe la clé.",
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
      description: "URL de l'instance TiBillet, en https://, sans slash final",
      required: true,
    },
    {
      displayName: 'Scan API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      description: "Clé api_key reçue à l'appairage de l'appareil",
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
