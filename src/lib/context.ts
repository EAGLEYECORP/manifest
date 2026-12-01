import { type Goal, type State, alignmentsFor, currentProximity, dayKey, entriesFor } from './store'
import { observe } from './coach'

/** A compact, plain-text dossier the coach reasons over. */
export function buildContext(s: State, goal: Goal): string {
  const al = alignmentsFor(s, goal.id).slice(-21)
  const en = entriesFor(s, goal.id).slice(0, 30)
  const ids = s.identities.filter((i) => !i.goalId || i.goalId === goal.id)
  const reviews = s.reviews.filter((r) => r.goalId === goal.id).slice(-3)
  const obs = observe(s, goal)
  const L: string[] = []
  L.push(`Today: ${dayKey()}`)
  L.push(`TARGET: ${goal.title}${goal.targetDate ? ` (by ${goal.targetDate})` : ''}`)
  L.push(`Installed: ${goal.createdAt.slice(0, 10)} · baseline proximity ${goal.baseline} · current ${currentProximity(s, goal)} · intensity ${goal.intensity}/5`)
  L.push(`Vision — see: ${goal.vision.see} | feel: ${goal.vision.feel} | hear: ${goal.vision.hear}`)
  L.push(`Why: ${goal.why}`)
  if (goal.cost) L.push(`Cost of staying: ${goal.cost}`)
  L.push(`Identity: ${goal.identity}`)
  if (goal.limiting.length) L.push('Rewritten beliefs: ' + goal.limiting.map((l) => `"${l.old}" → "${l.rewrite}"`).join('; '))
  if (goal.ifThens.length) L.push('If-then plans: ' + goal.ifThens.map((p) => `if ${p.obstacle} → ${p.response}`).join('; '))
  L.push('Milestones: ' + (goal.milestones.map((m) => `[${m.done ? 'x' : ' '}] ${m.title}${m.signal ? ` (signal: ${m.signal})` : ''}`).join('; ') || 'none'))
  L.push('')
  L.push('DAILY ALIGNMENTS (oldest→newest): date | proximity | reality | action | result | confidence')
  for (const a of al) {
    L.push(`${a.date} | ${a.proximity} | ${a.reality || '-'} | ${a.action || '-'} | ${a.result ?? 'pending'} | ${a.confidence ?? '-'}`)
  }
  if (!al.length) L.push('(none yet)')
  L.push('')
  L.push('FEEDBACK ENTRIES (newest first): date | kind | emotion | energy | text [signal → correction]')
  for (const e of en) {
    L.push(
      `${e.at.slice(0, 10)} | ${e.kind} | ${e.emotion || '-'} | ${e.energy}/5 | ${e.text}${e.signal || e.correction ? ` [${e.signal ?? ''} → ${e.correction ?? ''}]` : ''}`,
    )
  }
  if (!en.length) L.push('(none yet)')
  L.push('')
  L.push('IDENTITY STATEMENTS: ' + (ids.map((i) => `"${i.text}" (${i.evidence.length} evidence${i.replaces ? `, replaces "${i.replaces}"` : ''})`).join('; ') || 'none'))
  if (reviews.length) {
    L.push('RECENT WEEKLY REVIEWS: ' + reviews.map((r) => `${r.at.slice(0, 10)} worked: ${r.worked} / didn't: ${r.didnt} / adjust: ${r.adjust}`).join(' || '))
  }
  if (obs.length) L.push('RULE-BASED SIGNALS: ' + obs.map((o) => o.title).join('; '))
  return L.join('\n')
}
