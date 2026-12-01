import { currentProximity, setPrimary, useStore } from '../lib/store'
import { go } from '../lib/router'
import { Btn, Header } from '../lib/ui'

export default function Goals() {
  const s = useStore((x) => x)
  const groups = (['active', 'paused', 'achieved', 'released'] as const)
    .map((st) => ({ st, goals: s.goals.filter((g) => g.status === st) }))
    .filter((g) => g.goals.length)

  return (
    <div className="page">
      <Header title="Goals" right={<Btn small to="install">+ New</Btn>} />
      <p className="muted small">Many goals can exist. One is primary — the mechanism steers best toward a single clear target.</p>
      {groups.map(({ st, goals }) => (
        <div key={st}>
          <span className="eyebrow">{st}</span>
          {goals.map((g) => {
            const p = currentProximity(s, g)
            const primary = s.primaryGoalId === g.id
            return (
              <button key={g.id} className={'goal-row' + (primary ? ' goal-primary' : '')} onClick={() => go('goal?id=' + g.id)}>
                <span className="grow">
                  <span className="serif goal-row-title">{g.title}</span>
                  <span className="mini-bar">
                    <span style={{ width: p + '%' }} />
                  </span>
                </span>
                <span className="mono small">{p}</span>
                {primary && <span className="tag">Primary</span>}
                {!primary && g.status === 'active' && (
                  <span
                    className="link small"
                    onClick={(e) => {
                      e.stopPropagation()
                      setPrimary(g.id)
                    }}
                  >
                    Focus
                  </span>
                )}
              </button>
            )
          })}
        </div>
      ))}

      <div className="row gap">
        <Btn kind="ghost" small to="settings">
          Settings
        </Btn>
        <Btn kind="quiet" small to="about">
          About the method
        </Btn>
      </div>
    </div>
  )
}
