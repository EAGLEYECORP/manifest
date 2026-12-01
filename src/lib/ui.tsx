import { type ReactNode, useEffect, useRef } from 'react'
import { go } from './router'

export function Field(props: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  single?: boolean
  autoFocus?: boolean
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [props.value])
  return (
    <label className="field">
      <span className="field-label">{props.label}</span>
      {props.hint && <span className="field-hint">{props.hint}</span>}
      {props.single ? (
        <input
          className="input"
          value={props.value}
          placeholder={props.placeholder}
          autoFocus={props.autoFocus}
          onChange={(e) => props.onChange(e.target.value)}
        />
      ) : (
        <textarea
          ref={ref}
          className="input"
          rows={props.rows ?? 3}
          value={props.value}
          placeholder={props.placeholder}
          autoFocus={props.autoFocus}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </label>
  )
}

export function Slider(props: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  left?: string
  right?: string
  format?: (v: number) => string
}) {
  const min = props.min ?? 0
  const max = props.max ?? 100
  const pct = ((props.value - min) / (max - min)) * 100
  return (
    <label className="field">
      <span className="field-label row-between">
        <span>{props.label}</span>
        <span className="mono accent">{props.format ? props.format(props.value) : props.value}</span>
      </span>
      <input
        type="range"
        className="slider"
        min={min}
        max={max}
        value={props.value}
        style={{ ['--pct' as string]: pct + '%' }}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      {(props.left || props.right) && (
        <span className="row-between field-hint">
          <span>{props.left}</span>
          <span>{props.right}</span>
        </span>
      )}
    </label>
  )
}

export function Btn(props: {
  children: ReactNode
  onClick?: () => void
  to?: string
  kind?: 'primary' | 'ghost' | 'quiet' | 'danger'
  disabled?: boolean
  full?: boolean
  small?: boolean
}) {
  const cls = ['btn', 'btn-' + (props.kind ?? 'primary'), props.full && 'btn-full', props.small && 'btn-small']
    .filter(Boolean)
    .join(' ')
  return (
    <button
      type="button"
      className={cls}
      disabled={props.disabled}
      onClick={() => (props.to ? go(props.to) : props.onClick?.())}
    >
      {props.children}
    </button>
  )
}

export function Card(props: { children: ReactNode; className?: string; label?: string; right?: ReactNode }) {
  return (
    <section className={'card ' + (props.className ?? '')}>
      {(props.label || props.right) && (
        <div className="card-head">
          {props.label && <span className="eyebrow">{props.label}</span>}
          {props.right}
        </div>
      )}
      {props.children}
    </section>
  )
}

export function Chips<T extends string>(props: {
  options: readonly { value: T; label: string }[]
  value: T | undefined
  onChange: (v: T) => void
}) {
  return (
    <div className="chips">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={'chip' + (props.value === o.value ? ' chip-on' : '')}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** The present → target gap. The unfilled portion is the productive tension. */
export function TensionBar(props: { proximity: number; baseline?: number; intensity?: number }) {
  const p = Math.max(0, Math.min(100, props.proximity))
  return (
    <div className="tension" style={{ ['--glow' as string]: String((props.intensity ?? 3) / 5) }}>
      <div className="tension-track">
        {props.baseline !== undefined && (
          <div className="tension-base" style={{ left: props.baseline + '%' }} title="Baseline at installation" />
        )}
        <div className="tension-fill" style={{ width: p + '%' }} />
        <div className="tension-now" style={{ left: p + '%' }} />
        <div className="tension-target" />
      </div>
      <div className="row-between tension-labels">
        <span>Current reality · {p}</span>
        <span>Gap {100 - p}</span>
        <span>Target</span>
      </div>
    </div>
  )
}

export function Sparkline(props: { values: number[]; height?: number }) {
  const v = props.values
  const h = props.height ?? 40
  const w = 200
  if (v.length < 2) return <div className="spark-empty">Trend appears after two readings.</div>
  const pts = v.map((y, i) => `${(i / (v.length - 1)) * w},${h - (y / 100) * (h - 4) - 2}`).join(' ')
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Proximity trend">
      <line x1="0" x2={w} y1="2" y2="2" className="spark-target" />
      <polyline points={pts} className="spark-line" />
      {v.map((y, i) => (
        <circle key={i} cx={(i / (v.length - 1)) * w} cy={h - (y / 100) * (h - 4) - 2} r="2" className="spark-dot" />
      ))}
    </svg>
  )
}

export function Header(props: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="page-head">
      {props.back !== undefined ? (
        <button className="back" onClick={() => go(props.back!)} aria-label="Back">
          ←
        </button>
      ) : (
        <span />
      )}
      <h1 className="page-title">{props.title}</h1>
      <span>{props.right}</span>
    </header>
  )
}

export function Steps(props: { total: number; at: number }) {
  return (
    <div className="steps" aria-label={`Step ${props.at + 1} of ${props.total}`}>
      {Array.from({ length: props.total }, (_, i) => (
        <span key={i} className={'step' + (i <= props.at ? ' step-on' : '')} />
      ))}
    </div>
  )
}

export function Empty(props: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2 className="serif">{props.title}</h2>
      <p className="muted">{props.body}</p>
      {props.children}
    </div>
  )
}

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
