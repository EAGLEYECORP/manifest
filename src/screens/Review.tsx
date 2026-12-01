import { useState } from 'react'
import { type Goal, addReview, alignmentsFor, entriesFor, now, uid, useStore } from '../lib/store'
import { go } from '../lib/router'
import { Btn, Card, Field, Header, Sparkline } from '../lib/ui'
import { shareSummary, weeklySummary } from '../lib/summary'
import { getState, getSettings } from '../lib/store'

export default function Review({ goal }: { goal: Goal }) {
  const s = useStore((x) => x)
  const week = Date.now() - 7 * 86400000
  const al = alignmentsFor(s, goal.id).filter((a) => new Date(a.at).getTime() >= week)
  const en = entriesFor(s, goal.id).filter((e) => new Date(e.at).getTime() >= week)
  const start = al[0]?.proximity ?? goal.baseline
  const end = al[al.length - 1]?.proximity ?? start
  const results = al.filter((a) => a.result)
  const executed = results.filter((a) => a.result !== 'missed').length
  const [worked, setWorked] = useState('')
  const [didnt, setDidnt] = useState('')
  const [adjust, setAdjust] = useState('')

  return (
    <div className="page">
      <Header title="Weekly calibration" back="home" />
      <p className="muted">Step back from the daily loop. The question is not “how did I do?” but “what is the system telling me?”</p>

      <Card label="The week in data">
        <Sparkline values={al.map((a) => a.proximity)} height={48} />
        <div className="stats">
          <div>
            <span className="stat">{al.length}/7</span>
            <span className="field-hint">alignments</span>
          </div>
          <div>
            <span className="stat">
              {end - start > 0 ? '+' : ''}
              {end - start}
            </span>
            <span className="field-hint">proximity</span>
          </div>
          <div>
            <span className="stat">{results.length ? `${executed}/${results.length}` : '—'}</span>
            <span className="field-hint">executed</span>
          </div>
        </div>
        <p className="field-hint">
          {en.filter((e) => e.kind === 'progress').length} progress · {en.filter((e) => e.kind === 'obstacle').length} obstacles ·{' '}
          {en.filter((e) => e.kind === 'resistance').length} resistance
        </p>
      </Card>

      {en.filter((e) => e.kind === 'obstacle').length > 0 && (
        <Card label="Error signals this week">
          <ul className="plain small">
            {en
              .filter((e) => e.kind === 'obstacle')
              .map((e) => (
                <li key={e.id}>{e.text}</li>
              ))}
          </ul>
        </Card>
      )}

      <Field label="What worked?" hint="Which actions actually moved the reading? Do more of that." value={worked} onChange={setWorked} />
      <Field label="What did not?" hint="Where did effort go without effect? Patterns, not blame." value={didnt} onChange={setDidnt} />
      <Field
        label="One adjustment for next week"
        hint="Change the approach, the timing, the size of actions — or the target itself."
        value={adjust}
        onChange={setAdjust}
      />
      <Btn
        full
        disabled={!adjust.trim()}
        onClick={() => {
          addReview({
            id: uid(),
            goalId: goal.id,
            at: now(),
            worked: worked.trim(),
            didnt: didnt.trim(),
            adjust: adjust.trim(),
            proximityStart: start,
            proximityEnd: end,
          })
          if (getSettings().partnerContact && confirm(`Send this week's summary to ${getSettings().partnerName || 'your partner'}?`)) {
            void shareSummary(weeklySummary(getState(), goal))
          }
          go('home')
        }}
      >
        Save calibration
      </Btn>
      <Btn full kind="ghost" to="coach">
        Ask the coach for a synthesis
      </Btn>
    </div>
  )
}
