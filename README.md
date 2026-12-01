# Manifest

A private instrument for installing goals and keeping the feedback loop clean.
Mobile-first, local-first (all data stays in the browser's localStorage), dark by default.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ — deploy anywhere
```

## Structure

- `src/lib/store.ts` — data model, persistence, selectors, actions
- `src/lib/coach.ts` — the signal readout: reads the loop and flags signal loss, unexecuted
  corrections, flat readings with no logged obstacles, uncalibrated jumps, recurring obstacles
  without an if-then plan, repeated resistance, overload, premature closure, weekly review due
- `src/screens/` — Install ritual, Daily alignment, Feedback + Log, Self-image (with resistance
  examination), Goals, Goal detail (milestones / if-then / tension), Weekly review

Export/import JSON from the Goals screen.
