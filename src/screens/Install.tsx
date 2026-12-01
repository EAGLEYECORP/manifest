import { useEffect, useState } from 'react'
import { type Goal, getState, now, saveGoal, uid } from '../lib/store'
import { go } from '../lib/router'
import { Btn, Field, Header, Slider, Steps } from '../lib/ui'

const DRAFT = 'manifest.draft'

function blank(): Goal {
  return {
    id: uid(),
    createdAt: now(),
    title: '',
    vision: { see: '', feel: '', hear: '' },
    identity: '',
    limiting: [{ id: uid(), old: '', rewrite: '' }],
    why: '',
    cost: '',
    ifThens: [{ id: uid(), obstacle: '', response: '' }],
    milestones: [{ id: uid(), title: '', signal: '', done: false }],
    intensity: 3,
    status: 'active',
    baseline: 10,
  }
}

const STEPS = ['Target', 'Vision', 'Charge', 'Identity', 'Self-image', 'Obstacles', 'Milestones', 'Calibrate', 'Install']

export default function Install({ editId }: { editId?: string }) {
  const editing = editId ? getState().goals.find((g) => g.id === editId) : undefined
  const [g, setG] = useState<Goal>(() => {
    if (editing) return structuredClone(editing)
    try {
      const d = localStorage.getItem(DRAFT)
      if (d) return JSON.parse(d) as Goal
    } catch {
      /* ignore */
    }
    return blank()
  })
  const [step, setStep] = useState(editing ? 0 : -1)

  useEffect(() => {
    if (editing) return
    try {
      localStorage.setItem(DRAFT, JSON.stringify(g))
    } catch {
      /* ignore */
    }
  }, [g, editing])

  const set = (patch: Partial<Goal>) => setG((x) => ({ ...x, ...patch }))

  const canNext = [
    g.title.trim().length > 3,
    (g.vision.see + g.vision.feel + g.vision.hear).trim().length > 20,
    g.why.trim().length > 5,
    g.identity.trim().length > 5,
    true,
    true,
    g.milestones.some((m) => m.title.trim()),
    true,
    true,
  ][step]

  function install() {
    const clean: Goal = {
      ...g,
      title: g.title.trim(),
      limiting: g.limiting.filter((l) => l.old.trim() || l.rewrite.trim()),
      ifThens: g.ifThens.filter((p) => p.obstacle.trim() && p.response.trim()),
      milestones: g.milestones.filter((m) => m.title.trim()),
    }
    saveGoal(clean)
    try {
      localStorage.removeItem(DRAFT)
    } catch {
      /* ignore */
    }
    go(editing ? 'goal?id=' + g.id : 'installed')
  }

  if (step === -1) {
    return (
      <div className="page">
        <Header title="Install a goal" back="home" />
        <div className="intro">
          <p className="serif lead">
            A goal written as a sentence is a wish. A goal installed is a target the mind can steer toward.
          </p>
          <p className="muted">
            This takes 10–15 minutes. You will define the target in sensory terms, identify who you need to become, surface the beliefs
            that conflict with it, anticipate obstacles, and set feedback points. Answer honestly — the system can only correct against
            what it is told.
          </p>
          <ol className="intro-list">
            {STEPS.map((s, i) => (
              <li key={s}>
                <span className="mono">{String(i + 1).padStart(2, '0')}</span> {s}
              </li>
            ))}
          </ol>
          <p className="field-hint">Progress is saved as you go.</p>
          <Btn full onClick={() => setStep(0)}>
            Begin
          </Btn>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <Header title={editing ? 'Edit goal' : 'Install'} back={editing ? 'goal?id=' + g.id : 'home'} />
      <Steps total={STEPS.length} at={step} />
      <div className="step-label eyebrow">
        {String(step + 1).padStart(2, '0')} · {STEPS[step]}
      </div>

      <div className="step-body" key={step}>
        {step === 0 && (
          <>
            <h2 className="serif q">What is the target?</h2>
            <p className="muted">
              State it as an outcome you can verify, not an activity. “Run a sub-25 minute 5K” — not “run more.”
            </p>
            <Field label="Goal" value={g.title} onChange={(title) => set({ title })} single autoFocus placeholder="I have…" />
            <label className="field">
              <span className="field-label">Target date (optional)</span>
              <input
                type="date"
                className="input"
                value={g.targetDate ?? ''}
                onChange={(e) => set({ targetDate: e.target.value || undefined })}
              />
            </label>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="serif q">Describe the moment it is real.</h2>
            <p className="muted">
              The nervous system responds to vivid, specific imagery. Write in present tense, as if it is already true. Concrete details
              beat adjectives.
            </p>
            <Field
              label="What do you see?"
              value={g.vision.see}
              onChange={(see) => set({ vision: { ...g.vision, see } })}
              placeholder="Where are you? What is in front of you? Who is there?"
            />
            <Field
              label="What do you feel?"
              value={g.vision.feel}
              onChange={(feel) => set({ vision: { ...g.vision, feel } })}
              placeholder="In your body — posture, breath, weight. Then emotionally."
            />
            <Field
              label="What do you hear?"
              value={g.vision.hear}
              onChange={(hear) => set({ vision: { ...g.vision, hear } })}
              placeholder="What is being said — by others, or by you to yourself?"
            />
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="serif q">Why does this matter?</h2>
            <p className="muted">
              Emotional charge is fuel. Go past the first answer — ask “and why does that matter?” two or three times until it lands.
            </p>
            <Field label="The real why" value={g.why} onChange={(why) => set({ why })} rows={4} />
            <Field
              label="What does staying where you are cost?"
              hint="Shown only at higher intensity. Tension needs both a pull and a push."
              value={g.cost}
              onChange={(cost) => set({ cost })}
              placeholder="In a year, if nothing changes…"
            />
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="serif q">Who do you need to become?</h2>
            <p className="muted">
              Behaviour that contradicts self-image does not last. Describe the person for whom this goal is simply normal — their habits,
              standards, what they do without deliberation.
            </p>
            <Field
              label="I am someone who…"
              value={g.identity}
              onChange={(identity) => set({ identity })}
              placeholder="…trains four mornings a week regardless of mood."
              rows={3}
            />
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="serif q">What does your current self-image say?</h2>
            <p className="muted">
              Listen for the quiet objections. “I’m not the kind of person who…”, “People like me don’t…”, “I always…”. Write each one
              down, then rewrite it as a statement that is believable and true-in-direction — not a fantasy.
            </p>
            {g.limiting.map((l, i) => (
              <div className="pair" key={l.id}>
                <Field
                  label={`Old statement ${i + 1}`}
                  value={l.old}
                  onChange={(old) => set({ limiting: g.limiting.map((x) => (x.id === l.id ? { ...x, old } : x)) })}
                  placeholder="I’m not disciplined."
                  rows={2}
                />
                <Field
                  label="Rewrite"
                  value={l.rewrite}
                  onChange={(rewrite) => set({ limiting: g.limiting.map((x) => (x.id === l.id ? { ...x, rewrite } : x)) })}
                  placeholder="I keep small promises to myself, and I’m building on that."
                  rows={2}
                />
                {g.limiting.length > 1 && (
                  <button className="link danger" onClick={() => set({ limiting: g.limiting.filter((x) => x.id !== l.id) })}>
                    Remove
                  </button>
                )}
              </div>
            ))}
            <Btn kind="ghost" small onClick={() => set({ limiting: [...g.limiting, { id: uid(), old: '', rewrite: '' }] })}>
              + Another statement
            </Btn>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="serif q">What will get in the way?</h2>
            <p className="muted">
              Visualising success alone can lower effort. Contrasting it with the real obstacle — and deciding your response in advance —
              is what converts the vision into action.
            </p>
            {g.ifThens.map((p, i) => (
              <div className="pair" key={p.id}>
                <Field
                  label={`If… (obstacle ${i + 1})`}
                  value={p.obstacle}
                  onChange={(obstacle) => set({ ifThens: g.ifThens.map((x) => (x.id === p.id ? { ...x, obstacle } : x)) })}
                  placeholder="I get home tired and want to skip"
                  rows={2}
                />
                <Field
                  label="…then I will"
                  value={p.response}
                  onChange={(response) => set({ ifThens: g.ifThens.map((x) => (x.id === p.id ? { ...x, response } : x)) })}
                  placeholder="put my shoes on and do ten minutes only"
                  rows={2}
                />
                {g.ifThens.length > 1 && (
                  <button className="link danger" onClick={() => set({ ifThens: g.ifThens.filter((x) => x.id !== p.id) })}>
                    Remove
                  </button>
                )}
              </div>
            ))}
            <Btn kind="ghost" small onClick={() => set({ ifThens: [...g.ifThens, { id: uid(), obstacle: '', response: '' }] })}>
              + Another obstacle
            </Btn>
          </>
        )}

        {step === 6 && (
          <>
            <h2 className="serif q">Where are the feedback points?</h2>
            <p className="muted">
              A milestone is not a task. It is a state that tells the system it is on course. For each, name the observable signal — how
              you will know, without debate, that it is reached.
            </p>
            {g.milestones.map((m, i) => (
              <div className="pair" key={m.id}>
                <Field
                  label={`Milestone ${i + 1}`}
                  value={m.title}
                  onChange={(title) => set({ milestones: g.milestones.map((x) => (x.id === m.id ? { ...x, title } : x)) })}
                  single
                  placeholder="Running 3× a week consistently"
                />
                <Field
                  label="Signal"
                  value={m.signal}
                  onChange={(signal) => set({ milestones: g.milestones.map((x) => (x.id === m.id ? { ...x, signal } : x)) })}
                  single
                  placeholder="12 runs logged in 4 weeks"
                />
                {g.milestones.length > 1 && (
                  <button className="link danger" onClick={() => set({ milestones: g.milestones.filter((x) => x.id !== m.id) })}>
                    Remove
                  </button>
                )}
              </div>
            ))}
            <Btn
              kind="ghost"
              small
              onClick={() => set({ milestones: [...g.milestones, { id: uid(), title: '', signal: '', done: false }] })}
            >
              + Another milestone
            </Btn>
          </>
        )}

        {step === 7 && (
          <>
            <h2 className="serif q">Take an honest first reading.</h2>
            <p className="muted">
              How close is current reality to the target, today? This is the baseline the gap is measured from. Under-reading is more
              useful than over-reading.
            </p>
            <Slider
              label="Proximity to target"
              value={g.baseline}
              onChange={(baseline) => set({ baseline })}
              left="Nowhere near"
              right="It is reality"
            />
            <Slider
              label="Intensity"
              min={1}
              max={5}
              value={g.intensity}
              onChange={(intensity) => set({ intensity })}
              left="Quiet, steady"
              right="Maximum charge"
              format={(v) => ['', 'Quiet', 'Steady', 'Focused', 'Charged', 'Maximum'][v]}
            />
            <p className="field-hint">Intensity controls how forcefully the target and its cost are presented to you. Adjustable any time.</p>
          </>
        )}

        {step === 8 && (
          <>
            <h2 className="serif q">Confirm the installation.</h2>
            <div className="summary">
              <div>
                <span className="eyebrow">Target</span>
                <p className="serif big">{g.title}</p>
              </div>
              <div>
                <span className="eyebrow">Vision</span>
                <p>{[g.vision.see, g.vision.feel, g.vision.hear].filter(Boolean).join(' ')}</p>
              </div>
              <div>
                <span className="eyebrow">Identity</span>
                <p className="serif">{g.identity}</p>
              </div>
              <div>
                <span className="eyebrow">Why</span>
                <p>{g.why}</p>
              </div>
              <div>
                <span className="eyebrow">Milestones</span>
                <ul className="plain">
                  {g.milestones
                    .filter((m) => m.title.trim())
                    .map((m) => (
                      <li key={m.id}>
                        {m.title}
                        {m.signal && <span className="muted"> — {m.signal}</span>}
                      </li>
                    ))}
                </ul>
              </div>
              <div>
                <span className="eyebrow">Baseline</span>
                <p className="mono">{g.baseline} / 100</p>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="step-nav">
        <Btn kind="quiet" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
          Back
        </Btn>
        {step < STEPS.length - 1 ? (
          <Btn onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
            Continue
          </Btn>
        ) : (
          <Btn onClick={install}>{editing ? 'Save changes' : 'Install goal'}</Btn>
        )}
      </div>
    </div>
  )
}
