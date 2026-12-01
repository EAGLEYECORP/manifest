import { useEffect, useMemo, useState } from 'react'
import { type CoachAvailability, CoachError, coachAvailability } from '../lib/ai'
import { Prose, runCoach } from './Coach'
import {
  dayKey,
  type Goal,
  alignmentsFor,
  consistency,
  currentProximity,
  entriesFor,
  markSurfaced,
  streak,
  todaysAlignment,
  useStore,
} from '../lib/store'
import { observe, trend } from '../lib/coach'
import { go } from '../lib/router'
import { Btn, Card, Empty, Sparkline, TensionBar, fmtTime } from '../lib/ui'

export default function Home({ goal }: { goal?: Goal }) {
  if (!goal) {
    return (
      <div className="page">
        <div className="brand">
          <span className="brand-mark">◎</span> Manifest
        </div>
        <Empty
          title="No target installed."
          body="The mind is a goal-seeking mechanism. Without a clear target it steers by default — habit, mood, other people’s priorities. Install one."
        >
          <Btn to="install">Install a goal</Btn>
        </Empty>
      </div>
    )
  }
  return <Dashboard goal={goal} />
}

function Dashboard({ goal }: { goal: Goal }) {
  const state = useStore((s) => s)
  const prox = currentProximity(state, goal)
  const al = alignmentsFor(state, goal.id)
  const today = todaysAlignment(state, goal.id)
  const obs = useMemo(() => observe(state, goal), [state, goal])
  const recentEntries = entriesFor(state, goal.id).slice(0, 3)
  const st = streak(state)
  const cons = Math.round(consistency(state) * 100)
  const t = trend(al)

  // Surface the least-recently-seen identity statement.
  const surfaced = useMemo(() => {
    const ids = state.identities.filter((i) => !i.goalId || i.goalId === goal.id)
    return [...ids].sort((a, b) => (a.lastSurfaced ?? '').localeCompare(b.lastSurfaced ?? ''))[0]
  }, [goal.id])

  const nextAction = today?.action ?? [...al].reverse().find((a) => !a.result)?.action
  const nextMs = goal.milestones.find((m) => !m.done)
  const doneMs = goal.milestones.filter((m) => m.done).length
  const lastReview = state.reviews
    .filter((r) => r.goalId === goal.id)
    .sort((a, b) => b.at.localeCompare(a.at))[0]
  const reviewFresh = lastReview && Date.now() - new Date(lastReview.at).getTime() < 7 * 86400000

  return (
    <div className="page">
      <div className="row-between">
        <div className="brand">
          <span className="brand-mark">◎</span> Manifest
        </div>
        <span className="mono field-hint">{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
      </div>

      {obs[0]?.id === 'wellbeing' && (
        <div className="support">
          <p className="obs-title">{obs[0].title}</p>
          <p className="small">{obs[0].body}</p>
          <button className="link" onClick={() => go('support?id=' + goal.id)}>
            {obs[0].action?.label} →
          </button>
        </div>
      )}

      <section className={'hero intensity-' + goal.intensity} onClick={() => go('goal?id=' + goal.id)}>
        <span className="eyebrow">Primary target</span>
        <h1 className="serif hero-title">{goal.title}</h1>
        {goal.vision.see && <p className="hero-vision">{goal.vision.see}</p>}
        <TensionBar proximity={prox} baseline={goal.baseline} intensity={goal.intensity} />
      </section>

      {!today ? (
        <button className="cta" onClick={() => go('align')}>
          <span>
            <span className="eyebrow">Today</span>
            <span className="cta-title">Daily alignment</span>
            <span className="field-hint">Vision · Reality · Correction · Identity — about 3 minutes</span>
          </span>
          <span className="cta-arrow">→</span>
        </button>
      ) : (
        <Card label="Next corrective action" right={<button className="link" onClick={() => go('align')}>Edit</button>}>
          <p className="serif big">{today.action || '—'}</p>
        </Card>
      )}

      {!today && nextAction && (
        <Card label="Open correction">
          <p className="serif">{nextAction}</p>
        </Card>
      )}

      <CoachCard goal={goal} />

      {reviewFresh && (
        <Card label="This week’s adjustment">
          <p className="serif">{lastReview.adjust}</p>
        </Card>
      )}

      {obs.some((o) => o.id !== 'wellbeing') && (
        <div className="observations">
          <span className="eyebrow">Signal readout</span>
          {obs.filter((o) => o.id !== 'wellbeing').slice(0, 3).map((o) => (
            <div key={o.id} className={'obs obs-' + o.severity}>
              <p className="obs-title">{o.title}</p>
              <p className="small muted">{o.body}</p>
              {o.action && (
                <button className="link" onClick={() => go(o.action!.to + (o.action!.to.includes('?') ? '&' : '?') + 'id=' + goal.id)}>
                  {o.action.label} →
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {surfaced && (
        <Card label="Self-image" className="identity-card">
          <p className="serif big">{surfaced.text}</p>
          <div className="row-between">
            <span className="field-hint">{surfaced.evidence.length} evidence</span>
            <button
              className="link"
              onClick={() => {
                markSurfaced(surfaced.id)
                go('identity')
              }}
            >
              Add evidence →
            </button>
          </div>
        </Card>
      )}

      <div className="grid-3">
        <div className="metric">
          <span className="stat">{st}</span>
          <span className="field-hint">day streak</span>
        </div>
        <div className="metric">
          <span className="stat">{cons}%</span>
          <span className="field-hint">14-day consistency</span>
        </div>
        <div className="metric">
          <span className="stat">
            {t > 0 ? '+' : ''}
            {t}
          </span>
          <span className="field-hint">7-day trend</span>
        </div>
      </div>

      <Card label="Proximity">
        <Sparkline values={al.slice(-21).map((a) => a.proximity)} />
      </Card>

      {goal.milestones.length > 0 && (
        <Card label={`Milestones · ${doneMs}/${goal.milestones.length}`}>
          {nextMs ? (
            <>
              <p className="serif">{nextMs.title}</p>
              {nextMs.signal && <p className="field-hint">Signal: {nextMs.signal}</p>}
            </>
          ) : (
            <p className="muted">All milestones reached. Define the next horizon.</p>
          )}
        </Card>
      )}

      <Card label="Recent feedback" right={<button className="link" onClick={() => go('log')}>+ Log</button>}>
        {recentEntries.length === 0 ? (
          <p className="muted small">Nothing logged yet. Progress, obstacles and resistance all feed the loop.</p>
        ) : (
          <ul className="mini-entries">
            {recentEntries.map((e) => (
              <li key={e.id}>
                <span className={'dot dot-' + e.kind} />
                <span className="grow">{e.text}</span>
                <span className="field-hint">{fmtTime(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function CoachCard({ goal }: { goal: Goal }) {
  const latest = useStore((s) =>
    [...s.coach].reverse().find((c) => c.goalId === goal.id && c.role === 'assistant' && c.mode === 'readout' && c.at.slice(0, 10) === dayKey()),
  )
  const [avail, setAvail] = useState<CoachAvailability | null>(null)
  const [live, setLive] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    void coachAvailability().then(setAvail)
  }, [])
  if (avail === null || avail === 'none') return null
  const text = live ?? latest?.text
  return (
    <Card label="Coach · today" right={<button className="link" onClick={() => go('coach')}>Open →</button>}>
      {text ? (
        <div className="coach-snippet">
          <Prose text={text} />
        </div>
      ) : live === '' ? (
        <p className="muted thinking">Reading the loop…</p>
      ) : (
        <>
          <p className="muted small">The coach reads your full history and names the one pattern that matters today.</p>
          <Btn
            small
            onClick={async () => {
              setErr('')
              setLive('')
              try {
                await runCoach(goal, 'readout', undefined, (t) => setLive(t))
              } catch (e) {
                setErr(e instanceof CoachError ? e.message : 'Coach unavailable.')
              } finally {
                setLive(null)
              }
            }}
          >
            Get today’s readout
          </Btn>
        </>
      )}
      {err && <p className="field-hint">{err}</p>}
    </Card>
  )
}
