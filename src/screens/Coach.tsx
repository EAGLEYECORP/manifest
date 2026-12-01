import { useEffect, useRef, useState } from 'react'
import { type CoachMessage, type Goal, addCoachMessage, clearCoach, dayKey, getState, now, uid, useStore } from '../lib/store'
import { type CoachAvailability, CoachError, coachAvailability, streamCoach } from '../lib/ai'
import { buildContext } from '../lib/context'
import { scanCrisis } from '../lib/coach'
import type { CoachMode } from '../lib/prompt'
import { go } from '../lib/router'
import { Btn, Empty, Header, fmtTime } from '../lib/ui'

export function Prose({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{p.replace(/\*\*/g, '')}</p>
        ))}
    </>
  )
}

/** Run a coach request and persist the reply. Shared by the Coach screen and the dashboard. */
export async function runCoach(
  goal: Goal,
  mode: CoachMode,
  userText: string | undefined,
  onText: (full: string) => void,
  signal?: AbortSignal,
) {
  const thread = getState().coach.filter((c) => c.goalId === goal.id)
  if (userText) addCoachMessage({ id: uid(), goalId: goal.id, at: now(), role: 'user', mode, text: userText })
  const history =
    mode === 'chat'
      ? [...thread.filter((c) => c.mode === 'chat').slice(-18), ...(userText ? [{ role: 'user' as const, text: userText }] : [])].map((c) => ({
          role: c.role,
          text: c.text,
        }))
      : []
  let full = ''
  const text = await streamCoach({ mode, context: buildContext(getState(), goal), history }, (chunk) => {
    full += chunk
    onText(full)
  }, signal)
  addCoachMessage({ id: uid(), goalId: goal.id, at: now(), role: 'assistant', mode, text: text.trim() })
  return text
}

export default function Coach({ goal }: { goal: Goal }) {
  const thread = useStore((s) => s.coach.filter((c) => c.goalId === goal.id))
  const [avail, setAvail] = useState<CoachAvailability | null>(null)
  const [live, setLive] = useState<{ mode: CoachMode; text: string } | null>(null)
  const [error, setError] = useState('')
  const [input, setInput] = useState('')
  const [crisis, setCrisis] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void coachAvailability().then(setAvail)
    return () => abort.current?.abort()
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [thread.length, live?.text])

  const readoutToday = thread.some((c) => c.mode === 'readout' && c.role === 'assistant' && c.at.slice(0, 10) === dayKey())

  async function ask(mode: CoachMode, userText?: string) {
    setError('')
    if (userText && scanCrisis(userText)) setCrisis(true)
    abort.current = new AbortController()
    setLive({ mode, text: '' })
    try {
      await runCoach(goal, mode, userText, (t) => setLive({ mode, text: t }), abort.current.signal)
    } catch (e) {
      setError(e instanceof CoachError ? e.message : 'Something went wrong.')
    } finally {
      setLive(null)
    }
  }

  if (avail === null) return <div className="page" />

  if (avail === 'none') {
    return (
      <div className="page">
        <Header title="Coach" />
        <Empty
          title="The coach is not connected."
          body="The coach reads your whole history — readings, actions, obstacles, resistance — and tells you what the loop is showing, with one sharp question a day. It runs on Claude. Connect it with your own Anthropic API key (stored only on this device), or run the Manifest server with a key configured."
        >
          <Btn to="settings">Open settings</Btn>
        </Empty>
        <p className="field-hint">The rule-based signal readout on the dashboard works without the coach.</p>
      </div>
    )
  }

  const busy = live !== null

  return (
    <div className="page coach-page">
      <Header
        title="Coach"
        right={
          thread.length > 0 && !busy ? (
            <button className="link danger" onClick={() => confirm('Clear the conversation for this goal?') && clearCoach(goal.id)}>
              Clear
            </button>
          ) : undefined
        }
      />

      {crisis && <SupportInline />}

      <div className="row gap wrap">
        <Btn small kind={readoutToday ? 'ghost' : 'primary'} disabled={busy} onClick={() => ask('readout')}>
          {readoutToday ? 'New readout' : "Today's readout"}
        </Btn>
        <Btn small kind="ghost" disabled={busy} onClick={() => ask('review')}>
          Weekly synthesis
        </Btn>
      </div>

      {thread.length === 0 && !busy && (
        <p className="muted small">
          Ask for today’s readout, or ask anything about your goal. The coach sees your target, readings, actions, entries and identity
          statements — nothing else.
        </p>
      )}

      <div className="thread">
        {thread.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
        {live && (
          <div className="bubble bubble-assistant">
            <span className="eyebrow">{label(live.mode)}</span>
            {live.text ? <Prose text={live.text} /> : <p className="muted thinking">Reading the loop…</p>}
          </div>
        )}
        {error && <p className="note">{error}</p>}
        <div ref={end} />
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          const t = input.trim()
          if (!t || busy) return
          setInput('')
          void ask('chat', t)
        }}
      >
        <textarea
          className="input"
          rows={1}
          value={input}
          placeholder="Ask the coach…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              ;(e.currentTarget.form as HTMLFormElement).requestSubmit()
            }
          }}
        />
        {busy ? (
          <Btn kind="ghost" small onClick={() => abort.current?.abort()}>
            Stop
          </Btn>
        ) : (
          <button className="btn btn-primary btn-small" type="submit" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
    </div>
  )
}

function label(mode: CoachMode) {
  return mode === 'readout' ? 'Readout' : mode === 'review' ? 'Weekly synthesis' : 'Coach'
}

function Bubble({ m }: { m: CoachMessage }) {
  return (
    <div className={'bubble bubble-' + m.role}>
      {m.role === 'assistant' && (
        <span className="row-between">
          <span className="eyebrow">{label(m.mode)}</span>
          <span className="field-hint">{fmtTime(m.at)}</span>
        </span>
      )}
      <Prose text={m.text} />
    </div>
  )
}

export function SupportInline() {
  return (
    <div className="support">
      <p className="obs-title">You matter more than this goal.</p>
      <p className="small">
        If you are thinking about harming yourself or feel unable to stay safe, contact emergency services or a crisis line now — in the US,
        call or text 988; in the UK and Ireland, Samaritans at 116 123; elsewhere, findahelpline.com lists free services by country. Talking
        to someone you trust also counts.
      </p>
      <button className="link" onClick={() => go('support')}>
        More support →
      </button>
    </div>
  )
}
