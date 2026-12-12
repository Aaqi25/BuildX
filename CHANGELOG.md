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
