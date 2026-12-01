/**
 * The Coach — a deterministic signal reader.
 *
 * It does not motivate. It reads the feedback loop and reports where the loop
 * is degrading: lost signal, avoidance, miscalibration, recurring error,
 * premature closure, or overload. Each observation carries one recommended move.
 */
import {
  type Alignment,
  type Entry,
  type Goal,
  type State,
  alignmentsFor,
  currentProximity,
  dayKey,
  daysBetween,
  entriesFor,
} from './store'

export type Severity = 'info' | 'notice' | 'warn'

export interface Observation {
  id: string
  severity: Severity
  title: string
  body: string
  /** Route to the move that addresses it. */
  action?: { label: string; to: string }
}

const STOP = new Set(
  'the a an and or but to of in on at for with my i me is was it this that be been have had do did not no just so very really too get got feel felt like about from up out again when then than what because'.split(
    ' ',
  ),
)

function keywords(texts: string[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of texts) {
    const seen = new Set<string>()
    for (const w of t.toLowerCase().match(/[a-z']{4,}/g) ?? []) {
      if (STOP.has(w) || seen.has(w)) continue
      seen.add(w)
      m.set(w, (m.get(w) ?? 0) + 1)
    }
  }
  return m
}

function recent<T extends { at: string }>(items: T[], days: number): T[] {
  const cutoff = Date.now() - days * 86400000
  return items.filter((i) => new Date(i.at).getTime() >= cutoff)
}

export function observe(s: State, goal: Goal): Observation[] {
  const out: Observation[] = []
  const al = alignmentsFor(s, goal.id)
  const en = entriesFor(s, goal.id)
  const today = dayKey()
  const prox = currentProximity(s, goal)

  /* 1. Signal loss --------------------------------------------------- */
  if (al.length === 0) {
    out.push({
      id: 'first-alignment',
      severity: 'info',
      title: 'No readings yet',
      body: 'The goal is installed but the loop has no data. Run the first alignment to establish a reading of current reality.',
      action: { label: 'Begin alignment', to: 'align' },
    })
  } else {
    const gap = daysBetween(al[al.length - 1].date, today)
    if (gap >= 2) {
      out.push({
        id: 'signal-loss',
        severity: gap >= 4 ? 'warn' : 'notice',
        title: `Signal lost for ${gap} days`,
        body:
          'A servo without feedback drifts. No judgement — the only useful question is what made checking in feel costly. Re-establish a reading today; a 60-second alignment counts.',
        action: { label: 'Re-align now', to: 'align' },
      })
    }
  }

  /* 2. Action follow-through --------------------------------------- */
  const reported = al.filter((a) => a.result).slice(-6)
  const missed = reported.filter((a) => a.result === 'missed').length
  if (reported.length >= 4 && missed / reported.length >= 0.5) {
    out.push({
      id: 'actions-too-big',
      severity: 'warn',
      title: 'Corrections are not executing',
      body: `${missed} of your last ${reported.length} corrective actions were missed. This is a sizing error, not a character flaw. Halve the next action until it is almost too easy to skip.`,
    })
  }

  /* 3. Avoidance: readings without honest error data ---------------- */
  const last10 = al.slice(-10)
  const obstaclesRecent = recent(en, 10).filter((e) => e.kind === 'obstacle' || e.kind === 'resistance')
  if (last10.length >= 5) {
    const flat = Math.max(...last10.map((a) => a.proximity)) - Math.min(...last10.map((a) => a.proximity)) <= 3
    if (flat && obstaclesRecent.length === 0) {
      out.push({
        id: 'flatline',
        severity: 'notice',
        title: 'The reading has not moved',
        body:
          'Proximity has held flat across your last check-ins and no obstacles were logged. Either nothing is in the way — unlikely — or the error signal is not being recorded. Name one thing that is blocking you.',
        action: { label: 'Log an obstacle', to: 'log?kind=obstacle' },
      })
    }
  }
  const shortReality = last10.filter((a) => a.reality.trim().length < 15).length
  if (last10.length >= 4 && shortReality / last10.length > 0.6) {
    out.push({
      id: 'vague-reality',
      severity: 'notice',
      title: 'Reality reports are thin',
      body:
        'Most recent reality checks are a few words. Vague input produces vague correction. Next time, state one concrete fact: a number, a thing done, a thing not done.',
    })
  }

  /* 4. Calibration: jumps without evidence -------------------------- */
  if (al.length >= 2) {
    const a = al[al.length - 2]
    const b = al[al.length - 1]
    const jump = b.proximity - a.proximity
    const progressBetween = en.some((e) => e.kind === 'progress' && e.at > a.at && e.at <= b.at)
    const msBetween = goal.milestones.some((m) => m.doneAt && m.doneAt > a.at && m.doneAt <= b.at)
    if (jump >= 15 && !progressBetween && !msBetween) {
      out.push({
        id: 'calibration',
        severity: 'notice',
        title: `Reading jumped +${jump} without logged evidence`,
        body:
          'Large moves should be traceable to something observable. If it is real, log the progress so the system can learn what worked. If it was mood, recalibrate.',
        action: { label: 'Log the progress', to: 'log?kind=progress' },
      })
    }
    if (jump <= -15) {
      out.push({
        id: 'drop',
        severity: 'info',
        title: `Reading dropped ${jump}`,
        body:
          'A drop is a correction signal, and often a more honest reading than before. Treat it as data: what specifically changed?',
        action: { label: 'Log what changed', to: 'log?kind=obstacle' },
      })
    }
  }

  /* 5. Recurring error ---------------------------------------------- */
  const obsTexts = recent(en, 30)
    .filter((e) => e.kind === 'obstacle' || e.kind === 'resistance')
    .map((e) => e.text)
  if (obsTexts.length >= 3) {
    const kw = [...keywords(obsTexts).entries()].filter(([, n]) => n >= 3).sort((x, y) => y[1] - x[1])
    if (kw.length) {
      const [word, n] = kw[0]
      const covered = goal.ifThens.some((p) => p.obstacle.toLowerCase().includes(word))
      if (!covered) {
        out.push({
          id: 'recurring-' + word,
          severity: 'warn',
          title: `Recurring error: “${word}”`,
          body: `“${word}” appears in ${n} obstacle entries this month and has no if-then plan. Pre-deciding the response removes the decision from the moment it is hardest to make.`,
          action: { label: 'Write an if-then', to: 'goal?tab=plans' },
        })
      }
    }
  }

  /* 6. Resistance → self-image -------------------------------------- */
  const res = recent(en, 14).filter((e) => e.kind === 'resistance')
  if (res.length >= 2) {
    out.push({
      id: 'resistance',
      severity: 'notice',
      title: 'Resistance is repeating',
      body:
        'Repeated resistance often means the goal conflicts with an old self-image, not that the goal is wrong. Examine the belief underneath it.',
      action: { label: 'Examine resistance', to: 'identity?examine=1' },
    })
  }

  /* 7. Energy / overload -------------------------------------------- */
  const energies = recent(en, 7).map((e) => e.energy)
  if (energies.length >= 3) {
    const avg = energies.reduce((x, y) => x + y, 0) / energies.length
    if (avg <= 2 && goal.intensity >= 4) {
      out.push({
        id: 'overload',
        severity: 'notice',
        title: 'Energy is low while intensity is high',
        body:
          'Tension is useful up to a point; past it, it becomes noise. Consider lowering goal intensity for a week, then raising it again once energy recovers.',
        action: { label: 'Adjust intensity', to: 'goal?tab=tension' },
      })
    }
  }

  /* 8. Premature closure -------------------------------------------- */
  const open = goal.milestones.filter((m) => !m.done)
  if (prox >= 85) {
    out.push({
      id: 'closure',
      severity: 'info',
      title: 'Approaching the target',
      body:
        'When the gap closes, tension disappears and drive goes with it. Before you arrive, decide the next horizon so the mechanism always has a target.',
      action: { label: 'Extend the target', to: 'goal?tab=tension' },
    })
  } else if (goal.milestones.length > 0 && open.length === 0) {
    out.push({
      id: 'no-milestones',
      severity: 'notice',
      title: 'All milestones complete, target not reached',
      body: 'Every milestone is done but proximity is still below the target. Define the next feedback-friendly milestone.',
      action: { label: 'Add a milestone', to: 'goal?tab=milestones' },
    })
  }

  /* 8b. Calibration against milestones ------------------------------- */
  if (goal.milestones.length >= 2 && al.length >= 3) {
    const msPct = Math.round((goal.milestones.filter((m) => m.done).length / goal.milestones.length) * 100)
    const diff = prox - msPct
    if (Math.abs(diff) >= 35) {
      out.push({
        id: 'ms-calibration',
        severity: 'notice',
        title: diff > 0 ? 'Reading is ahead of the evidence' : 'Reading is behind the evidence',
        body:
          diff > 0
            ? `Proximity is ${prox}, but only ${msPct}% of milestones are complete. Either the milestones no longer reflect the real path, or the reading is optimistic. Recalibrate one of them.`
            : `You have completed ${msPct}% of milestones but read proximity at ${prox}. You may be discounting real progress — or the milestones are too easy. Check which.`,
        action: { label: 'Review milestones', to: 'goal?tab=milestones' },
      })
    }
  }

  /* 9. Weekly review due -------------------------------------------- */
  const lastReview = s.reviews
    .filter((r) => r.goalId === goal.id)
    .sort((a, b) => b.at.localeCompare(a.at))[0]
  const since = lastReview ? daysBetween(dayKey(new Date(lastReview.at)), today) : daysBetween(dayKey(new Date(goal.createdAt)), today)
  if (since >= 7 && al.length >= 3) {
    out.push({
      id: 'review',
      severity: 'notice',
      title: 'Weekly calibration due',
      body: 'Seven days of data are waiting. Ten minutes to review what worked, what did not, and what to adjust.',
      action: { label: 'Run review', to: 'review' },
    })
  }

  /* 0. Wellbeing overrides everything ---------------------------------- */
  const wb = assessWellbeing(en)
  if (wb.level !== 'ok') {
    out.unshift({
      id: 'wellbeing',
      severity: 'warn',
      title: wb.level === 'crisis' ? 'Please pause — this matters more than the goal' : 'Strain, not tension',
      body: wb.reason,
      action: { label: wb.level === 'crisis' ? 'Get support now' : 'Lower the load', to: 'support' },
    })
  }

  const rank = { warn: 0, notice: 1, info: 2 }
  return out.sort((a, b) => (a.id === 'wellbeing' ? -1 : b.id === 'wellbeing' ? 1 : rank[a.severity] - rank[b.severity]))
}

/** Suggest a corrective action from the next open milestone. */
export function suggestAction(goal: Goal): string | undefined {
  const next = goal.milestones.find((m) => !m.done)
  return next ? `Smallest next step toward: ${next.title}` : undefined
}

/** Reframe language for setbacks. */
export const REFRAMES = [
  'Error is information. What is the signal telling the system?',
  'A miss tells you where the target is not. That narrows the search.',
  'The mechanism corrects by going off course. Deviation is how it steers.',
  'Separate the event from the identity: this happened; it is not who you are.',
]

export function trend(al: Alignment[], n = 7): number {
  const xs = al.slice(-n)
  if (xs.length < 2) return 0
  return xs[xs.length - 1].proximity - xs[0].proximity
}

export function emotionSummary(entries: Entry[]): { label: string; count: number }[] {
  const m = new Map<string, number>()
  for (const e of entries) if (e.emotion) m.set(e.emotion, (m.get(e.emotion) ?? 0) + 1)
  return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
}

/* ------------------------------------------------------------------ */
/* Wellbeing safety valve                                              */
/* ------------------------------------------------------------------ */

const CRISIS = [
  /\bkill(ing)? myself\b/, /\bsuicid/, /\bend (it all|my life)\b/, /\bwant(ed)? to die\b/, /\bbetter off dead\b/,
  /\bself[- ]?harm/, /\bhurt(ing)? myself\b/, /\bno reason to live\b/, /\bdon'?t want to (be here|live)\b/,
]
const STRAIN = [/\bhopeless/, /\bworthless/, /\bburn(ed|t)? ?out\b/, /\bcan'?t cope\b/, /\bexhausted\b/, /\bfalling apart\b/, /\bpanic/, /\boverwhelm/]
const HEAVY = new Set(['anxious', 'discouraged', 'flat', 'frustrated'])

export type Wellbeing = { level: 'ok' | 'strain' | 'crisis'; reason: string }

export function scanCrisis(text: string): boolean {
  const t = text.toLowerCase()
  return CRISIS.some((r) => r.test(t))
}

export function assessWellbeing(entries: Entry[]): Wellbeing {
  const week = recent(entries, 7)
  if (recent(entries, 3).some((e) => scanCrisis(e.text + ' ' + (e.signal ?? '')))) {
    return {
      level: 'crisis',
      reason:
        'Something you wrote suggests you may be in real pain. Goals can wait. If you are thinking about harming yourself, please contact a crisis line or emergency services now, or talk to someone you trust.',
    }
  }
  const strainWords = week.filter((e) => STRAIN.some((r) => r.test(e.text.toLowerCase()))).length
  const low = week.filter((e) => e.energy <= 2).length
  const heavy = week.filter((e) => HEAVY.has(e.emotion)).length
  if (strainWords >= 2 || (week.length >= 3 && low >= 3 && heavy / week.length >= 0.6)) {
    return {
      level: 'strain',
      reason:
        'Your recent entries show sustained low energy and heavy emotion. Productive tension feels like pull; this reads more like strain. Lowering intensity, shrinking actions, or resting for a few days is a correction too — not a retreat.',
    }
  }
  return { level: 'ok', reason: '' }
}

/* ------------------------------------------------------------------ */
/* Action sizing                                                       */
/* ------------------------------------------------------------------ */

/** Share of recently reported actions that were missed. */
export function missRate(al: Alignment[], n = 6): number {
  const r = al.filter((a) => a.result).slice(-n)
  if (r.length < 3) return 0
  return r.filter((a) => a.result === 'missed').length / r.length
}

/** Mechanical shrink of an action: suggest the first, smallest slice. */
export function shrink(action: string): string {
  const a = action.trim().replace(/\.$/, '')
  if (!a) return ''
  return `Just the first 5 minutes of: ${a.charAt(0).toLowerCase() + a.slice(1)}`
}
