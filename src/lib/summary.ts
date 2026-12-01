import { type Goal, type State, alignmentsFor, currentProximity, entriesFor, getSettings } from './store'

/** A plain-text weekly summary for an accountability partner. Contains no private journal text. */
export function weeklySummary(s: State, goal: Goal): string {
  const week = Date.now() - 7 * 86400000
  const al = alignmentsFor(s, goal.id).filter((a) => new Date(a.at).getTime() >= week)
  const en = entriesFor(s, goal.id).filter((e) => new Date(e.at).getTime() >= week)
  const results = al.filter((a) => a.result)
  const executed = results.filter((a) => a.result !== 'missed').length
  const start = al[0]?.proximity ?? currentProximity(s, goal)
  const end = al[al.length - 1]?.proximity ?? start
  const review = s.reviews.filter((r) => r.goalId === goal.id && new Date(r.at).getTime() >= week).pop()
  const ms = goal.milestones.filter((m) => m.doneAt && new Date(m.doneAt).getTime() >= week)
  const next = goal.milestones.find((m) => !m.done)
  const lines = [
    `Manifest — weekly check-in`,
    ``,
    `Goal: ${goal.title}`,
    `Check-ins: ${al.length}/7`,
    `Proximity: ${start} → ${end} (${end - start >= 0 ? '+' : ''}${end - start})`,
    `Corrective actions executed: ${results.length ? `${executed}/${results.length}` : 'none reported'}`,
    `Logged: ${en.filter((e) => e.kind === 'progress').length} progress, ${en.filter((e) => e.kind === 'obstacle').length} obstacles`,
  ]
  if (ms.length) lines.push(`Milestones reached: ${ms.map((m) => m.title).join('; ')}`)
  if (next) lines.push(`Next milestone: ${next.title}`)
  if (review?.adjust) lines.push(`Adjustment for next week: ${review.adjust}`)
  lines.push('', 'Ask me about it.')
  return lines.join('\n')
}

export async function shareSummary(text: string): Promise<'shared' | 'copied' | 'opened' | 'failed'> {
  const contact = getSettings().partnerContact?.trim()
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Manifest weekly check-in', text })
      return 'shared'
    } catch {
      /* cancelled — fall through */
    }
  }
  if (contact) {
    const href = contact.includes('@')
      ? `mailto:${contact}?subject=${encodeURIComponent('Weekly check-in')}&body=${encodeURIComponent(text)}`
      : `sms:${contact.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`
    location.href = href
    return 'opened'
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
