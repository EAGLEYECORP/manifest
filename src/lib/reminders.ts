import { dayKey, getSettings, getState, primaryGoal, todaysAlignment, updateSettings } from './store'

const STATUS_CACHE = 'manifest-status'
const NOTIFIED_KEY = 'manifest.notified'

export async function registerSW() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  try {
    const reg = await navigator.serviceWorker.register('./sw.js')
    // Periodic background check where supported (installed Chromium PWAs).
    const ps = (reg as ServiceWorkerRegistration & { periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } })
      .periodicSync
    if (ps && getSettings().notifications) {
      await ps.register('manifest-reminder', { minInterval: 60 * 60 * 1000 }).catch(() => undefined)
    }
  } catch {
    /* offline support is best-effort */
  }
}

/** Mirror the minimum the service worker needs (it cannot read localStorage). */
export async function writeStatus() {
  if (!('caches' in window)) return
  const s = getState()
  const g = primaryGoal(s)
  const status = {
    reminderTime: getSettings().reminderTime ?? null,
    notifications: Boolean(getSettings().notifications),
    alignedDate: g && todaysAlignment(s, g.id) ? dayKey() : null,
    goal: g?.title ?? null,
  }
  try {
    const c = await caches.open(STATUS_CACHE)
    const prev = await c.match('./__status').then((r) => (r ? r.json() : {})).catch(() => ({}))
    Object.assign(status, { lastNotified: (prev as { lastNotified?: string }).lastNotified ?? null })
    await c.put('./__status', new Response(JSON.stringify(status), { headers: { 'content-type': 'application/json' } }))
  } catch {
    /* ignore */
  }
}

export async function enableNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false
  const p = await Notification.requestPermission()
  const ok = p === 'granted'
  updateSettings({ notifications: ok })
  await registerSW()
  await writeStatus()
  return ok
}

function pastReminder(time?: string) {
  if (!time) return false
  const [h, m] = time.split(':').map(Number)
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m
}

/** Foreground check — fires a notification if the reminder time has passed and today is unaligned. */
export async function checkReminder() {
  const st = getSettings()
  if (!st.notifications || !pastReminder(st.reminderTime)) return
  const s = getState()
  const g = primaryGoal(s)
  if (!g || todaysAlignment(s, g.id)) return
  if (localStorage.getItem(NOTIFIED_KEY) === dayKey()) return
  localStorage.setItem(NOTIFIED_KEY, dayKey())
  if (document.visibilityState === 'visible') return // the dashboard CTA already prompts
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    const body = `${g.title} — three minutes to re-establish the reading.`
    if (reg) await reg.showNotification('Daily alignment', { body, tag: 'manifest-daily', icon: './icon.svg', data: { url: './#/align' } })
    else new Notification('Daily alignment', { body })
  } catch {
    /* ignore */
  }
}

/** A recurring calendar event — the most reliable reminder on any phone, no server needed. */
export function downloadICS(time = '08:00') {
  const [h, m] = time.split(':')
  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const url = location.href.split('#')[0] + '#/align'
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Manifest//Daily Alignment//EN',
    'BEGIN:VEVENT',
    `UID:manifest-daily-${ymd}@manifest`,
    `DTSTAMP:${ymd}T000000Z`,
    `DTSTART:${ymd}T${h}${m}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Daily alignment — Manifest',
    `DESCRIPTION:Vision · Reality · Correction · Identity.\\n${url}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Daily alignment',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  a.download = 'manifest-daily-alignment.ics'
  a.click()
  URL.revokeObjectURL(a.href)
}

export function startReminders() {
  void registerSW()
  void writeStatus()
  void checkReminder()
  setInterval(() => void checkReminder(), 5 * 60 * 1000)
  document.addEventListener('visibilitychange', () => {
    void writeStatus()
  })
}
