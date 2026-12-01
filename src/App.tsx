import type { ReactNode } from 'react'
import { type EntryKind, getState, primaryGoal, useStore } from './lib/store'
import { go, useRoute } from './lib/router'
import { Btn, Header, TensionBar } from './lib/ui'
import Home from './screens/Home'
import Install from './screens/Install'
import Align from './screens/Align'
import Log from './screens/Log'
import Feedback from './screens/Feedback'
import Identity from './screens/Identity'
import Goals from './screens/Goals'
import GoalDetail from './screens/GoalDetail'
import Review from './screens/Review'
import Coach from './screens/Coach'
import Settings from './screens/Settings'
import Support from './screens/Support'

const NAV = [
  { to: 'home', label: 'Today', icon: '◎' },
  { to: 'coach', label: 'Coach', icon: '“' },
  { to: 'feedback', label: 'Feedback', icon: '∿' },
  { to: 'identity', label: 'Self-image', icon: '◇' },
  { to: 'goals', label: 'Goals', icon: '≡' },
]

const FOCUS = new Set(['install', 'align', 'installed', 'log', 'review'])

export default function App() {
  const { path, params } = useRoute()
  const primary = useStore(primaryGoal)
  const goals = useStore((s) => s.goals)
  const byId = params.get('id') ? goals.find((g) => g.id === params.get('id')) : undefined
  const goal = byId ?? primary

  let screen
  const needGoal = (el: (g: NonNullable<typeof goal>) => ReactNode) =>
    goal ? el(goal) : <Home goal={undefined} />

  switch (path) {
    case 'install':
      screen = <Install key={params.get('id') ?? 'new'} editId={params.get('id') ?? undefined} />
      break
    case 'installed':
      screen = <Installed />
      break
    case 'align':
      screen = needGoal((g) => <Align key={g.id} goal={g} />)
      break
    case 'log':
      screen = needGoal((g) => <Log goal={g} initialKind={(params.get('kind') as EntryKind) ?? undefined} />)
      break
    case 'feedback':
      screen = needGoal((g) => <Feedback goal={g} />)
      break
    case 'identity':
      screen = <Identity goal={goal} examine={params.get('examine') === '1'} key={params.get('examine') ?? 'list'} />
      break
    case 'goals':
      screen = <Goals />
      break
    case 'goal':
      screen = needGoal((g) => <GoalDetail key={g.id + params.get('tab')} goal={g} tab={(params.get('tab') as never) ?? undefined} />)
      break
    case 'review':
      screen = needGoal((g) => <Review goal={g} />)
      break
    case 'coach':
      screen = needGoal((g) => <Coach key={g.id} goal={g} />)
      break
    case 'settings':
      screen = <Settings />
      break
    case 'support':
      screen = <Support goal={goal} />
      break
    case 'about':
      screen = <About />
      break
    default:
      screen = <Home goal={primary} />
  }

  const showNav = !FOCUS.has(path) && params.get('examine') !== '1' && goals.length > 0
  const active = path === 'goal' || path === 'settings' ? 'goals' : path

  return (
    <div className="app">
      <main className={showNav ? 'with-nav' : ''}>{screen}</main>
      {showNav && (
        <nav className="nav">
          {NAV.map((n) => (
            <button key={n.to} className={'nav-item' + (active === n.to ? ' nav-on' : '')} onClick={() => go(n.to)}>
              <span className="nav-icon">{n.icon}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

function Installed() {
  const g = primaryGoal(getState())
  const last = [...getState().goals].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const goal = last ?? g
  if (!goal) return null
  return (
    <div className="page center-page">
      <div className="done">
        <div className="done-mark installing" aria-hidden>
          ◎
        </div>
        <span className="eyebrow">Target installed</span>
        <h2 className="serif">{goal.title}</h2>
        <TensionBar proximity={goal.baseline} baseline={goal.baseline} intensity={goal.intensity} />
        <p className="muted">
          The target is set and the baseline recorded. From here, the work is simple: check in daily, report reality honestly, make one
          small correction. Your mind does the steering.
        </p>
        <Btn full to="align">
          Run first alignment
        </Btn>
        <Btn full kind="quiet" to="home">
          Later
        </Btn>
      </div>
    </div>
  )
}

function About() {
  return (
    <div className="page prose">
      <Header title="The method" back="goals" />
      <p className="serif lead">The mind behaves like a goal-seeking servo-mechanism: give it a target and honest feedback, and it steers.</p>
      <h3>Target</h3>
      <p>
        Specific and sensory, so the nervous system can rehearse it. Vague targets produce vague behaviour.
      </p>
      <h3>Self-image</h3>
      <p>
        People rarely sustain behaviour that contradicts who they believe they are. Installation surfaces the conflicting beliefs; the
        Self-image section collects evidence for the updated ones. Identity shifts through proof, not repetition.
      </p>
      <h3>Contrast, not just vision</h3>
      <p>
        Research on mental contrasting suggests that imagining success alone can reduce effort — the brain partially “banks” the reward.
        Manifest pairs the vision with an honest reading of current reality and with pre-decided if-then responses to obstacles.
      </p>
      <h3>Feedback</h3>
      <p>
        Daily alignment produces a proximity reading. The gap between reading and target is the productive tension. Obstacles are logged as
        error signals — course-correction data, not verdicts.
      </p>
      <h3>The signal readout</h3>
      <p>
        Manifest watches the loop itself: missed check-ins, actions that are not executing, flat readings with no logged obstacles, jumps
        without evidence, recurring problems without a plan, repeated resistance, low energy at high intensity, and approaching the target
        without a next horizon. It reports these plainly, with one recommended move.
      </p>
      <h3>The coach</h3>
      <p>
        Optional, and powered by Claude. It reads the same data you see — target, readings, actions, entries, identity statements — and
        names the one pattern that matters, with one question and one small action. It is instructed to be plain and honest, never
        motivational. Your data is sent only when you ask it something.
      </p>
      <h3>Sizing and calibration</h3>
      <p>
        Each daily action carries a confidence rating. Below 7/10, or after repeated misses, the sizing guard asks you to shrink it. Readings
        far from milestone completion are flagged, so the gap stays honest.
      </p>
      <h3>Strain is not tension</h3>
      <p>
        If entries show sustained low energy and heavy emotion, Manifest recommends lowering the load. If anything suggests crisis, it sets
        the goal aside and points to real support. It is not a therapist.
      </p>
      <h3>What it will not do</h3>
      <p>No badges, no confetti, no points. Consistency is measured because it matters; it is not gamified.</p>
    </div>
  )
}
