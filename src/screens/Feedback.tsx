import { useState } from 'react'
import { type EntryKind, type Goal, alignmentsFor, deleteEntry, entriesFor, useStore } from '../lib/store'
import { emotionSummary, trend } from '../lib/coach'
import { Btn, Card, Empty, Header, Sparkline, fmtTime } from '../lib/ui'

const LABEL: Record<EntryKind, string> = {
  progress: 'Progress',
  obstacle: 'Error signal',
  resistance: 'Resistance',
  insight: 'Insight',
}

export default function Feedback({ goal }: { goal: Goal }) {
  const entries = useStore((s) => entriesFor(s, goal.id))
  const al = useStore((s) => alignmentsFor(s, goal.id))
  const [filter, setFilter] = useState<EntryKind | 'all'>('all')
  const shown = filter === 'all' ? entries : entries.filter((e) => e.kind === filter)
  const t = trend(al, 7)
  const emo = emotionSummary(entries.slice(0, 20)).slice(0, 4)
  const results = al.filter((a) => a.result).slice(-14)
  const exec = results.length ? Math.round((results.filter((r) => r.result !== 'missed').length / results.length) * 100) : null

  return (
    <div className="page">
      <Header title="Feedback" right={<Btn small to="log">+ Log</Btn>} />

      <Card label="Proximity · last 30 readings">
        <Sparkline values={al.slice(-30).map((a) => a.proximity)} height={56} />
        <div className="stats">
          <div>
            <span className="stat">{t > 0 ? '+' : ''}{t}</span>
            <span className="field-hint">7-reading trend</span>
          </div>
          <div>
            <span className="stat">{exec === null ? '—' : exec + '%'}</span>
            <span className="field-hint">corrections executed</span>
          </div>
          <div>
            <span className="stat">{entries.filter((e) => e.kind === 'obstacle').length}</span>
            <span className="field-hint">error signals logged</span>
          </div>
        </div>
        {emo.length > 0 && (
          <p className="field-hint">
            Recent state: {emo.map((e) => `${e.label} ×${e.count}`).join(' · ')}
          </p>
        )}
      </Card>

      <div className="chips">
        {(['all', 'progress', 'obstacle', 'resistance', 'insight'] as const).map((k) => (
          <button key={k} className={'chip' + (filter === k ? ' chip-on' : '')} onClick={() => setFilter(k)}>
            {k === 'all' ? 'All' : LABEL[k]}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty
          title="No entries yet"
          body="Log progress, obstacles, and resistance as they happen. Obstacles are not failures — they are the error signal the system steers by."
        >
          <Btn to="log">Log the first entry</Btn>
        </Empty>
      ) : (
        <ul className="entries">
          {shown.map((e) => (
            <li key={e.id} className={'entry entry-' + e.kind}>
              <div className="row-between">
                <span className="eyebrow">{LABEL[e.kind]}</span>
                <span className="field-hint">{fmtTime(e.at)}</span>
              </div>
              <p>{e.text}</p>
              {e.signal && (
                <p className="small">
                  <span className="muted">Signal · </span>
                  {e.signal}
                </p>
              )}
              {e.correction && (
                <p className="small">
                  <span className="muted">Correction · </span>
                  {e.correction}
                </p>
              )}
              <div className="row-between field-hint">
                <span>
                  {e.emotion && e.emotion + ' · '}energy {e.energy}/5
                </span>
                <button className="link danger" onClick={() => confirm('Delete this entry?') && deleteEntry(e.id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
