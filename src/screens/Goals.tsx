import { useRef } from 'react'
import { currentProximity, exportJSON, importJSON, resetAll, setPrimary, useStore } from '../lib/store'
import { go } from '../lib/router'
import { Btn, Card, Header } from '../lib/ui'

export default function Goals() {
  const s = useStore((x) => x)
  const file = useRef<HTMLInputElement>(null)
  const groups = (['active', 'paused', 'achieved', 'released'] as const)
    .map((st) => ({ st, goals: s.goals.filter((g) => g.status === st) }))
    .filter((g) => g.goals.length)

  function download() {
    const blob = new Blob([exportJSON()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `manifest-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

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

      <Card label="Your data">
        <p className="muted small">Everything is stored on this device only. Export regularly to keep a backup or move devices.</p>
        <div className="row gap wrap">
          <Btn small kind="ghost" onClick={download}>
            Export
          </Btn>
          <Btn small kind="ghost" onClick={() => file.current?.click()}>
            Import
          </Btn>
          <Btn
            small
            kind="danger"
            onClick={() => confirm('Erase all Manifest data on this device? Export first if you want to keep it.') && resetAll()}
          >
            Erase all
          </Btn>
        </div>
        <input
          ref={file}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              importJSON(await f.text())
              alert('Imported.')
            } catch (err) {
              alert('Import failed: ' + (err as Error).message)
            }
            e.target.value = ''
          }}
        />
      </Card>
      <Btn kind="quiet" small to="about">
        About the method
      </Btn>
    </div>
  )
}
