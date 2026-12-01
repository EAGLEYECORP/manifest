import { useState } from 'react'
import { type Goal, addEvidence, addIdentity, deleteIdentity, entriesFor, getState, now, uid, useStore } from '../lib/store'
import { go } from '../lib/router'
import { Btn, Card, Field, Header, Steps, fmtDate } from '../lib/ui'

export default function Identity({ goal, examine }: { goal?: Goal; examine: boolean }) {
  const ids = useStore((s) => s.identities)
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [evFor, setEvFor] = useState<string | null>(null)
  const [ev, setEv] = useState('')

  if (examine) return <Examine goal={goal} />

  return (
    <div className="page">
      <Header title="Self-image" right={<Btn small kind="ghost" to="identity?examine=1">Examine</Btn>} />
      <p className="muted">
        Identity changes through evidence, not repetition. Each statement below collects proof — small, real instances of you acting as
        that person. The more proof, the less the statement needs defending.
      </p>

      {ids.map((i) => (
        <Card key={i.id} className="identity">
          <p className="serif big">{i.text}</p>
          {i.replaces && (
            <p className="field-hint">
              Replaces: <s>{i.replaces}</s>
            </p>
          )}
          <div className="row-between">
            <span className="field-hint">
              {i.evidence.length} piece{i.evidence.length === 1 ? '' : 's'} of evidence
            </span>
            <span className="row gap">
              <button className="link" onClick={() => setEvFor(evFor === i.id ? null : i.id)}>
                + Evidence
              </button>
              <button className="link danger" onClick={() => confirm('Remove this statement?') && deleteIdentity(i.id)}>
                Remove
              </button>
            </span>
          </div>
          {evFor === i.id && (
            <div className="inline-form">
              <Field label="When did you act as this person?" value={ev} onChange={setEv} rows={2} autoFocus />
              <Btn
                small
                disabled={!ev.trim()}
                onClick={() => {
                  addEvidence(i.id, ev.trim())
                  setEv('')
                  setEvFor(null)
                }}
              >
                Add
              </Btn>
            </div>
          )}
          {i.evidence.length > 0 && (
            <ul className="evidence">
              {[...i.evidence].reverse().slice(0, 3).map((e) => (
                <li key={e.id}>
                  <span className="mono field-hint">{fmtDate(e.at)}</span> {e.text}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}

      {adding ? (
        <Card>
          <Field label="I am someone who…" value={text} onChange={setText} rows={2} autoFocus />
          <div className="row gap">
            <Btn
              small
              disabled={!text.trim()}
              onClick={() => {
                addIdentity({ id: uid(), goalId: goal?.id, createdAt: now(), text: text.trim(), evidence: [] })
                setText('')
                setAdding(false)
              }}
            >
              Save
            </Btn>
            <Btn small kind="quiet" onClick={() => setAdding(false)}>
              Cancel
            </Btn>
          </div>
        </Card>
      ) : (
        <Btn kind="ghost" full onClick={() => setAdding(true)}>
          + New identity statement
        </Btn>
      )}
    </div>
  )
}

const STEPS = ['Resistance', 'Belief', 'Origin', 'Test', 'Rewrite']

function Examine({ goal }: { goal?: Goal }) {
  const lastRes = goal ? entriesFor(getState(), goal.id).find((e) => e.kind === 'resistance') : undefined
  const fresh = lastRes && Date.now() - new Date(lastRes.at).getTime() < 10 * 60000
  const [step, setStep] = useState(0)
  const [r, setR] = useState(fresh ? lastRes!.text : '')
  const [belief, setBelief] = useState('')
  const [origin, setOrigin] = useState('')
  const [counter, setCounter] = useState('')
  const [rewrite, setRewrite] = useState('')

  const vals = [r, belief, origin, counter, rewrite]

  function save() {
    addIdentity({
      id: uid(),
      goalId: goal?.id,
      createdAt: now(),
      text: rewrite.trim(),
      replaces: belief.trim() || undefined,
      evidence: counter.trim() ? [{ id: uid(), at: now(), text: counter.trim() }] : [],
    })
    go('identity')
  }

  return (
    <div className="page">
      <Header title="Examine resistance" back="identity" />
      <Steps total={STEPS.length} at={step} />
      <div className="step-body" key={step}>
        {step === 0 && (
          <>
            <h2 className="serif q">What are you resisting?</h2>
            <p className="muted">Name the action you are avoiding and what the resistance feels like.</p>
            <Field label="Resistance" value={r} onChange={setR} rows={3} autoFocus />
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="serif q">If the resistance could speak, what would it say about you?</h2>
            <p className="muted">
              Complete the sentence honestly: “I’m not the kind of person who…”, “Someone like me can’t…”, “If I try and fail, it proves…”.
            </p>
            <Field label="The belief underneath" value={belief} onChange={setBelief} rows={3} autoFocus />
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="serif q">When was this belief formed?</h2>
            <p className="muted">
              Most self-image statements were written by a younger version of you, from limited evidence. Where did this one come from?
            </p>
            <Field label="Origin" value={origin} onChange={setOrigin} rows={3} autoFocus />
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="serif q">Is it still accurate?</h2>
            <blockquote className="quote">{belief || 'Your belief'}</blockquote>
            <p className="muted">Find one piece of evidence — however small — that contradicts it. A time you did the thing anyway.</p>
            <Field label="Counter-evidence" value={counter} onChange={setCounter} rows={3} autoFocus />
          </>
        )}
        {step === 4 && (
          <>
            <h2 className="serif q">Write the updated statement.</h2>
            <p className="muted">
              Not a fantasy — a statement your counter-evidence supports. It will be saved to your self-image with that evidence attached.
            </p>
            {belief && (
              <p className="field-hint">
                Replacing: <s>{belief}</s>
              </p>
            )}
            <Field label="I am someone who…" value={rewrite} onChange={setRewrite} rows={3} autoFocus />
          </>
        )}
      </div>
      <div className="step-nav">
        <Btn kind="quiet" onClick={() => (step === 0 ? go('identity') : setStep(step - 1))}>
          Back
        </Btn>
        {step < STEPS.length - 1 ? (
          <Btn onClick={() => setStep(step + 1)} disabled={!vals[step].trim() && step !== 2}>
            Continue
          </Btn>
        ) : (
          <Btn onClick={save} disabled={!rewrite.trim()}>
            Save to self-image
          </Btn>
        )}
      </div>
    </div>
  )
}
