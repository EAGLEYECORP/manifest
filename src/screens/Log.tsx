import { useMemo, useState } from 'react'
import { type EntryKind, type Goal, addEntry, now, toggleMilestone, uid } from '../lib/store'
import { REFRAMES, scanCrisis } from '../lib/coach'
import { go } from '../lib/router'
import { Btn, Chips, Field, Header, Slider } from '../lib/ui'

const KINDS = [
  { value: 'progress', label: 'Progress' },
  { value: 'obstacle', label: 'Obstacle' },
  { value: 'resistance', label: 'Resistance' },
  { value: 'insight', label: 'Insight' },
] as const

const EMOTIONS = ['calm', 'focused', 'energised', 'confident', 'restless', 'anxious', 'frustrated', 'flat', 'discouraged']

const PROMPTS: Record<EntryKind, string> = {
  progress: 'What moved? Be specific — what did you do, and what did it produce?',
  obstacle: 'What happened? Describe it as an observer would: facts first.',
  resistance: 'Where did you notice internal pushback? What were you about to do, and what did the resistance say?',
  insight: 'What did you notice about how you work, think, or respond?',
}

export default function Log({ goal, initialKind }: { goal: Goal; initialKind?: EntryKind }) {
  const [kind, setKind] = useState<EntryKind>(initialKind ?? 'progress')
  const [text, setText] = useState('')
  const [emotion, setEmotion] = useState('')
  const [energy, setEnergy] = useState(3)
  const [milestoneId, setMilestoneId] = useState<string>('')
  const [reached, setReached] = useState(false)
  const [signal, setSignal] = useState('')
  const [correction, setCorrection] = useState('')
  const reframe = useMemo(() => REFRAMES[Math.floor(Math.random() * REFRAMES.length)], [])
  const open = goal.milestones.filter((m) => !m.done)

  function save() {
    addEntry({
      id: uid(),
      goalId: goal.id,
      at: now(),
      kind,
      text: text.trim(),
      emotion,
      energy,
      milestoneId: milestoneId || undefined,
      signal: signal.trim() || undefined,
      correction: correction.trim() || undefined,
    })
    if (reached && milestoneId) toggleMilestone(goal.id, milestoneId)
    if (scanCrisis(text + ' ' + signal)) return go('support')
    go(kind === 'resistance' ? 'identity?examine=1&from=log' : 'feedback')
  }

  return (
    <div className="page">
      <Header title="Log feedback" back="feedback" />
      <div className="step-body">
        <Chips options={KINDS} value={kind} onChange={setKind} />
        <Field label={KINDS.find((k) => k.value === kind)!.label} hint={PROMPTS[kind]} value={text} onChange={setText} rows={4} autoFocus />

        {kind === 'progress' && open.length > 0 && (
          <div className="field">
            <span className="field-label">Toward milestone (optional)</span>
            <select className="input" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
              <option value="">—</option>
              {open.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            {milestoneId && (
              <label className="check">
                <input type="checkbox" checked={reached} onChange={(e) => setReached(e.target.checked)} />
                <span>
                  Signal reached: <span className="muted">{open.find((m) => m.id === milestoneId)?.signal || 'mark complete'}</span>
                </span>
              </label>
            )}
          </div>
        )}

        {kind === 'obstacle' && (
          <div className="reframe">
            <p className="serif italic">{reframe}</p>
            <Field
              label="What is the signal?"
              hint="What does this tell you about the plan, the timing, or the approach?"
              value={signal}
              onChange={setSignal}
              rows={2}
            />
            <Field label="Course correction" hint="What will you adjust as a result?" value={correction} onChange={setCorrection} rows={2} />
          </div>
        )}

        {kind === 'resistance' && (
          <p className="muted note">After saving, you will be taken through a short examination of the belief underneath this resistance.</p>
        )}

        <div className="field">
          <span className="field-label">Emotional state</span>
          <div className="chips">
            {EMOTIONS.map((e) => (
              <button key={e} type="button" className={'chip' + (emotion === e ? ' chip-on' : '')} onClick={() => setEmotion(emotion === e ? '' : e)}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <Slider label="Energy" min={1} max={5} value={energy} onChange={setEnergy} left="Depleted" right="Full" />
      </div>
      <div className="step-nav">
        <Btn kind="quiet" to="feedback">
          Cancel
        </Btn>
        <Btn onClick={save} disabled={!text.trim()}>
          Save
        </Btn>
      </div>
    </div>
  )
}
