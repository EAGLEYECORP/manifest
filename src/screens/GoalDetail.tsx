import { useState } from 'react'
import {
  type Goal,
  type GoalStatus,
  currentProximity,
  deleteGoal,
  setPrimary,
  toggleMilestone,
  uid,
  updateGoal,
  useStore,
} from '../lib/store'
import { go } from '../lib/router'
import { Btn, Card, Chips, Field, Header, Slider, TensionBar } from '../lib/ui'

type Tab = 'vision' | 'milestones' | 'plans' | 'tension'

export default function GoalDetail({ goal, tab: initial }: { goal: Goal; tab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial ?? 'vision')
  const prox = useStore((s) => currentProximity(s, goal))
  const primaryId = useStore((s) => s.primaryGoalId)
  const [ms, setMs] = useState({ title: '', signal: '' })
  const [plan, setPlan] = useState({ obstacle: '', response: '' })
  const [horizon, setHorizon] = useState('')

  return (
    <div className="page">
      <Header title="Goal" back="goals" right={<button className="link" onClick={() => go('install?id=' + goal.id)}>Edit</button>} />
      <h1 className="serif hero-title">{goal.title}</h1>
      {goal.targetDate && <p className="field-hint mono">Target date · {goal.targetDate}</p>}
      <TensionBar proximity={prox} baseline={goal.baseline} intensity={goal.intensity} />
      {primaryId !== goal.id && goal.status === 'active' && (
        <Btn kind="ghost" small onClick={() => setPrimary(goal.id)}>
          Make primary
        </Btn>
      )}

      <Chips
        options={[
          { value: 'vision', label: 'Vision' },
          { value: 'milestones', label: 'Milestones' },
          { value: 'plans', label: 'If-then' },
          { value: 'tension', label: 'Tension' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'vision' && (
        <>
          <Card label="Sensory target">
            <div className="vision">
              {goal.vision.see && <p>{goal.vision.see}</p>}
              {goal.vision.feel && <p>{goal.vision.feel}</p>}
              {goal.vision.hear && <p>{goal.vision.hear}</p>}
            </div>
          </Card>
          <Card label="Identity">
            <p className="serif big">{goal.identity}</p>
          </Card>
          <Card label="Why">
            <p>{goal.why}</p>
          </Card>
          {goal.cost && (
            <Card label="Cost of staying">
              <p>{goal.cost}</p>
            </Card>
          )}
        </>
      )}

      {tab === 'milestones' && (
        <>
          <ul className="milestones">
            {goal.milestones.map((m) => (
              <li key={m.id} className={m.done ? 'ms-done' : ''}>
                <label className="check">
                  <input type="checkbox" checked={m.done} onChange={() => toggleMilestone(goal.id, m.id)} />
                  <span>
                    <span className="ms-title">{m.title}</span>
                    {m.signal && <span className="field-hint block">Signal: {m.signal}</span>}
                  </span>
                </label>
                <button
                  className="link danger"
                  onClick={() => updateGoal(goal.id, { milestones: goal.milestones.filter((x) => x.id !== m.id) })}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <Card label="Add milestone">
            <Field label="Milestone" single value={ms.title} onChange={(title) => setMs({ ...ms, title })} />
            <Field label="Observable signal" single value={ms.signal} onChange={(signal) => setMs({ ...ms, signal })} />
            <Btn
              small
              disabled={!ms.title.trim()}
              onClick={() => {
                updateGoal(goal.id, { milestones: [...goal.milestones, { id: uid(), ...ms, done: false }] })
                setMs({ title: '', signal: '' })
              }}
            >
              Add
            </Btn>
          </Card>
        </>
      )}

      {tab === 'plans' && (
        <>
          <p className="muted">
            Pre-decided responses to predictable obstacles. When the situation arises, the decision is already made.
          </p>
          {goal.ifThens.map((p) => (
            <Card key={p.id}>
              <p>
                <span className="eyebrow">If </span>
                {p.obstacle}
              </p>
              <p>
                <span className="eyebrow">Then </span>
                {p.response}
              </p>
              <button className="link danger" onClick={() => updateGoal(goal.id, { ifThens: goal.ifThens.filter((x) => x.id !== p.id) })}>
                Remove
              </button>
            </Card>
          ))}
          <Card label="New if-then">
            <Field label="If…" value={plan.obstacle} onChange={(obstacle) => setPlan({ ...plan, obstacle })} rows={2} />
            <Field label="…then I will" value={plan.response} onChange={(response) => setPlan({ ...plan, response })} rows={2} />
            <Btn
              small
              disabled={!plan.obstacle.trim() || !plan.response.trim()}
              onClick={() => {
                updateGoal(goal.id, { ifThens: [...goal.ifThens, { id: uid(), ...plan }] })
                setPlan({ obstacle: '', response: '' })
              }}
            >
              Add
            </Btn>
          </Card>
        </>
      )}

      {tab === 'tension' && (
        <>
          <Card label="Intensity">
            <Slider
              label="Emotional charge"
              min={1}
              max={5}
              value={goal.intensity}
              onChange={(intensity) => updateGoal(goal.id, { intensity })}
              left="Quiet"
              right="Maximum"
              format={(v) => ['', 'Quiet', 'Steady', 'Focused', 'Charged', 'Maximum'][v]}
            />
            <p className="field-hint">
              Higher intensity shows the why and the cost of staying during alignment and strengthens visual tension. Lower it when
              energy is depleted; raise it when drive goes slack.
            </p>
          </Card>
          <Card label="Extend the horizon">
            <p className="muted small">
              A target that is reached stops pulling. Before you arrive, write what the next level looks like — so the mechanism always
              has somewhere to go.
            </p>
            <Field label="Beyond this goal, the next target is…" value={horizon} onChange={setHorizon} rows={2} />
            <Btn
              small
              disabled={!horizon.trim()}
              onClick={() => {
                updateGoal(goal.id, {
                  milestones: [...goal.milestones, { id: uid(), title: 'Next horizon: ' + horizon.trim(), signal: '', done: false }],
                })
                setHorizon('')
              }}
            >
              Add as horizon milestone
            </Btn>
          </Card>
          <Card label="Status">
            <Chips<GoalStatus>
              options={[
                { value: 'active', label: 'Active' },
                { value: 'paused', label: 'Paused' },
                { value: 'achieved', label: 'Achieved' },
                { value: 'released', label: 'Released' },
              ]}
              value={goal.status}
              onChange={(status) => updateGoal(goal.id, { status })}
            />
            <p className="field-hint">“Released” is a deliberate decision to stop pursuing — not a failure. It frees attention.</p>
          </Card>
          <Btn
            kind="danger"
            small
            onClick={() => {
              if (confirm('Delete this goal and all its data? This cannot be undone.')) {
                deleteGoal(goal.id)
                go('goals')
              }
            }}
          >
            Delete goal
          </Btn>
        </>
      )}
    </div>
  )
}
