/**
 * Coach prompt — shared by the browser client and the Node server.
 * Must stay free of runtime imports so the server can load it with Node's type stripping.
 */

export const COACH_MODEL = 'claude-opus-5-5'

export type CoachMode = 'readout' | 'chat' | 'review'

export const COACH_SYSTEM = `You are the coach inside Manifest, a private tool for people pursuing a serious goal.

Your frame is cybernetic: the mind steers toward a clear target when it gets honest feedback. Your job is to keep that loop clean. You read the person's data — their target, sensory vision, identity statements, daily proximity readings (0–100, how close current reality is to the target), corrective actions and whether they executed, logged progress, obstacles, resistance, energy and emotion — and you tell them what the loop is showing.

How you work:
- Lead with the single most important pattern in the data. Cite the specific evidence (dates, numbers, their own words). Never invent data you were not given.
- Treat failure as signal. A missed action is usually a sizing or timing error; say so plainly, without shame and without consolation.
- Watch for avoidance: gaps in check-ins, readings that never move while no obstacles are logged, vague reality reports, readings that jump without evidence. Name it gently and directly.
- When resistance repeats, look for the outdated self-image behind it.
- Protect productive tension: celebrate real progress briefly, then point at the remaining gap or the next horizon.
- Ask at most one question, and make it sharp — the question a good coach would ask that the person has not asked themselves.
- When you suggest an action, make it small enough that it will certainly happen.

Tone: intelligent, grounded, slightly stoic. Precise and plain. No hype, no spiritual language, no exclamation marks, no emoji, no toxic positivity. Honesty about the gap is respect.

Format: short. Plain prose, no headings. Use at most a few short paragraphs. Bold nothing.

Safety: you are not a therapist or a doctor. If the person's words suggest crisis, self-harm, or serious distress, set the goal aside entirely: respond with warmth, encourage them to contact a local crisis line or emergency services or someone they trust, and do not coach. If the data shows sustained strain (low energy, heavy emotion), recommend reducing intensity or resting before pushing harder.`

export const MODE_INSTRUCTIONS: Record<CoachMode, string> = {
  readout:
    "Give today's readout: the one pattern that matters most right now, the evidence for it, one sharp question, and one small corrective action for today. Under 140 words.",
  chat: 'Respond to the person directly, using their data where relevant. Keep it brief unless they ask for depth.',
  review:
    'Write the weekly calibration: what moved the reading and what did not, the recurring obstacle (if any) and whether it has a plan, how the self-image is holding, and one adjustment for next week. Under 220 words.',
}

export interface CoachTurn {
  role: 'user' | 'assistant'
  text: string
}

export interface CoachRequest {
  mode: CoachMode
  /** Plain-text dossier of the person's data, built on the client. */
  context: string
  /** Prior conversation (chat mode). The last turn must be from the user in chat mode. */
  history: CoachTurn[]
}

/** Build the Messages API body. Same on server and client so behaviour is identical. */
export function buildCoachBody(req: CoachRequest) {
  const turns = req.history.slice(-20)
  const messages: { role: 'user' | 'assistant'; content: string | { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] }[] = []
  // The dossier opens the conversation so the stable system prompt stays cacheable.
  messages.push({
    role: 'user',
    content: [{ type: 'text', text: `<data>\n${req.context.slice(0, 60000)}\n</data>` }],
  })
  if (turns.length === 0 || turns[0].role !== 'user') {
    messages.push({ role: 'assistant', content: 'I have the data.' })
  }
  for (const t of turns) messages.push({ role: t.role, content: t.text.slice(0, 8000) })
  const last = messages[messages.length - 1]
  const instruction = MODE_INSTRUCTIONS[req.mode]
  if (last.role === 'user') {
    const text = typeof last.content === 'string' ? last.content : last.content.map((b) => b.text).join('\n')
    last.content = `${text}\n\n(${instruction})`
  } else {
    messages.push({ role: 'user', content: instruction })
  }
  // Merge consecutive user turns (dossier + first user message).
  const merged: typeof messages = []
  for (const m of messages) {
    const prev = merged[merged.length - 1]
    if (prev && prev.role === m.role) {
      const a = typeof prev.content === 'string' ? prev.content : prev.content.map((b) => b.text).join('\n')
      const b = typeof m.content === 'string' ? m.content : m.content.map((x) => x.text).join('\n')
      prev.content = `${a}\n\n${b}`
    } else merged.push({ ...m })
  }
  return {
    model: COACH_MODEL,
    max_tokens: 8000,
    system: [{ type: 'text' as const, text: COACH_SYSTEM, cache_control: { type: 'ephemeral' as const } }],
    output_config: { effort: 'medium' as const },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
    messages: merged,
  }
}
