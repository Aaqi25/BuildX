# Changelog

## [Unreleased]

### Phase 0 — Setup
- Initialized repository configuration (`package.json`, `tsconfig.json`, `vite.config.ts`, ESLint, Prettier, GitHub Actions CI).
- Added core TypeScript domain types (`src/engine/types.ts`) and full seed lexicon (`src/engine/lexicon.json`).
- Added demo regression samples (`demo/requests.md`) and base UI shell (`src/ui/App.tsx`).

### Phases 1–3 — Core Engine, Verifier, Highlights, Reading Spread & Top-5
- Built pure deterministic engine modules (`scan.ts`, `analyze.ts`, `verify.ts`, `rank.ts`, `top5.ts`).
- Built `PasteBox`, `BriefView`, `ItemCard` (editable questions/reasons, read-only quotes, manual items, Reading Spread), `Highlighter` (bidirectional click-to-prove), `Top5`, `CopyButton`, and `Toast`.

### Phases 4–6 — Answer Check, Gate, Snapshot, Storage & Scope Guard
- Built `answerCheck.ts`, `gate.ts`, `snapshot.ts`, and `scopeGuard.ts`.
- Added `GateBar`, `ReplyCheck` (multi-reply history + manual status overrides), `Snapshot` (versioned v1/v2 snapshots + `.txt`/`.md` export), `ProjectList` (create/switch/rename/delete/import JSON/clear-all `alertdialog`), and `ScopeGuard`.

### Phases 7–9 — Optional AI Enhancer, Voice Input & Polish
- Built optional default-OFF AI enhancer (`src/ai/prompt.ts`, `src/ai/providers.ts`, `src/ai/enhancer.ts`) with user consent gate, memory-only key, strict validation, and rule-engine fallback.
- Built optional Web Speech API controller (`src/voice/speech.ts`) with browser feature detection.
- Added theme cycling (`system` / `light` / `dark`), WCAG-focused labels, `.file-import-label:focus-within` keyboard focus ring, `aria-live` announcements, `ReplyCheck`/`ScopeGuard` project/request keying, and full test coverage (`tests/ui.test.tsx`, `tests/ui-full-flow.test.tsx`, `tests/ui-phase1.test.tsx`–`tests/ui-phase4.test.tsx`, `tests/property.test.ts`, `tests/regression.test.ts`).
- Finalized `README.md`, `DECISIONS.md`, `changes.md`, and the 3-minute offline demo script in `demo/demo-script.md`.

### V2 Phase A — Foundations, packs, determinism, schema v2
- Split the lexicon into shipped packs (`src/engine/packs/*.json`) with deterministic merge priority (`custom > non-core pack > core-web`) and `loadLexicon()`.
- Added Unicode-safe literal phrase matching using `\p{L}\p{M}\p{N}_` boundaries.
- Removed ambient time from the engine: `now` is injected, and `Clock` is passed through the UI/storage.
- Bumped storage to `schemaVersion: 2` with v1 migration and v1 project-JSON import; v2 project JSON round-trips.
- Added a CSP meta tag and tests proving zero network calls with AI off.

### V2 Phase B — Speaker-aware paste (I9)
- Added `parse.ts` for plain text, WhatsApp exports, and email threads with quoted-reply detection.
- Added `MessageThread` bubbles and `SpeakerMap` role controls. Only client-authored regions can be quoted.
- Added WhatsApp/email demo samples and parse/speaker UI tests.

### V2 Phase C — Choice questions
- Added lettered `options` (up to five, including an “other” option) to unclear/missing items.
- Answer Check now accepts `B`, `Option B`, and `B) …` replies and records `chosen` metadata.
- Added choice chips to item cards and choice-focused tests.

### V2 Phase D — Quote Trail
- Added `TrailEvent` history (`quoted`, `asked`, `answered`, `overridden`, `snapshotted`, `confirmed`, `later`) to items.
- Added an expandable “Quote trail” in `ItemCard`.
- `verifyBrief` re-verifies trail quotes/spans and drops invalid events (I10).

### V2 Phase E — Framing signals and neutral reply drafts
- Extended Scope Guard with minimizer/addition/urgency/reopen `signals` and a `combined` view.
- Added “Wording signals (not conclusions)” and a neutral, question-first reply draft (I11).

### V2 Phase F — Snapshot confirmation
- Added `classifySnapshotConfirmation` and `confirmSnapshot` with verified quotes and reply ids.
- Added a paste-and-check confirmation UI plus neutral follow-up copy for changes/conditions.
- Snapshot confirmations are re-verified on import/load.

### V2 Phase G — Nudge and pushback templates
- Added `buildNudgeMessage`, `buildPushbackReply`, and a “Follow-up templates” panel.
- Templates ask for exact changes and never claim cost, time, authority, or entitlement (I11, I13).

### V2 Phase H — Lexicon packs and custom words
- Added pack/custom-word settings UI, `unreviewed` badges, literal phrase validation, and re-analysis on apply (I12).
- Custom words are stored as literal data only.

### Design — iOS-style glass theme
- Rebuilt the visual system around the supplied palette (`#4C0000`, `#AD0000`, white): deep maroon ambient light, frosted translucent surfaces, specular top highlights, and invisible default borders. The existing theme toggle keeps working through a light glass variant built on white and rose.
- Self-hosted Figtree (`public/fonts/figtree-*.woff2`, weights 400–700) as the interface typeface; no external font requests, no new runtime dependencies, and `font-src 'self'` added to the CSP.
- Added glass styling and motion across chrome, panels, cards, inputs, tabs, chips, rows, message bubbles, toasts, the projects drawer, and native `<select>` controls. Native popups cannot be transparent, so option rows use an opaque maroon (dark) or white (light) background to stay readable.
- Added staggered glass entrances, press/hover feedback, an iOS switch for the AI enhancer, a bottom-sheet drawer on narrow screens, rotating disclosure chevrons, and a slow ambient background drift. All motion is disabled under `prefers-reduced-motion`.
- Replaced the microphone emoji with a line icon and removed the primary-button sheen, pulsing rings, and other looping decoration.


