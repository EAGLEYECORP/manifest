import { useEffect, useRef, useState } from 'react'
import { exportJSON, importJSON, primaryGoal, resetAll, updateSettings, useSettings, useStore } from '../lib/store'
import { type ServerInfo, serverInfo } from '../lib/ai'
import { syncNow } from '../lib/sync'
import { downloadICS, enableNotifications, writeStatus } from '../lib/reminders'
import { shareSummary, weeklySummary } from '../lib/summary'
import { Btn, Card, Field, Header, fmtTime } from '../lib/ui'

export default function Settings() {
  const st = useSettings()
  const state = useStore((s) => s)
  const goal = primaryGoal(state)
  const [server, setServer] = useState<ServerInfo | null | undefined>(undefined)
  const [syncMsg, setSyncMsg] = useState('')
  const [shareMsg, setShareMsg] = useState('')
  const [pass, setPass] = useState(st.syncPassphrase ?? '')
  const [key, setKey] = useState(st.apiKey ?? '')
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void serverInfo().then(setServer)
  }, [])

  const notifSupported = typeof Notification !== 'undefined'
  const notifState = notifSupported ? Notification.permission : 'unsupported'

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
      <Header title="Settings" back="goals" />

      <Card label="Daily reminder">
        <label className="field">
          <span className="field-label">Alignment time</span>
          <input
            type="time"
            className="input"
            value={st.reminderTime ?? ''}
            onChange={(e) => {
              updateSettings({ reminderTime: e.target.value || undefined })
              void writeStatus()
            }}
          />
        </label>
        <div className="row gap wrap">
          <Btn small kind="ghost" disabled={!st.reminderTime} onClick={() => downloadICS(st.reminderTime)}>
            Add to calendar
          </Btn>
          {notifSupported && (
            <Btn
              small
              kind={st.notifications ? 'quiet' : 'ghost'}
              disabled={!st.reminderTime}
              onClick={async () => {
                if (st.notifications) updateSettings({ notifications: false })
                else await enableNotifications()
                void writeStatus()
              }}
            >
              {st.notifications ? 'Turn off notifications' : 'Enable notifications'}
            </Btn>
          )}
        </div>
        <p className="field-hint">
          The calendar event is the most reliable reminder on any phone. Browser notifications fire when Manifest is open in the background
          {' '}and, on Android/desktop with the app installed, periodically in the background. iOS requires adding Manifest to the Home Screen
          first.
          {notifState === 'denied' && ' Notifications are blocked in your browser settings.'}
        </p>
      </Card>

      <Card label="Coach">
        {server === undefined ? (
          <p className="field-hint">Checking for a Manifest server…</p>
        ) : server?.coach ? (
          <p className="small">Connected through this server. Your data is sent to Claude only when you ask the coach something.</p>
        ) : (
          <>
            <p className="small muted">
              No server-side coach found. You can connect your own Anthropic API key — it is stored only on this device and sent directly
              to Anthropic. Anyone with access to this browser profile could read it.
            </p>
            <Field label="Anthropic API key" single value={key} onChange={setKey} placeholder="sk-ant-…" />
            <div className="row gap">
              <Btn small disabled={key === (st.apiKey ?? '')} onClick={() => updateSettings({ apiKey: key.trim() || undefined })}>
                Save key
              </Btn>
              {st.apiKey && (
                <Btn
                  small
                  kind="quiet"
                  onClick={() => {
                    setKey('')
                    updateSettings({ apiKey: undefined })
                  }}
                >
                  Remove
                </Btn>
              )}
            </div>
          </>
        )}
        {server?.needsCode && (
          <Field label="Server access code" single value={st.accessCode ?? ''} onChange={(accessCode) => updateSettings({ accessCode })} />
        )}
      </Card>

      <Card label="Sync across devices">
        {server?.sync ? (
          <>
            <p className="small muted">
              End-to-end encrypted. Use the same passphrase on each device. The server stores only ciphertext; if you lose the passphrase,
              the synced copy cannot be recovered.
            </p>
            <Field label="Sync passphrase" single value={pass} onChange={setPass} placeholder="At least 12 characters" />
            <div className="row gap wrap">
              <Btn
                small
                disabled={pass.trim().length < 12}
                onClick={async () => {
                  updateSettings({ syncPassphrase: pass.trim() })
                  setSyncMsg('Syncing…')
                  setSyncMsg((await syncNow()).message)
                }}
              >
                {st.syncPassphrase ? 'Sync now' : 'Turn on sync'}
              </Btn>
              {st.syncPassphrase && (
                <Btn
                  small
                  kind="quiet"
                  onClick={() => {
                    updateSettings({ syncPassphrase: undefined })
                    setPass('')
                    setSyncMsg('Sync turned off on this device.')
                  }}
                >
                  Turn off
                </Btn>
              )}
            </div>
            {(syncMsg || st.lastSync) && <p className="field-hint">{syncMsg || `Last synced ${fmtTime(st.lastSync!)}`}</p>}
          </>
        ) : (
          <p className="small muted">
            Sync needs the Manifest server (see README). Without it, move data between devices with Export and Import below.
          </p>
        )}
      </Card>

      <Card label="Accountability partner">
        <p className="small muted">
          Being seen by one trusted person is one of the strongest levers for follow-through. Send them a weekly summary — numbers only,
          never your journal text.
        </p>
        <Field label="Name" single value={st.partnerName ?? ''} onChange={(partnerName) => updateSettings({ partnerName })} />
        <Field
          label="Email or phone"
          single
          value={st.partnerContact ?? ''}
          onChange={(partnerContact) => updateSettings({ partnerContact })}
        />
        {goal && (
          <>
            <pre className="summary-preview">{weeklySummary(state, goal)}</pre>
            <Btn
              small
              onClick={async () => {
                const r = await shareSummary(weeklySummary(state, goal))
                setShareMsg(r === 'copied' ? 'Copied to clipboard.' : r === 'failed' ? 'Could not share — copy it manually.' : '')
              }}
            >
              Send summary{st.partnerName ? ` to ${st.partnerName}` : ''}
            </Btn>
            {shareMsg && <p className="field-hint">{shareMsg}</p>}
          </>
        )}
      </Card>

      <Card label="Your data">
        <p className="muted small">Stored on this device. Export regularly to keep a backup.</p>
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
