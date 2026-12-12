# Changes Log (`changes.md`)

This file tracks every phase, file created or modified, architectural choices, and verification results while building **QuoteTrail** from `QuoteTrail_Build_Prompt.md`.

---

## Phase 0 — Setup (Repo, Tooling, Types, Lexicon Skeleton, Demo Inputs, CI)

### Summary
Initialized the QuoteTrail project at the workspace root (`c:\Users\Aaqil\OneDrive\Desktop\BuildX`) with React 18, TypeScript (strict), Vite, Vitest, React Testing Library, `fast-check`, ESLint, Prettier, and GitHub Actions CI.

---

## Phases 1–3 — Core Brief Engine, Verifier, Two-Way Highlights, Reading Spread & Top-5

### Summary
Implemented the pure TypeScript engine (`scan.ts`, `analyze.ts`, `verify.ts`, `rank.ts`, `top5.ts`) and core UI (`PasteBox.tsx`, `Highlighter.tsx`, `BriefView.tsx`, `ItemCard.tsx`, `Top5.tsx`, `CopyButton.tsx`, `Toast.tsx`). Verified all 8 demo regression inputs, `fast-check` property invariants (I1 & I3), tampered-quote removal, bidirectional highlight navigation, Reading Spread disclosure, and single-paragraph Top-5 generation.

---

## Phases 4–6 — Answer Check, Sticky Gate Bar, Agreement Snapshot, Projects & Scope Guard

### Summary
Implemented `answerCheck.ts`, `gate.ts`, `snapshot.ts`, `scopeGuard.ts`, and `src/storage/` (`local.ts`, `migrate.ts`, `export.ts`) along with `GateBar.tsx`, `ReplyCheck.tsx`, `Snapshot.tsx`, `ProjectList.tsx`, and `ScopeGuard.tsx`. Added multi-reply history, manual status overrides, versioned snapshots ending with `"Reply YES if this matches."`, `.txt`/`.md`/`.json` export & import with I1 re-verification, in-page clear-all confirmation, and Scope Guard comparison (`"Not covered by any confirmed line"`).

---

## Phases 7–9 — Optional AI Enhancer, Voice Input, Accessibility & Documentation

### Summary
Implemented default-OFF AI enhancement (`src/ai/enhancer.ts`, `prompt.ts`, `providers.ts`) with explicit consent, memory-only API keys, and automatic fallback to rule-based results. Added Web Speech API voice input (`src/voice/speech.ts`) with graceful hiding/notice on unsupported browsers, system/light/dark theme cycling, `README.md` with deploy & limitations sections, `DECISIONS.md`, `CHANGELOG.md`, and the 3-minute offline demo script in `demo/requests.md`.

### Verification
- `npm test` — 19 test files, 76 tests passed (unit, `fast-check` property, Section 12 regression, storage, AI fallback, voice, and full UI integration).
- `npm run typecheck` — Passed (`tsc --noEmit`, 0 errors).
- `npm run lint` — Passed (`eslint src tests`, 0 errors/warnings).
- `npm run format:check` — Passed (`prettier --check`).
- `npm run build` — Passed (`tsc -b && vite build`).
