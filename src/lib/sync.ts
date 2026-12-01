/**
 * End-to-end encrypted sync. The passphrase never leaves the device:
 *  - storage id  = SHA-256("manifest-id:" + passphrase)
 *  - key         = PBKDF2(passphrase, random salt, 210k) → AES-GCM-256
 * The server only ever stores { salt, iv, data } ciphertext.
 */
import { type State, getSettings, getState, onChange, replaceState, updateSettings } from './store'
import { serverInfo } from './ai'

const enc = new TextEncoder()
const dec = new TextDecoder()
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function storageId(pass: string) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode('manifest-id:' + pass))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function key(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 210_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function encrypt(pass: string, s: State) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const k = await key(pass, salt)
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(s)))
  return JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)) })
}

async function decrypt(pass: string, blob: string): Promise<State> {
  const j = JSON.parse(blob) as { salt: string; iv: string; data: string }
  const k = await key(pass, unb64(j.salt))
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) as BufferSource }, k, unb64(j.data) as BufferSource)
    return JSON.parse(dec.decode(pt)) as State
  } catch {
    throw new Error('Could not decrypt — wrong passphrase?')
  }
}

type WithId = { id: string }

function unionById<T extends WithId>(a: T[], b: T[], deleted: Set<string>, preferB: boolean): T[] {
  const m = new Map<string, T>()
  for (const x of preferB ? a : b) if (!deleted.has(x.id)) m.set(x.id, x)
  for (const x of preferB ? b : a) if (!deleted.has(x.id)) m.set(x.id, x)
  return [...m.values()]
}

/** Merge two states. Union by id, tombstones win, the more recently saved side wins conflicts. */
export function merge(local: State, remote: State): State {
  const deleted = new Set([...(local.deleted ?? []), ...(remote.deleted ?? [])])
  const remoteNewer = (remote.savedAt ?? '') > (local.savedAt ?? '')
  return {
    version: 1,
    goals: unionById(local.goals, remote.goals ?? [], deleted, remoteNewer),
    alignments: unionById(local.alignments, remote.alignments ?? [], deleted, remoteNewer),
    entries: unionById(local.entries, remote.entries ?? [], deleted, remoteNewer),
    identities: unionById(local.identities, remote.identities ?? [], deleted, remoteNewer),
    reviews: unionById(local.reviews, remote.reviews ?? [], deleted, remoteNewer),
    coach: unionById(local.coach ?? [], remote.coach ?? [], deleted, remoteNewer),
    deleted: [...deleted],
    primaryGoalId: remoteNewer ? remote.primaryGoalId ?? local.primaryGoalId : local.primaryGoalId ?? remote.primaryGoalId,
    savedAt: remoteNewer ? remote.savedAt : local.savedAt,
  }
}

function headers() {
  return { 'content-type': 'application/json', 'x-access-code': getSettings().accessCode ?? '' }
}

export type SyncStatus = { ok: boolean; message: string }

let running: Promise<SyncStatus> | null = null
let applying = false

/** Pull → merge → push. Safe to call often. */
export function syncNow(): Promise<SyncStatus> {
  if (running) return running
  running = (async (): Promise<SyncStatus> => {
    const pass = getSettings().syncPassphrase
    if (!pass) return { ok: false, message: 'Sync is off.' }
    const info = await serverInfo()
    if (!info?.sync) return { ok: false, message: 'No Manifest server reachable for sync.' }
    const id = await storageId(pass)
    const res = await fetch(`./api/sync/${id}`, { headers: headers() })
    if (res.status === 401) return { ok: false, message: 'Server needs an access code.' }
    let next = getState()
    if (res.ok) {
      const remote = await decrypt(pass, await res.text())
      next = merge(getState(), remote)
      applying = true
      try {
        replaceState(next)
      } finally {
        applying = false
      }
    } else if (res.status !== 404) {
      return { ok: false, message: `Sync failed (${res.status}).` }
    }
    const put = await fetch(`./api/sync/${id}`, { method: 'PUT', headers: headers(), body: await encrypt(pass, next) })
    if (!put.ok) return { ok: false, message: `Upload failed (${put.status}).` }
    updateSettings({ lastSync: new Date().toISOString() })
    return { ok: true, message: 'Synced.' }
  })()
    .catch((e: Error) => ({ ok: false, message: e.message }))
    .finally(() => {
      running = null
    })
  return running
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Start background sync: on load, on change (debounced), and when the tab regains focus. */
export function startAutoSync() {
  if (getSettings().syncPassphrase) void syncNow()
  onChange(() => {
    if (applying || !getSettings().syncPassphrase) return
    clearTimeout(timer)
    timer = setTimeout(() => void syncNow(), 4000)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getSettings().syncPassphrase) void syncNow()
  })
}
