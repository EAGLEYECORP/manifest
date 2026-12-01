/**
 * Manifest server (optional). Zero-framework Node server that:
 *  - serves the built app from ../dist
 *  - POST /api/coach   streams coach responses from Claude (ANTHROPIC_API_KEY stays server-side)
 *  - GET/PUT /api/sync/:id  stores end-to-end encrypted state blobs (server never sees plaintext)
 *
 * Env:
 *   PORT=8787
 *   ANTHROPIC_API_KEY=...        enables the coach (or any credential the SDK resolves)
 *   MANIFEST_ACCESS_CODE=...     optional; required header for /api/coach and /api/sync
 *   MANIFEST_DATA_DIR=./data     where encrypted sync blobs are stored
 */
import http from 'node:http'
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { join, extname, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import Anthropic from '@anthropic-ai/sdk'
import { buildCoachBody } from '../src/lib/prompt.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DIST = join(here, '..', 'dist')
const DATA = process.env.MANIFEST_DATA_DIR ?? join(here, '..', 'data')
const PORT = Number(process.env.PORT ?? 8787)
const CODE = process.env.MANIFEST_ACCESS_CODE ?? ''
const coachEnabled = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
const client = coachEnabled ? new Anthropic() : null

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

// Very small per-IP rate limiter for the paid endpoint.
const hits = new Map()
function limited(ip, max = 30, windowMs = 60 * 60 * 1000) {
  const now = Date.now()
  const h = (hits.get(ip) ?? []).filter((t) => now - t < windowMs)
  h.push(now)
  hits.set(ip, h)
  return h.length > max
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

async function readBody(req, limit = 2_000_000) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > limit) throw new Error('too large')
    chunks.push(c)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const authed = (req) => !CODE || req.headers['x-access-code'] === CODE

async function coach(req, res) {
  if (!client) return send(res, 503, 'Coach is not configured on this server.', 'text/plain')
  if (!authed(req)) return send(res, 401, 'Access code required.', 'text/plain')
  const ip = req.socket.remoteAddress ?? 'x'
  if (limited(ip)) return send(res, 429, 'Too many coach requests this hour.', 'text/plain')
  let payload
  try {
    payload = JSON.parse(await readBody(req, 300_000))
  } catch {
    return send(res, 400, 'Bad request.', 'text/plain')
  }
  if (!['readout', 'chat', 'review'].includes(payload?.mode) || typeof payload.context !== 'string' || !Array.isArray(payload.history)) {
    return send(res, 400, 'Bad request.', 'text/plain')
  }
  const history = payload.history
    .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')
    .map((t) => ({ role: t.role, text: t.text }))

  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' })
  const ac = new AbortController()
  res.on('close', () => ac.abort())
  try {
    const stream = client.beta.messages.stream(buildCoachBody({ mode: payload.mode, context: payload.context, history }), {
      signal: ac.signal,
    })
    stream.on('text', (t) => res.write(t))
    const final = await stream.finalMessage()
    if (final.stop_reason === 'refusal') {
      res.write('\u0000ERR:The coach declined to respond to this. If you are struggling, please reach out to someone you trust or a local crisis line.')
    }
    res.end()
  } catch (e) {
    let msg = 'Coach error.'
    if (e instanceof Anthropic.AuthenticationError) msg = 'Server API key was rejected.'
    else if (e instanceof Anthropic.RateLimitError) msg = 'Rate limited. Try again shortly.'
    else if (e instanceof Anthropic.APIUserAbortError) msg = 'Stopped.'
    else if (e instanceof Anthropic.APIError) msg = `Coach error ${e.status ?? ''}.`
    console.error('[coach]', e?.message ?? e)
    if (!res.writableEnded) res.end('\u0000ERR:' + msg)
  }
}

async function sync(req, res, id) {
  if (!/^[a-f0-9]{64}$/.test(id)) return send(res, 400, { error: 'bad id' })
  if (!authed(req)) return send(res, 401, { error: 'access code required' })
  const file = join(DATA, id + '.json')
  if (req.method === 'GET') {
    try {
      return send(res, 200, await readFile(file, 'utf8'))
    } catch {
      return send(res, 404, { error: 'not found' })
    }
  }
  if (req.method === 'PUT') {
    let body
    try {
      body = await readBody(req, 5_000_000)
      const j = JSON.parse(body)
      if (typeof j.iv !== 'string' || typeof j.data !== 'string' || typeof j.salt !== 'string') throw new Error('shape')
    } catch {
      return send(res, 400, { error: 'bad blob' })
    }
    await mkdir(DATA, { recursive: true })
    await writeFile(file, body)
    return send(res, 200, { ok: true })
  }
  return send(res, 405, { error: 'method' })
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x')
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '')
  if (p.endsWith('/')) p += 'index.html'
  let file = join(DIST, p)
  if (!file.startsWith(DIST)) return send(res, 403, 'forbidden', 'text/plain')
  try {
    if (!(await stat(file)).isFile()) throw new Error()
  } catch {
    file = join(DIST, 'index.html')
  }
  try {
    const data = await readFile(file)
    const type = TYPES[extname(file)] ?? 'application/octet-stream'
    const immutable = file.includes(`${join(DIST, 'assets')}`)
    res.writeHead(200, { 'content-type': type, 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' })
    res.end(data)
  } catch {
    send(res, 404, 'Build the app first: npm run build', 'text/plain')
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    try {
      if (url.pathname === '/api/health') return send(res, 200, { coach: coachEnabled, sync: true, needsCode: Boolean(CODE) })
      if (url.pathname === '/api/coach' && req.method === 'POST') return await coach(req, res)
      const m = url.pathname.match(/^\/api\/sync\/([^/]+)$/)
      if (m) return await sync(req, res, m[1])
      if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' })
      return await serveStatic(req, res)
    } catch (e) {
      console.error(e)
      if (!res.headersSent) send(res, 500, { error: 'server error' })
    }
  })
  .listen(PORT, () => {
    console.log(`Manifest on http://localhost:${PORT}  (coach: ${coachEnabled ? 'on' : 'off — set ANTHROPIC_API_KEY'})`)
  })
