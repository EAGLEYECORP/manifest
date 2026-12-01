import { type Goal, entriesFor, updateGoal, useStore } from '../lib/store'
import { assessWellbeing } from '../lib/coach'
import { go } from '../lib/router'
import { Btn, Card, Header } from '../lib/ui'

export default function Support({ goal }: { goal?: Goal }) {
  const entries = useStore((s) => (goal ? entriesFor(s, goal.id) : []))
  const wb = assessWellbeing(entries)

  return (
    <div className="page">
      <Header title="Support" back="home" />
      <h2 className="serif q">Strain is a signal too.</h2>
      <p className="muted">
        Manifest is built on productive tension — a pull toward something you want. When it turns into dread, exhaustion or hopelessness,
        the right correction is to reduce load, not to push harder. Manifest is not a substitute for a professional.
      </p>

      <Card label="If you are in crisis" className={wb.level === 'crisis' ? 'support' : ''}>
        <p className="small">
          If you are thinking about harming yourself or feel unable to stay safe, contact emergency services now (911 in the US, 999 in the
          UK, 112 in the EU), or a crisis line:
        </p>
        <ul className="plain small">
          <li>US: call or text 988 (Suicide &amp; Crisis Lifeline)</li>
          <li>UK &amp; Ireland: Samaritans, 116 123</li>
          <li>Canada: call or text 988</li>
          <li>Australia: Lifeline, 13 11 14</li>
          <li>
            Elsewhere: <a href="https://findahelpline.com" target="_blank" rel="noreferrer">findahelpline.com</a>
          </li>
        </ul>
        <p className="small muted">Telling one person you trust how you are actually doing also counts.</p>
      </Card>

      {goal && (
        <Card label="Lower the load">
          <p className="small muted">Each of these is reversible. Rest is part of the mechanism, not a break from it.</p>
          <div className="row gap wrap">
            <Btn small kind="ghost" disabled={goal.intensity === 1} onClick={() => updateGoal(goal.id, { intensity: 1 })}>
              Set intensity to quiet
            </Btn>
            <Btn
              small
              kind="ghost"
              onClick={() => {
                updateGoal(goal.id, { status: 'paused' })
                go('home')
              }}
            >
              Pause this goal
            </Btn>
          </div>
          <p className="field-hint">
            For the next few days, make the daily correction about recovery: sleep, a walk, a conversation. That is still steering.
          </p>
        </Card>
      )}
    </div>
  )
}
