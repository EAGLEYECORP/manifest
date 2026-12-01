# Manifest

A private instrument for installing goals and keeping the feedback loop clean.
Mobile-first, local-first, dark by default. Installable as a PWA and works offline.

## Run

```bash
npm install

# Front-end only (data stays in the browser; coach via your own key in Settings)
npm run dev                 # http://localhost:5173

# Full app: static site + AI coach + encrypted sync
ANTHROPIC_API_KEY=sk-ant-... npm run serve   # builds, then http://localhost:8787
```

Requires Node 22.18+ (the server loads the shared prompt module with Node's built-in type stripping).

### Server environment

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Enables the coach. The key stays on the server. |
| `MANIFEST_ACCESS_CODE` | Optional. If set, the coach and sync endpoints require this code (entered once in Settings). Set it on any public deployment. |
| `MANIFEST_DATA_DIR` | Where encrypted sync blobs are written (default `./data`). |
| `PORT` | Default `8787`. |

The front-end alone can be hosted on any static host (`dist/`). In that mode the coach uses an Anthropic
API key the user pastes into Settings (stored only on that device) and sync is unavailable.

## Deploy to GitHub Pages

`.github/workflows/pages.yml` builds and publishes the front-end on every push.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**. On GitHub Pages the coach runs
with a key pasted into Settings and sync is unavailable (no server).

## What's inside

- **Goal installation** — target, sensory vision, why + cost of staying, identity, self-image rewrites,
  obstacles as if-then plans, milestones with observable signals, baseline reading, intensity.
- **Daily alignment** — yesterday's action result, 30-second vision hold, honest proximity reading,
  one corrective action with a confidence rating and a *sizing guard*, identity reinforcement.
- **Feedback loop** — progress / obstacle (reframed as error signal) / resistance / insight, emotion, energy.
- **Self-image** — identity statements that collect evidence; 5-step resistance examination.
- **Signal readout** (`src/lib/coach.ts`) — deterministic checks: signal loss, unexecuted corrections, flat
  readings with no obstacles, thin reality reports, unexplained jumps, recurring obstacles without a plan,
  repeated resistance, overload, premature closure, readings out of line with milestones, review due.
- **AI coach** (`src/lib/prompt.ts`, `src/lib/context.ts`, `src/lib/ai.ts`) — Claude (`claude-opus-5-5`,
  streamed, server-side refusal fallback enabled) reads a dossier of the user's data and gives a daily
  readout, chats, and writes the weekly synthesis.
- **Safety valve** — sustained strain suggests lowering the load; crisis language routes to support
  resources and the coach is instructed to set the goal aside.
- **Weekly calibration** and an **accountability summary** (numbers only, no journal text) shareable
  with one partner.
- **Reminders** — daily calendar event (.ics), plus notifications via the service worker.
- **Sync** — end-to-end encrypted (PBKDF2 → AES-GCM in the browser); the server stores ciphertext only.
  Records merge by id; deletions are tombstoned.
- Export / import JSON in Settings.

## Layout

```
server/index.mjs      static hosting, /api/coach (streaming), /api/sync/:id
public/sw.js          offline shell, periodic reminder, notification click
src/lib/              store, router, coach rules, prompt, context, ai client, sync, reminders, summary
src/screens/          Home, Install, Align, Log, Feedback, Identity, Coach, Goals, GoalDetail, Review, Settings, Support
```
