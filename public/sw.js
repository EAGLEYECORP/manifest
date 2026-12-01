/* Manifest service worker: offline app shell + daily reminder. */
const SHELL = 'manifest-shell-v1'
const STATUS = 'manifest-status'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html', './icon.svg', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== STATUS).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.endsWith('__status')) return
  if (req.mode === 'navigate') {
    // Network first for the page so updates arrive; fall back to the cached shell offline.
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL).then((c) => c.put('./index.html', copy))
          return res
        })
        .catch(() => caches.match('./index.html')),
    )
    return
  }
  // Cache first for hashed assets and static files.
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(SHELL).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

async function maybeRemind() {
  const c = await caches.open(STATUS)
  const r = await c.match('./__status')
  if (!r) return
  const s = await r.json()
  if (!s.notifications || !s.reminderTime) return
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (s.alignedDate === today || s.lastNotified === today) return
  const [h, m] = s.reminderTime.split(':').map(Number)
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return
  await self.registration.showNotification('Daily alignment', {
    body: `${s.goal ?? 'Your target'} — three minutes to re-establish the reading.`,
    tag: 'manifest-daily',
    icon: './icon.svg',
    data: { url: './#/align' },
  })
  s.lastNotified = today
  await c.put('./__status', new Response(JSON.stringify(s), { headers: { 'content-type': 'application/json' } }))
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'manifest-reminder') e.waitUntil(maybeRemind())
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = new URL((e.notification.data && e.notification.data.url) || './#/align', self.registration.scope).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const w of list) {
        if ('focus' in w) {
          w.navigate(target)
          return w.focus()
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
