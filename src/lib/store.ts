import { useSyncExternalStore } from 'react'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type GoalStatus = 'active' | 'paused' | 'achieved' | 'released'

export interface Milestone {
  id: string
  title: string
  /** The observable signal that tells the system this milestone is reached. */
  signal: string
  done: boolean
  doneAt?: string
}

export interface LimitingBelief {
  id: string
  old: string
  rewrite: string
}

/** Implementation intention: "If <obstacle>, then I will <response>." */
export interface IfThen {
  id: string
  obstacle: string
  response: string
}

export interface Goal {
  id: string
  createdAt: string
  title: string
  targetDate?: string
  vision: { see: string; feel: string; hear: string }
  /** Who the user becomes for this to be natural. */
  identity: string
  limiting: LimitingBelief[]
  why: string
  /** The cost of staying where you are. Shown at high intensity. */
  cost: string
  ifThens: IfThen[]
  milestones: Milestone[]
  /** 1 (quiet) – 5 (maximum charge). Controls how the target is presented. */
  intensity: number
  status: GoalStatus
  /** Proximity at installation (0–100), the baseline for the gap. */
  baseline: number
}

export type ActionResult = 'done' | 'partial' | 'missed'

export interface Alignment {
  id: string
  goalId: string
  date: string // YYYY-MM-DD (local)
  at: string
  /** 0 = nowhere near, 100 = target is current reality. */
  proximity: number
  reality: string
  action: string
  /** Outcome of this alignment's action, reported at the next alignment. */
  result?: ActionResult
  identity?: string
  visualized: boolean
  /** 1–10: how certain the user was they would execute the action. */
  confidence?: number
}

export type EntryKind = 'progress' | 'obstacle' | 'resistance' | 'insight'

export interface Entry {
  id: string
  goalId: string
  at: string
  kind: EntryKind
  text: string
  emotion: string
  energy: number // 1–5
  milestoneId?: string
  /** Error-signal reframe for obstacles. */
  signal?: string
  correction?: string
}

export interface Evidence {
  id: string
  at: string
  text: string
}

export interface IdentityStatement {
  id: string
  goalId?: string
  createdAt: string
  text: string
  /** The outdated belief this statement replaces, if it came from an examination. */
  replaces?: string
  evidence: Evidence[]
  lastSurfaced?: string
}

export interface Review {
  id: string
  goalId: string
  at: string
  worked: string
  didnt: string
  adjust: string
  proximityStart: number
  proximityEnd: number
}

export interface CoachMessage {
  id: string
  goalId: string
  at: string
  role: 'user' | 'assistant'
  mode: 'readout' | 'chat' | 'review'
  text: string
}

export interface State {
  version: 1
  goals: Goal[]
  primaryGoalId?: string
  alignments: Alignment[]
  entries: Entry[]
  identities: IdentityStatement[]
  reviews: Review[]
  coach: CoachMessage[]
  /** Ids of deleted records, so sync does not resurrect them. */
  deleted: string[]
  /** Last local modification time (ISO). */
  savedAt: string
}

/* Device-local settings: never synced, never exported. */
export interface Settings {
  reminderTime?: string // HH:MM
  notifications?: boolean
  apiKey?: string
  accessCode?: string
  syncPassphrase?: string
  lastSync?: string
  partnerName?: string
  partnerContact?: string
}

/* ------------------------------------------------------------------ */
/* Persistence (local-first, single key)                               */
/* ------------------------------------------------------------------ */

const KEY = 'manifest.v1'

const empty = (): State => ({
  version: 1,
  goals: [],
  alignments: [],
  entries: [],
  identities: [],
  reviews: [],
  coach: [],
  deleted: [],
  savedAt: new Date(0).toISOString(),
})

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    const parsed = JSON.parse(raw) as Partial<State>
    return { ...empty(), ...parsed, version: 1 }
  } catch {
    return empty()
  }
}

let state: State = load()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage full or blocked — state still lives in memory */
  }
}

export function setState(fn: (s: State) => State, opts: { touch?: boolean } = {}) {
  state = fn(state)
  if (opts.touch !== false) state = { ...state, savedAt: new Date().toISOString() }
  persist()
  listeners.forEach((l) => l())
}

/** Replace the whole state without bumping savedAt (used by sync). */
export function replaceState(next: State) {
  setState(() => ({ ...empty(), ...next, version: 1 }), { touch: false })
}

/* ---------------- Settings ---------------- */

const SKEY = 'manifest.settings'
let settings: Settings = (() => {
  try {
    return JSON.parse(localStorage.getItem(SKEY) ?? '{}') as Settings
  } catch {
    return {}
  }
})()
const settingsListeners = new Set<() => void>()

export function getSettings() {
  return settings
}

export function updateSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch }
  try {
    localStorage.setItem(SKEY, JSON.stringify(settings))
  } catch {
    /* ignore */
  }
  settingsListeners.forEach((l) => l())
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      settingsListeners.add(cb)
      return () => {
        settingsListeners.delete(cb)
      }
    },
    () => settings,
  )
}

export function onChange(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function getState() {
  return state
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Snapshot is the immutable state object; selectors run on render (cheap at this scale). */
export function useStore<T>(selector: (s: State) => T): T {
  const s = useSyncExternalStore(subscribe, () => state)
  return selector(s)
}

export function exportJSON(): string {
  return JSON.stringify(state, null, 2)
}

export function importJSON(raw: string) {
  const parsed = JSON.parse(raw) as Partial<State>
  if (!Array.isArray(parsed.goals)) throw new Error('Not a Manifest export.')
  setState(() => ({ ...empty(), ...parsed, version: 1 }))
}

export function resetAll() {
  setState(() => empty())
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const now = () => new Date().toISOString()

export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00')
  const db = new Date(b + 'T00:00:00')
  return Math.round((db.getTime() - da.getTime()) / 86400000)
}

/* ------------------------------------------------------------------ */
/* Selectors                                                           */
/* ------------------------------------------------------------------ */

export function primaryGoal(s: State): Goal | undefined {
  return (
    s.goals.find((g) => g.id === s.primaryGoalId && g.status === 'active') ??
    s.goals.find((g) => g.status === 'active')
  )
}

export function alignmentsFor(s: State, goalId: string): Alignment[] {
  return s.alignments
    .filter((a) => a.goalId === goalId)
    .sort((a, b) => a.at.localeCompare(b.at))
}

export function entriesFor(s: State, goalId: string): Entry[] {
  return s.entries
    .filter((e) => e.goalId === goalId)
    .sort((a, b) => b.at.localeCompare(a.at))
}

export function currentProximity(s: State, goal: Goal): number {
  const al = alignmentsFor(s, goal.id)
  return al.length ? al[al.length - 1].proximity : goal.baseline
}

/** Consecutive days (ending today or yesterday) with an alignment, across all goals. */
export function streak(s: State): number {
  const days = new Set(s.alignments.map((a) => a.date))
  let d = new Date()
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayKey(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

/** Share of the last 14 days with an alignment — consistency matters more than streaks. */
export function consistency(s: State, window = 14): number {
  const days = new Set(s.alignments.map((a) => a.date))
  let hit = 0
  const d = new Date()
  for (let i = 0; i < window; i++) {
    if (days.has(dayKey(d))) hit++
    d.setDate(d.getDate() - 1)
  }
  return hit / window
}

export function todaysAlignment(s: State, goalId: string): Alignment | undefined {
  const t = dayKey()
  return s.alignments.find((a) => a.goalId === goalId && a.date === t)
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

export function saveGoal(goal: Goal) {
  setState((s) => {
    const exists = s.goals.some((g) => g.id === goal.id)
    const goals = exists ? s.goals.map((g) => (g.id === goal.id ? goal : g)) : [...s.goals, goal]
    const hasPrimary = s.primaryGoalId && goals.some((g) => g.id === s.primaryGoalId && g.status === 'active')
    // Seed the identity statement from installation.
    const identities =
      !exists && goal.identity.trim()
        ? [
            ...s.identities,
            {
              id: uid(),
              goalId: goal.id,
              createdAt: now(),
              text: goal.identity.trim(),
              evidence: [],
            },
            ...goal.limiting
              .filter((l) => l.rewrite.trim())
              .map((l) => ({
                id: uid(),
                goalId: goal.id,
                createdAt: now(),
                text: l.rewrite.trim(),
                replaces: l.old.trim() || undefined,
                evidence: [],
              })),
          ]
        : s.identities
    return { ...s, goals, identities, primaryGoalId: hasPrimary ? s.primaryGoalId : goal.id }
  })
}

export function updateGoal(id: string, patch: Partial<Goal>) {
  setState((s) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }))
}

export function deleteGoal(id: string) {
  setState((s) => ({
    ...s,
    deleted: [...s.deleted, id, ...s.alignments.filter((a) => a.goalId === id).map((a) => a.id), ...s.entries.filter((e) => e.goalId === id).map((e) => e.id), ...s.identities.filter((i) => i.goalId === id).map((i) => i.id)],
    coach: s.coach.filter((c) => c.goalId !== id),
    goals: s.goals.filter((g) => g.id !== id),
    alignments: s.alignments.filter((a) => a.goalId !== id),
    entries: s.entries.filter((e) => e.goalId !== id),
    reviews: s.reviews.filter((r) => r.goalId !== id),
    identities: s.identities.filter((i) => i.goalId !== id),
    primaryGoalId: s.primaryGoalId === id ? undefined : s.primaryGoalId,
  }))
}

export function setPrimary(id: string) {
  setState((s) => ({ ...s, primaryGoalId: id }))
}

export function toggleMilestone(goalId: string, msId: string) {
  setState((s) => ({
    ...s,
    goals: s.goals.map((g) =>
      g.id !== goalId
        ? g
        : {
            ...g,
            milestones: g.milestones.map((m) =>
              m.id === msId ? { ...m, done: !m.done, doneAt: !m.done ? now() : undefined } : m,
            ),
          },
    ),
  }))
}

export function saveAlignment(a: Alignment, previousResult?: { id: string; result: ActionResult }) {
  setState((s) => ({
    ...s,
    alignments: [
      ...s.alignments
        .filter((x) => x.id !== a.id)
        .map((x) => (previousResult && x.id === previousResult.id ? { ...x, result: previousResult.result } : x)),
      a,
    ],
  }))
}

export function setAlignmentResult(id: string, result: ActionResult) {
  setState((s) => ({
    ...s,
    alignments: s.alignments.map((a) => (a.id === id ? { ...a, result } : a)),
  }))
}

export function addEntry(e: Entry) {
  setState((s) => ({ ...s, entries: [...s.entries, e] }))
}

export function deleteEntry(id: string) {
  setState((s) => ({ ...s, deleted: [...s.deleted, id], entries: s.entries.filter((e) => e.id !== id) }))
}

export function addIdentity(i: IdentityStatement) {
  setState((s) => ({ ...s, identities: [...s.identities, i] }))
}

export function deleteIdentity(id: string) {
  setState((s) => ({ ...s, deleted: [...s.deleted, id], identities: s.identities.filter((i) => i.id !== id) }))
}

export function addEvidence(identityId: string, text: string) {
  setState((s) => ({
    ...s,
    identities: s.identities.map((i) =>
      i.id === identityId ? { ...i, evidence: [...i.evidence, { id: uid(), at: now(), text }] } : i,
    ),
  }))
}

export function markSurfaced(identityId: string) {
  setState((s) => ({
    ...s,
    identities: s.identities.map((i) => (i.id === identityId ? { ...i, lastSurfaced: now() } : i)),
  }))
}

export function addReview(r: Review) {
  setState((s) => ({ ...s, reviews: [...s.reviews, r] }))
}

export function addCoachMessage(m: CoachMessage) {
  setState((s) => ({ ...s, coach: [...s.coach, m] }))
}

export function clearCoach(goalId: string) {
  setState((s) => ({ ...s, deleted: [...s.deleted, ...s.coach.filter((c) => c.goalId === goalId).map((c) => c.id)], coach: s.coach.filter((c) => c.goalId !== goalId) }))
}
