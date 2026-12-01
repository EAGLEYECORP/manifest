import { getSettings } from './store'
import { type CoachRequest, buildCoachBody } from './prompt'

export interface ServerInfo {
  coach: boolean
  sync: boolean
  needsCode: boolean
}

let info: Promise<ServerInfo | null> | null = null

/** Detect the optional Manifest server (same origin). Cached per session. */
export function serverInfo(): Promise<ServerInfo | null> {
  if (!info) {
    info = fetch('./api/health', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? (r.json() as Promise<ServerInfo>) : null))
      .catch(() => null)
  }
  return info
}

export type CoachAvailability = 'server' | 'key' | 'none'

export async function coachAvailability(): Promise<CoachAvailability> {
  const s = await serverInfo()
  if (s?.coach) return 'server'
  if (getSettings().apiKey) return 'key'
  return 'none'
}

export class CoachError extends Error {}

/**
 * Stream a coach response. Calls `onText` with each chunk; resolves with the full text.
 * Prefers the server (key stays server-side); falls back to the user's own key in the browser.
 */
export async function streamCoach(req: CoachRequest, onText: (chunk: string) => void, signal?: AbortSignal): Promise<string> {
  const mode = await coachAvailability()
  if (mode === 'server') return viaServer(req, onText, signal)
  if (mode === 'key') return viaBrowser(req, onText, signal)
  throw new CoachError('The coach is not configured. Add an API key in Settings, or run the Manifest server.')
}

async function viaServer(req: CoachRequest, onText: (c: string) => void, signal?: AbortSignal) {
  const res = await fetch('./api/coach', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-access-code': getSettings().accessCode ?? '' },
    body: JSON.stringify(req),
    signal,
  })
  if (res.status === 401) throw new CoachError('This server needs an access code. Add it in Settings.')
  if (!res.ok || !res.body) throw new CoachError((await res.text().catch(() => '')) || `Coach unavailable (${res.status}).`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let full = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = dec.decode(value, { stream: true })
    full += chunk
    onText(chunk)
  }
  const marker = full.indexOf('\u0000ERR:')
  if (marker >= 0) throw new CoachError(full.slice(marker + 5))
  return full
}

async function viaBrowser(req: CoachRequest, onText: (c: string) => void, signal?: AbortSignal) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const client = new Anthropic({ apiKey: getSettings().apiKey, dangerouslyAllowBrowser: true })
  try {
    const stream = client.beta.messages.stream(buildCoachBody(req), { signal })
    let full = ''
    stream.on('text', (t) => {
      full += t
      onText(t)
    })
    const final = await stream.finalMessage()
    if (final.stop_reason === 'refusal') {
      throw new CoachError('The coach declined to respond to this. If you are struggling, please reach out to someone you trust or a local crisis line.')
    }
    return full
  } catch (e) {
    if (e instanceof CoachError) throw e
    if (e instanceof Anthropic.AuthenticationError) throw new CoachError('The API key was rejected. Check it in Settings.')
    if (e instanceof Anthropic.RateLimitError) throw new CoachError('Rate limited. Try again in a minute.')
    if (e instanceof Anthropic.APIUserAbortError) throw new CoachError('Stopped.')
    if (e instanceof Anthropic.APIError) throw new CoachError(`Coach error ${e.status ?? ''}: ${e.message}`)
    throw new CoachError('Could not reach the coach. Check your connection.')
  }
}
