# Changes Log (`changes.md`)

This file tracks every phase, file created or modified, architectural choices, and verification results while building **QuoteTrail** from `QuoteTrail_Build_Prompt.md`.

---

## Phase 0 — Setup (Repo, Tooling, Types, Lexicon Skeleton, Demo Inputs, CI)

### Summary
Initialized the QuoteTrail project at the workspace root (`c:\Users\Aaqil\OneDrive\Desktop\BuildX`) with React 18, TypeScript (strict), Vite, Vitest, React Testing Library, `fast-check`, ESLint, Prettier, and GitHub Actions CI.

### Files Created
- `package.json` — Dependencies (`react`, `react-dom`) and dev tooling (`vite`, `typescript`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `fast-check`, `eslint`, `prettier`).
- `tsconfig.json` — Strict TypeScript configuration (`strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`, `noUnusedParameters: true`).
- `vite.config.ts` — Vite + Vitest configuration with `jsdom` test environment.
- `.gitignore` — Ignores `node_modules`, `dist`, coverage, `*.tsbuildinfo`, and local files.
- `eslint.config.mjs` & `.prettierrc` — Lint and formatting rules (`@typescript-eslint/no-explicit-any: error`).
- `.github/workflows/ci.yml` — CI pipeline running `lint`, `typecheck`, `test`, and `build`.
- `index.html` — Root HTML document for Vite.
- `src/engine/types.ts` — Pure domain types (`Kind`, `AnswerType`, `Status`, `Item`, `Deliverable`, `Brief`, `Lexicon`, `AnswerEvaluation`, `ScopeGuardResult`).
- `src/engine/lexicon.json` — Initial lexicon skeleton with seed risk words, 4 essentials (`Deadline`, `Pages`, `Content owner`, `Definition of done`), seed deliverable nouns, and deflection patterns.
- `src/styles/tokens.css` & `src/styles/app.css` — Base CSS design tokens (light & dark mode via `prefers-color-scheme` and `[data-theme]`) and layout styles.
- `src/ui/App.tsx` & `src/main.tsx` — Minimal application shell.
- `demo/requests.md` — Section 12 regression inputs and expected results.
- `tests/setup.ts` & `tests/smoke.test.tsx` — Test setup and Phase 0 smoke test.
- `DECISIONS.md`, `CHANGELOG.md`, `README.md`, `changes.md` — Documentation and decision logs.

---

## Phase 1 — Core Brief Engine, Storage Foundation, and Initial Brief UI

### Summary
Implemented the pure deterministic TypeScript rule engine (`src/engine/*`), browser persistence and export modules (`src/storage/*`), and core brief generation/editing UI.

### Files Created / Updated
- `src/engine/scan.ts` — `scanRaw`, `extractExplicitCounts`, `extractExplicitDates`, `parseCountValue`, `normalizeCountUnit` (case-insensitive word-bounded raw-offset scanning, URL masking, longest-match overlap resolution, duplicate phrase merging with `matchCount`/`allSpans`, `ASAP` never matched as a date).
- `src/engine/analyze.ts` — `analyze`, `defaultLexicon`, `stableHash` (deterministic IDs, evaluates all 4 essentials, adds `TBC` deliverable placeholders only when implied by a matched noun, runs `verifyBrief`).
- `src/engine/index.ts` — Public engine barrel exports.
- `src/storage/migrate.ts` — `CURRENT_SCHEMA_VERSION` (`1`), `StoredState`, `ProjectRecord`, strict runtime validators (`isValidBrief`, `isValidItem`, `isValidDeliverable`, `isValidSpan`, `isRecord`), and migration helpers.
- `src/storage/local.ts` — `createLocalStore` for multi-project `localStorage` persistence with automatic in-memory fallback and `STORAGE_FALLBACK_NOTICE`.
- `src/storage/export.ts` — `exportBriefToText`, `exportBriefToMarkdown`, `exportProjectToJson`, `importProjectFromJson` (with I1 quote verification), `buildExportFilename`, `triggerFileDownload`.
- `src/ui/PasteBox.tsx`, `src/ui/BriefView.tsx`, `src/ui/ItemCard.tsx`, `src/ui/Toast.tsx`, `src/ui/demoSamples.ts`, `src/ui/App.tsx`, `src/styles/app.css` — Core paste input, 8 demo samples, 5 collapsible brief sections, inline editing/deletion, manual items (`added by you`), copy actions, and autosave.
- `tests/analyze.test.ts`, `tests/storage.test.ts`, `tests/regression.test.ts`, `tests/property.test.ts`, `tests/ui-phase1.test.tsx`.

---

## Phase 2 — Verifier and Bidirectional Click-to-Prove Highlights

### Summary
Enforced Invariant I1 (`raw.slice(span[0], span[1]) === quote`) across items and reply answers, and added bidirectional highlighting between brief items and the raw client message.

### Files Created / Updated
- `src/engine/verify.ts` — `verifyBrief` and `verifyQuote` checking item quotes against `raw` and answer quotes against `replyHistory`, plus pruning deliverables whose `sourceItemId` failed verification.
- `src/ui/Highlighter.tsx` — Focusable raw-text span renderer with `"Exact words from the client"` tooltip and active highlight tracking.
- `src/ui/ItemCard.tsx`, `src/ui/BriefView.tsx`, `src/ui/App.tsx`, `src/styles/app.css` — Bidirectional scroll/selection (**Show in message** <-> clicked highlight span) and `verifyBrief` re-runs after mutations.
- `tests/verify.test.ts`, `tests/ui-phase2.test.tsx`.

---

## Phase 3 — Full Lexicon, Reading Spread, and Top-5 Message

### Summary
Completed the 15 risk-word lexicon entries, added collapsible `"Possible readings (not facts)"` scope tiers, and built ranked single-paragraph Top-5 client message generation.

### Files Created / Updated
- `src/engine/lexicon.json` — Expanded to 15 risk-word groups (exact severities, reasons, 2–3 readings without time/price numbers, fixing questions), 4 essentials, 20 deliverable nouns, and 13 deflection patterns.
- `src/engine/rank.ts` — `computePriority` (`100 + severity` for essentials, `60 + severity` for risk words, `0` for manual) and `rankBlockers` tie-breakers.
- `src/engine/top5.ts` — `getTop5Blockers`, `formatTop5`, `buildTop5Message`, `TOP5_PREFIX`, `TOP5_SUFFIX`, `TOP5_EMPTY_MESSAGE`.
- `src/ui/ItemCard.tsx`, `src/ui/Top5.tsx`, `src/ui/App.tsx`, `src/styles/app.css` — Collapsible Reading Spread disclosure and editable Top-5 panel with copy button.
- `tests/rank.test.ts`, `tests/ui-phase3.test.tsx`.

---

## Phase 4 — Answer Check and Ready-to-Quote Gate

### Summary
Implemented rule-based reply evaluation and the sticky Ready-to-quote gate bar with manual status overrides.

### Files Created / Updated
- `src/engine/answerCheck.ts` — `evaluateReply` and `checkAnswers` supporting explicit numbering (`1)`, `1.`, `Q1`) or whole-reply matching, classifying `Deflected`, `Settled`, `Conflicts`, `Partial`, or `Open` with verified reply spans and one-line reasons.
- `src/engine/gate.ts` — `blockers`, `isReadyToQuote`, `formatGateLabel` (no percentages).
- `src/ui/ReplyCheck.tsx`, `src/ui/GateBar.tsx`, `src/ui/statusDisplay.ts`, `src/ui/App.tsx`, `src/styles/app.css` — Reply tab, status overrides, reply history, and sticky `aria-live="polite"` GateBar (`"Ready to quote"` vs `"Not ready: N open blockers"`).
- `tests/answerCheck.test.ts`, `tests/gate.test.ts`, `tests/ui-phase4.test.tsx`.

---

## Phase 5 — Agreement Snapshot, Multi-Project List, and Export/Import

### Summary
Added versioned Agreement Snapshots ending with `"Reply YES if this matches."` and full multi-project management with export/import and in-page data clearing.

### Files Created / Updated
- `src/engine/snapshot.ts` — `createSnapshot`, `buildSnapshotText`, `buildSnapshotMarkdown`, `SNAPSHOT_CLOSING` (`"Reply YES if this matches."`).
- `src/ui/Snapshot.tsx`, `src/ui/ProjectList.tsx`, `src/ui/CopyButton.tsx`, `src/ui/App.tsx` — Versioned snapshots (`v1`, `v2`, ...) with timestamps, copy text/Markdown, `.txt`/`.md`/`.json` export, JSON import, project create/switch/rename/delete, and in-page **Clear all data** confirmation (no `window.confirm`).
- `tests/snapshot.test.ts`.

---

## Phase 6 — Scope Guard

### Summary
Implemented offline later-request comparison against confirmed lines and settled answers.

### Files Created / Updated
- `src/engine/scopeGuard.ts` — `checkScope`, `formatScopeGuardText`, `SCOPE_GUARD_HEADING` (`"Not covered by any confirmed line"`), `SCOPE_GUARD_LABEL` (`"suggestions"`), count discrepancy detection (`"differs from confirmed line"`), verified quotes, and zero cost/time/`"out of scope"` words.
- `src/ui/ScopeGuard.tsx`, `src/ui/App.tsx` — **Later request** tab and Scope Guard comparison output.
- `tests/scopeGuard.test.ts`.

---

## Phase 7 — Optional AI Enhancer (Default OFF)

### Summary
Added an optional, opt-in AI enhancer that preserves all QuoteTrail invariants and falls back automatically to the rule engine on any validation, verification, or network failure.

### Files Created / Updated
- `src/ai/prompt.ts` — `AI_SYSTEM_PROMPT`, `AI_CONSENT_NOTICE`, `AI_REJECTED_NOTICE`, `buildEnhancerUserPrompt`.
- `src/ai/providers.ts` — `createAiProvider` supporting `openai`, `anthropic`, and `custom` endpoints with closure-only in-memory API keys and `AbortController` timeouts.
- `src/ai/enhancer.ts` — `createEnhancer`, `enhanceWithFallback` enforcing zero-dependency JSON schema validation, I1/I2/I3 checks, `verifyBrief`, and automatic fallback to `base` with `"AI result rejected; using rule-based result"`.
- `src/ui/PasteBox.tsx`, `src/ui/App.tsx` — Default-OFF AI toggle, explicit consent gate, and runtime configuration panel.
- `tests/enhancer.test.ts`.

---

## Phase 8 — Optional Voice Input and Full Integration Tests

### Summary
Added feature-detected Web Speech API dictation and comprehensive end-to-end UI tests.

### Files Created / Updated
- `src/voice/speech.ts` — `isSpeechRecognitionSupported`, `getSpeechRecognitionConstructor`, `appendTranscript`, `createSpeechController`, `SPEECH_UNSUPPORTED_NOTE`.
- `src/ui/PasteBox.tsx` — Microphone button when supported; hidden with hover/focus note when unsupported.
- `tests/voice.test.ts`, `tests/ui.test.tsx`, `tests/ui-full-flow.test.tsx`.

---

## Phase 9 — Accessibility, UI Audit Fixes, Documentation, and Final Verification

### Summary
Completed accessibility and UI polish fixes from audit `#16`/`#18`, finalized documentation and the 3-minute offline demo script, and verified all automated checks and production preview serving.

### Key Modifications (`#16` / `#18`)
- `src/ui/App.tsx` — Aligned header class names to `app-project-badge` and `header-actions`; keyed `ReplyCheck` and `ScopeGuard` with `${brief.id}:${brief.raw}` so stale local results reset on project switch or regenerated brief without clearing after `onApplyReply`.
- `src/styles/app.css` — Added `.file-import-label:focus-within { box-shadow: var(--focus-ring); }` so keyboard focus on `Import .json` displays a visible focus ring.
- `tests/ui-phase4.test.tsx` — Formatted with Prettier.
- `README.md`, `DECISIONS.md`, `CHANGELOG.md`, `demo/demo-script.md`, `changes.md` — Finalized setup/scripts, architecture overview, invariants I1–I8, deployment guides (Vercel, Netlify, GitHub Pages), Limitations section, architectural decision log, phase changelog, and 3-minute offline demo script.

### Verification Results (`#19`)
- `npm run format:check`: exited 0 (`All matched files use Prettier code style!`)
- `npx prettier --check "tests/**/*.tsx"`: exited 0 (`All matched files use Prettier code style!`)
- `npm run lint`: exited 0 (`eslint src tests`)
- `npm run typecheck`: exited 0 (`tsc --noEmit`)
- `npm test`: exited 0 (`Test Files 19 passed (19)`, `Tests 76 passed (76)`, 0 skipped)
- `npm run build`: exited 0 (`tsc -b && vite build`, 63 modules transformed; emitted `dist/index.html`, `dist/assets/index-DkwlovlH.css`, `dist/assets/index-Dd9F-WW8.js`)
- `npm run preview` (`vite preview --port 4173 --strictPort`): returned `HTTP_STATUS=200` on `http://localhost:4173/`, then stopped cleanly.

---

## V2 Phases A–H — Speaker-aware briefs, trail, framing signals, confirmation, templates, and packs

### Summary
Extended QuoteTrail V2 without changing the core rule: every brief line is a verified verbatim quote or a question. Preserved I1–I8 and added I9–I13. Added no runtime dependencies, no backend, no accounts, no analytics, and no network calls with AI off.

### Files Created / Updated
- `src/engine/types.ts` — Added `Role`, `SourceFormat`, `Option`, `Message`, `TrailEvent`, `LaterRequest`, `SnapshotConfirmation`, v2 `Brief` fields, and `RiskWordEntry`.
- `src/engine/packs/*.json` — Shipped literal lexicon packs (`core-web`, `branding-design`, `video`, `copywriting`, `mobile-app`, `social-media`, `hinglish`, `tamil-translit`).
- `src/engine/lexicon.ts` — `PACK_CATALOGUE`, `PACK_LIMITS`, `loadLexicon(enabledPackIds, customWords)`, deterministic merge priority, `validateLexiconPack`, `validateCustomWord`, and forbidden-content checks.
- `src/engine/hash.ts` — Pure FNV-1a `stableHash` for deterministic ids.
- `src/engine/parse.ts` — Plain/WhatsApp/email parsing, quoted-reply spans, `clientRegions`, `assignMessageRoles`, `messageIdForSpan`, and `isSpanInsideRegions`.
- `src/engine/scan.ts` — Unicode-safe literal phrase compilation (no matching inside longer words) and optional allowed-region scanning.
- `src/engine/analyze.ts` — Message parsing/roles, allowed-region scanning, `quoted` trail events, choice options, and deterministic `mergeReanalysis`.
- `src/engine/verify.ts` — I9 client-region enforcement, trail/chosen re-verification (I10), and snapshot confirmation re-verification.
- `src/engine/answerCheck.ts` — Lettered choice replies (`A`, `Option B`, `A) …`), reply ids, chosen metadata, trail events, and pure injected time.
- `src/engine/scopeGuard.ts` — Framing `signals`, `combined` results, “Wording signals (not conclusions)”, and `buildScopeReplyDraft` (I11).
- `src/engine/snapshot.ts` — `classifySnapshotConfirmation`, `confirmSnapshot`, `buildSnapshotFollowUp`, and snapshot/confirmation trail events.
- `src/engine/templates.ts` — `buildNudgeMessage`, `buildPushbackReply`, `buildBlockerNudge`, and neutral template constants (I11, I13).
- `src/clock.ts` — Injectable `Clock` / `systemClock`.
- `src/ui/MessageThread.tsx`, `src/ui/SpeakerMap.tsx` — Chat bubbles and client/me/ignored/unknown role mapping.
- `src/ui/ItemCard.tsx` — Choice chips and expandable Quote Trail.
- `src/ui/ScopeGuard.tsx` — Signal list and neutral reply draft.
- `src/ui/Snapshot.tsx` — Snapshot confirmation paste/check UI and follow-up copy.
- `src/ui/Templates.tsx` — Nudge and pushback copy panels.
- `src/ui/LexiconSettings.tsx` — Pack enable/disable, custom word form, validation, and apply.
- `src/ui/App.tsx` — Wired speaker roles, messages, pack re-analysis, trail, snapshot confirmation, templates, and lexicon settings; all timestamps use the injected clock.
- `src/ui/demoSamples.ts` — Added WhatsApp and email demo samples (9–10).
- `src/storage/migrate.ts` — `CURRENT_SCHEMA_VERSION = 2`, v1→v2 upgrade (reply ids, messages, roles, packs), and validation for v2 fields.
- `src/storage/export.ts` — `schemaVersion: 2` export, v1 import upgrade, and `verifyBrief` as the default importer.
- `index.html` — CSP meta tag for a zero-network default.
- `tests/scan.test.ts`, `tests/determinism.test.ts`, `tests/no-network.test.tsx`, `tests/parse.test.ts`, `tests/choices.test.ts`, `tests/scopeSignals.test.ts`, `tests/snapshotConfirm.test.ts`, `tests/templates.test.ts`, `tests/ui-speaker.test.tsx` — V2 coverage.
- `tests/storage.test.ts`, `tests/ui-phase1.test.tsx`, `tests/ui-phase3.test.tsx` — Updated assertions for schema v2 and duplicate quote/reading text now shown in trail/choice UI.
- `README.md`, `DECISIONS.md`, `CHANGELOG.md`, `demo/requests.md`, `demo/demo-script.md` — V2 architecture, invariants I9–I13, migration notes, demo inputs, and demo walkthrough.

### Verification Results
- `npm run format:check`: exited 0 (`All matched files use Prettier code style!`).
- `npm run lint`: exited 0 (`eslint src tests`).
- `npm run typecheck`: exited 0 (`tsc --noEmit`).
- `npm test`: exited 0 (`Test Files 28 passed (28)`, `Tests 110 passed (110)`, 0 skipped).
- `npm run build`: exited 0 (`tsc -b && vite build`, 82 modules transformed; emitted `dist/index.html`, `dist/assets/index-BUCXkU0l.css`, `dist/assets/index-CJtBELOs.js`).

---

## Design pass — iOS-style glass theme

### Summary
Restyled the whole app as an iOS-style frosted-glass interface using only `#4C0000`, `#AD0000`, and white, without changing features, copy, invariants, or test expectations.

### Files Created / Updated
- `public/fonts/figtree-latin.woff2`, `public/fonts/figtree-latin-ext.woff2` — Self-hosted Figtree variable font (no external requests); `public/fonts/OFL.txt` keeps the SIL Open Font License.
- `vite.config.ts` — Ignored `public/` in the dev file watcher so OneDrive file locks cannot crash Vite while fonts are written.
- `src/styles/tokens.css` — New maroon-and-white glass token system, `@font-face` declarations, dark default and light glass variants, neutral shadows, larger iOS radii, and the ambient background gradient.
- `src/styles/app.css` — Borderless glass surfaces (`--border` is transparent), frosted chrome, panels, tabs, inputs, buttons, chips, quote blocks, message bubbles, drawer, toast, and scrollbars; native option colors; glass entrances, press/hover feedback, disclosure chevrons, iOS switch, bottom-sheet drawer, and reduced-motion handling.
- `src/ui/PasteBox.tsx` — Replaced the microphone emoji with an inline line icon; the AI enhancer now renders as an iOS switch.
- `index.html` — Added `font-src 'self'`, the font preload, `theme-color`, and a dark-first `color-scheme`.
- `README.md`, `DECISIONS.md`, `CHANGELOG.md`, `changes.md` — Documented the palette, font, border strategy, native-dropdown constraint, and motion rules.

