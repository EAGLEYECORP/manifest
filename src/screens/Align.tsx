import { useEffect, useMemo, useState } from 'react'
import {
  type ActionResult,
  type Goal,
  alignmentsFor,
  currentProximity,
  dayKey,
  now,
  saveAlignment,
  todaysAlignment,
  uid,
  useStore,
} from '../lib/store'
import { missRate, shrink, suggestAction } from '../lib/coach'
import { go } from '../lib/router'
import { Btn, Chips, Field, Header, Slider, Steps, TensionBar } from '../lib/ui'

const HOLD = 30

export default function Align({ goal }: { goal: Goal }) {
  const al = useStore((s) => alignmentsFor(s, goal.id))
  const today = useStore((s) => todaysAlignment(s, goal.id))
  const identities = useStore((s) => s.identities.filter((i) => !i.goalId || i.goalId === goal.id))
  const lastProx = useStore((s) => currentProximity(s, goal))

  const prev = [...al].reverse().find((a) => a.date !== dayKey())
  const needsResult = !!prev && !prev.result && !!prev.action.trim()

  const steps = useMemo(() => [...(needsResult ? ['Review'] : []), 'Vision', 'Reality', 'Correction', 'Identity'], [needsResult])
  const [step, setStep] = useState(0)
  const [done, setDone] = useState(false)

  const [result, setResult] = useState<ActionResult | undefined>()
  const [proximity, setProximity] = useState(today?.proximity ?? lastProx)
  const [reality, setReality] = useState(today?.reality ?? '')
  const [action, setAction] = useState(today?.action ?? '')
  const [identity, setIdentity] = useState(
    today?.identity ?? identities[Math.floor(Math.random() * Math.max(1, identities.length))]?.text ?? goal.identity,
  )
  const [confidence, setConfidence] = useState(today?.confidence ?? 8)
  const [held, setHeld] = useState(0)
  const [holding, setHolding] = useState(false)

  useEffect(() => {
    if (!holding) return
    if (held >= HOLD) {
      setHolding(false)
      return
    }
    const t = setTimeout(() => setHeld((h) => h + 1), 1000)
    return () => clearTimeout(t)
  }, [holding, held])

  const name = steps[step]
  const delta = proximity - lastProx
  const suggestion = suggestAction(goal)
  const misses = missRate(al) + (result === 'missed' ? 0.2 : 0)
  const needsShrink = confidence < 7 || misses >= 0.5
  const msPct = goal.milestones.length >= 2 ? Math.round((goal.milestones.filter((m) => m.done).length / goal.milestones.length) * 100) : null

  function finish() {
    saveAlignment(
      {
        id: today?.id ?? uid(),
        goalId: goal.id,
        date: dayKey(),
        at: now(),
        proximity,
        reality: reality.trim(),
        action: action.trim(),
        identity: identity.trim() || undefined,
        visualized: held >= HOLD || held >= 10,
        confidence,
        result: today?.result,
      },
      needsResult && result && prev ? { id: prev.id, result } : undefined,
    )
    setDone(true)
  }

  if (done) {
    return (
      <div className="page center-page">
        <div className="done">
          <div className="done-mark" aria-hidden>
            ◎
          </div>
          <h2 className="serif">Aligned.</h2>
          <TensionBar proximity={proximity} baseline={goal.baseline} intensity={goal.intensity} />
          <div className="done-action">
            <span className="eyebrow">Today’s correction</span>
            <p className="serif big">{action || '—'}</p>
          </div>
          {identity && <p className="muted italic">I am becoming the kind of person who {identity.replace(/^i am (someone|the kind of person) who\s*/i, '')}</p>}
          <Btn full to="home">
            Done
          </Btn>
        </div>
      </div>
    )
  }

  const canNext =
    name === 'Review' ? !!result : name === 'Reality' ? reality.trim().length > 0 : name === 'Correction' ? action.trim().length > 0 : true

  return (
    <div className="page">
      <Header title="Daily alignment" back="home" right={<span className="mono muted small">~3 min</span>} />
      <Steps total={steps.length} at={step} />

      <div className="step-body" key={name}>
        {name === 'Review' && prev && (
          <>
            <span className="eyebrow">Last correction · {prev.date}</span>
            <p className="serif big">{prev.action}</p>
            <h2 className="serif q">Did it execute?</h2>
            <Chips
              options={[
                { value: 'done', label: 'Done' },
                { value: 'partial', label: 'Partly' },
                { value: 'missed', label: 'Missed' },
              ]}
              value={result}
              onChange={setResult}
            />
            {result === 'missed' && (
              <p className="muted note">
                Noted, without judgement. A missed action is usually too large or poorly timed. Size today’s smaller.
              </p>
            )}
          </>
        )}

        {name === 'Vision' && (
          <>
            <span className="eyebrow">Reconnect with the target</span>
            <h2 className="serif q">{goal.title}</h2>
            <div className={'vision intensity-' + goal.intensity}>
              {goal.vision.see && <p>{goal.vision.see}</p>}
              {goal.vision.feel && <p>{goal.vision.feel}</p>}
              {goal.vision.hear && <p>{goal.vision.hear}</p>}
            </div>
            {goal.intensity >= 3 && goal.why && (
              <p className="muted">
                <span className="eyebrow">Why · </span>
                {goal.why}
              </p>
            )}
            {goal.intensity >= 4 && goal.cost && (
              <p className="cost">
                <span className="eyebrow">If nothing changes · </span>
                {goal.cost}
              </p>
            )}
            <div className="hold">
              <div className="hold-ring" style={{ ['--p' as string]: String(held / HOLD) }}>
                <span className="mono">{HOLD - held}s</span>
              </div>
              <p className="field-hint">
                {held >= HOLD
                  ? 'Image held. Continue.'
                  : holding
                    ? 'Close your eyes. Step into the scene. Make it first-person.'
                    : 'Hold the image for thirty seconds, in the first person.'}
              </p>
              {!holding && held < HOLD && (
                <Btn kind="ghost" small onClick={() => setHolding(true)}>
                  {held ? 'Resume' : 'Start'}
                </Btn>
              )}
            </div>
          </>
        )}

        {name === 'Reality' && (
          <>
            <span className="eyebrow">Honest gap assessment</span>
            <h2 className="serif q">Where is current reality?</h2>
            <TensionBar proximity={proximity} baseline={goal.baseline} intensity={goal.intensity} />
            <Slider
              label="Proximity"
              value={proximity}
              onChange={setProximity}
              format={(v) => `${v}${delta ? ` (${delta > 0 ? '+' : ''}${v - lastProx})` : ''}`}
            />
            <Field
              label="One concrete fact about today’s reality"
              hint="A number, something done, something not done. Facts, not feelings."
              value={reality}
              onChange={setReality}
              rows={2}
            />
            {Math.abs(delta) >= 15 && (
              <p className="muted note">That is a large move. Make sure it traces to something observable.</p>
            )}
            {msPct !== null && Math.abs(proximity - msPct) >= 35 && (
              <p className="muted note">
                Calibration check: {msPct}% of milestones are complete. A reading of {proximity} is{' '}
                {proximity > msPct ? 'well ahead of' : 'well behind'} that evidence.
              </p>
            )}
          </>
        )}

        {name === 'Correction' && (
          <>
            <span className="eyebrow">One small correction</span>
            <h2 className="serif q">What single action closes the gap a little today?</h2>
            <p className="muted">Small enough that you will certainly do it. The direction matters more than the size.</p>
            <Field label="Today I will" value={action} onChange={setAction} rows={2} autoFocus />
            {suggestion && !action && (
              <button className="link" onClick={() => setAction(suggestion)}>
                Use: {suggestion}
              </button>
            )}
            <Slider
              label="How certain are you that this will happen?"
              min={1}
              max={10}
              value={confidence}
              onChange={setConfidence}
              left="Unlikely"
              right="Certain"
              format={(v) => `${v}/10`}
            />
            {needsShrink && action.trim() && (
              <div className="note">
                <p>
                  <strong className="accent">Sizing guard.</strong>{' '}
                  {confidence < 7
                    ? 'Below 7/10 usually means the action is too big or badly timed.'
                    : 'Recent corrections have been missed — that is a sizing signal.'}{' '}
                  Shrink it until it would survive your worst day.
                </p>
                <button
                  className="link"
                  onClick={() => {
                    setAction(shrink(action))
                    setConfidence(9)
                  }}
                >
                  Shrink: {shrink(action)}
                </button>
              </div>
            )}
            {goal.ifThens.length > 0 && (
              <div className="ifthens">
                <span className="eyebrow">Your pre-decided responses</span>
                {goal.ifThens.map((p) => (
                  <p key={p.id} className="small">
                    <span className="muted">If</span> {p.obstacle} <span className="muted">→</span> {p.response}
                  </p>
                ))}
              </div>
            )}
          </>
        )}

        {name === 'Identity' && (
          <>
            <span className="eyebrow">Identity reinforcement · optional</span>
            <h2 className="serif q">I am becoming the kind of person who…</h2>
            <Field label="Statement" value={identity} onChange={setIdentity} rows={3} />
            <p className="field-hint">Read it once, slowly. Notice whether any part of you objects — that objection is worth examining later.</p>
          </>
        )}
      </div>

      <div className="step-nav">
        <Btn kind="quiet" onClick={() => (step === 0 ? go('home') : setStep(step - 1))}>
          Back
        </Btn>
        {step < steps.length - 1 ? (
          <Btn onClick={() => setStep(step + 1)} disabled={!canNext}>
            {name === 'Vision' && held < HOLD ? 'Skip hold' : 'Continue'}
          </Btn>
        ) : (
          <Btn onClick={finish}>Complete</Btn>
        )}
      </div>
    </div>
  )
}
