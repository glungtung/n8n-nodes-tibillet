import type {
  IDataObject,
  IExecuteFunctions,
  IHookFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  INodeProperties,
  INodePropertyOptions,
} from 'n8n-workflow'
import { NodeOperationError } from 'n8n-workflow'

/** Clé API du lieu (droits par ressource) ou clé d'un appareil de scan. */
export type CredentialName = 'tiBilletApi' | 'tiBilletScanApi'

export const API: CredentialName = 'tiBilletApi'
export const SCAN: CredentialName = 'tiBilletScanApi'

/** Ce que renvoie le traitement d'une opération : un objet, ou une liste (un item n8n par entrée). */
export type Result = IDataObject | IDataObject[]

/**
 * Appel authentifié à TiBillet. La credential injecte l'en-tête
 * « Authorization: Api-Key <clé> » (même format pour la clé API et la clé de scan).
 */
export async function apiRequest(
  ctx: IExecuteFunctions | IHookFunctions,
  credential: CredentialName,
  method: IHttpRequestMethods,
  path: string,
  options: { body?: IDataObject; qs?: IDataObject; headers?: IDataObject; fullResponse?: boolean } = {},
): Promise<any> {
  const creds = await ctx.getCredentials(credential)
  const baseURL = String(creds.baseUrl || '').trim().replace(/\/+$/, '')
  // HTTPS obligatoire : chaque requête porte la clé.
  if (!/^https:\/\/[^/\s]+/i.test(baseURL)) {
    throw new NodeOperationError(
      ctx.getNode(),
      "URL de l'instance invalide dans la credential TiBillet : elle doit commencer par https://",
    )
  }
  const request: IHttpRequestOptions = { method, baseURL, url: path, json: true }
  if (options.body !== undefined) request.body = options.body
  if (options.qs !== undefined) request.qs = options.qs
  if (options.headers !== undefined) request.headers = options.headers
  // Réponse complète ({ body, statusCode, headers }) : pour lire le code HTTP (ex : 208).
  if (options.fullResponse) request.returnFullResponse = true
  return ctx.helpers.httpRequestWithAuthentication.call(ctx, credential, request)
}

/** Erreur levée par le node lui-même (message déjà rédigé pour l'utilisateur). */
export function fail(
  ctx: IExecuteFunctions,
  message: string,
  itemIndex: number,
  statusCode?: number,
): NodeOperationError {
  const error = new NodeOperationError(ctx.getNode(), message, { itemIndex })
  ;(error as any).tibilletMessage = message
  if (statusCode) (error as any).httpCode = statusCode
  return error
}

/**
 * Identifiant à placer dans une URL : un UUID ou un slug, rien d'autre.
 * Sans ce contrôle, une valeur venue d'un webhook (« ../pages/… ») pourrait envoyer
 * un DELETE ou un PATCH vers une autre ressource, avec les droits de la clé.
 */
export function cleanId(ctx: IExecuteFunctions, value: unknown, label: string, itemIndex: number): string {
  const id = String(value ?? '').trim()
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) {
    throw fail(ctx, `${label} invalide : « ${id} ». Attendu : un UUID ou un slug.`, itemIndex)
  }
  return id
}

/** Les listes de l'API arrivent sous la forme { results: [...] } : un item n8n par entrée. */
export function results(data: any): IDataObject[] {
  if (Array.isArray(data?.results)) return data.results
  if (Array.isArray(data)) return data
  return data ? [data] : []
}

/** Réponse vide (204 d'un DELETE) : on renvoie un objet exploitable en aval. */
export function deleted(data: any, uuid: string): IDataObject {
  if (data === undefined || data === null || data === '') return { success: true, uuid }
  return data
}

/** Une date reçue d'un champ n8n ou d'une expression (texte ISO, Date, Luxon). */
export function isoText(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  if (value && typeof value === 'object' && typeof (value as any).toISO === 'function') {
    return String((value as any).toISO())
  }
  return String(value ?? '').trim()
}

/**
 * Le jour seul (AAAA-MM-JJ) d'une date. Une date en UTC (« …Z ») est lue dans le fuseau du
 * workflow : minuit à La Réunion s'écrit 20:00Z la veille.
 */
export function dayOnly(ctx: IExecuteFunctions, value: unknown): string {
  const text = isoText(value)
  const date = new Date(text)
  if (!/T.*Z$/.test(text) || Number.isNaN(date.getTime())) return text.slice(0, 10)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ctx.getTimezone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Message lisible tiré du corps d'une réponse d'erreur TiBillet. */
function apiMessage(data: any): string {
  if (data === undefined || data === null || data === '') return ''
  if (typeof data === 'string') {
    const text = data.trim()
    // Page HTML (erreur Django) : inexploitable comme message.
    if (text.startsWith('<')) return ''
    try {
      return apiMessage(JSON.parse(text))
    } catch {
      return text.slice(0, 500)
    }
  }
  if (Array.isArray(data)) return data.map(apiMessage).filter(Boolean).join(' | ')
  if (typeof data !== 'object') return String(data)
  if (typeof data.detail === 'string') return data.detail
  // API de scan : {"success": false, "error": "...", "code": "..."}
  if (typeof data.error === 'string') return data.code ? `${data.error} (${data.code})` : data.error
  // Erreurs de validation DRF : {"champ": ["message"], "non_field_errors": [...]}
  const parts: string[] = []
  for (const [key, value] of Object.entries(data)) {
    if (key === 'success' || key === 'code') continue
    const text = Array.isArray(value)
      ? value.map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry))).join(', ')
      : typeof value === 'string'
        ? value
        : JSON.stringify(value)
    parts.push(key === 'non_field_errors' ? text : `${key} : ${text}`)
  }
  return parts.join(' | ')
}

/** Message et code HTTP d'une erreur (réponse TiBillet, ou erreur du node). */
export function describeError(error: any): { message: string; statusCode?: number } {
  const statusCode =
    Number(
      error?.httpCode ??
        error?.cause?.response?.status ??
        error?.response?.statusCode ??
        error?.response?.status ??
        error?.statusCode,
    ) || undefined
  if (typeof error?.tibilletMessage === 'string') return { message: error.tibilletMessage, statusCode }
  const data =
    error?.context?.data ?? error?.cause?.response?.data ?? error?.response?.data ?? error?.response?.body
  let message = apiMessage(data)
  // Pas de détail exploitable (ex : 500 avec une page HTML) : on se fie au code HTTP.
  if (!message) message = statusCode ? `TiBillet a renvoyé une erreur ${statusCode}.` : String(error?.message ?? error)
  // TiBillet répond le même 403 pour une clé inconnue et pour un droit manquant.
  if (statusCode === 403) message += " (clé refusée : vérifier la clé et ses droits dans l'admin TiBillet)"
  return { message, statusCode }
}

// ----- Aides à la description des paramètres -----

/** Le sélecteur d'opération d'une ressource. */
export function operations(
  resource: string,
  options: INodePropertyOptions[],
  defaultValue: string,
): INodeProperties {
  return {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: { show: { resource: [resource] } },
    options,
    default: defaultValue,
  }
}

/** Un paramètre affiché pour certaines opérations d'une ressource. */
export function field(
  resource: string,
  operationList: string[],
  property: Omit<INodeProperties, 'displayOptions'>,
): INodeProperties {
  return { ...property, displayOptions: { show: { resource: [resource], operation: operationList } } }
}
