# QuoteTrail Architectural Decisions

## 2026-12-12 — Phase 0: Project location and initial setup

- **Workspace root placement**: Placed `package.json`, `src/`, `tests/`, and docs directly at the workspace root (`BuildX/`) alongside `QuoteTrail_Build_Prompt.md` and `changes.md` rather than nesting another `quotetrail/` subfolder, so `npm run dev`, `npm test`, and `npm run build` execute directly from the workspace root.
- **No external CSS framework**: Used plain CSS with CSS variables in `src/styles/tokens.css` and `src/styles/app.css` as specified in Section 9.
- **Zero-dependency state & validation plan**: Using React `useReducer` / state hooks for app state and a zero-dependency TypeScript schema validator for AI responses in Phase 7 instead of adding extra packages outside Section 9.
- **ESLint + TypeScript strict**: Configured `@typescript-eslint/no-explicit-any: error` and `tsconfig.json` `strict: true` with `noUncheckedIndexedAccess: true` to enforce code quality from Phase 0.

## 2026-12-12 — Phases 1–4: Engine scanning, overlap suppression, and criteria matching

- **Cross-category longest-match suppression in `scan.ts`**: When a multi-word deliverable noun strictly spans over a shorter risk word (e.g., `"online store"` length 12 over `"store"` length 5, or `"mobile app"` over `"mobile"`), the strictly longer phrase wins and suppresses the shorter match. Exact same-span pairs (`"dashboard"`, standalone `"store"`) remain in both categories so both the deliverable and its risk warning are captured.
- **URL exclusion in scanner**: Matches completely inside `https?://\S+` URLs are excluded so URL slugs (such as `https://example.com/modern-design`) do not trigger false risk warnings while preserving strict UTF-16 offset slicing on `raw`.
- **Natural display order vs. blocker ranking**: `analyze()` keeps confirmed and unclear items in text-offset order and missing essentials in canonical order (`Deadline`, `Pages`, `Content owner`, `Definition of done`) inside `brief.items`, while `rankBlockers()` ranks blockers dynamically for `Top5` and `GateBar`.
- **Manual question placement**: Manual questions added in Section 5 carry `kind: 'missing'` and `manual: true` (priority `0`), appearing in Section 5 (`Questions for the client`), `Top5`, and `GateBar` while keeping Section 3 (`Missing decisions`) dedicated to the four core essentials.

## 2026-12-12 — Phases 5–9: Storage, AI isolation, Voice, and Test Polyfills

- **Readonly `<textarea>` for Snapshot preview**: Used a `<textarea readOnly>` for the Agreement Snapshot preview so screen readers, keyboard selection, and programmatic copy/verification work consistently.
- **In-memory AI provider credentials**: API keys and provider settings in `PasteBox` / `App` live strictly in React component state and closure memory (`createAiProvider`), never written to `localStorage` or console logs.
- **Testing `localStorage` under Node 22+/jsdom**: Added a guarded `Storage` fallback in `tests/setup.ts` when Node's experimental global `localStorage` warning leaves `window.localStorage` undefined in `jsdom`, while keeping production browser `window.localStorage` behavior unchanged.

## 2026-12-12 — V2 starting point: architecture summary before changes

QuoteTrail V1 was a browser-only React 18 + TypeScript + Vite app. The engine under `src/engine/` was pure and deterministic: `scan.ts` matched literal lexicon phrases on raw UTF-16 offsets; `analyze.ts` produced the five-part brief; `verify.ts` enforced I1 by re-slicing `raw`; `answerCheck.ts` classified replies; `scopeGuard.ts` compared later requests; `snapshot.ts` built the Agreement Snapshot. `src/storage/` persisted a single `StoredState` at `schemaVersion: 1` with automatic in-memory fallback, and exported/imported project JSON. The UI lived in `src/ui/` with `App.tsx` as the wiring point, and all timestamps came from `new Date()` / `Date.now()` at call sites.

V2 keeps that shape. No backend, no accounts, no analytics, no new runtime dependencies, and no network calls with AI off. The engine remains free of React/DOM imports and free of ambient time or randomness. All new features are additive to the existing five-part brief and preserve I1–I8 while adding I9–I13.

## 2026-12-12 — V2 Phase A: safe foundations

- **Shipped lexicon packs replace a single hard-coded lexicon**: `lexicon.json` is retained as the legacy essentials source, while reviewable phrase packs live in `src/engine/packs/*.json`. `loadLexicon(enabledPackIds, customWords)` merges them deterministically with priority `custom (3) > non-core pack (2) > core-web (1)`. The first claimant of a phrase wins, so pack order cannot change quotes or item ids. At most `PACK_LIMITS.maxEnabledPacks = 10` packs are enabled.
- **Unicode-safe literal matching**: Pack phrases are matched as literal escaped text with `(?<![\p{L}\p{M}\p{N}_])…(?![\p{L}\p{M}\p{N}_])` and `giu`. This keeps UTF-16 offsets exact, preserves case-insensitivity, and prevents matching inside longer words for Latin, Hinglish, and Tamil transliteration.
- **Engine time is injected**: `analyze` reads `options.now ?? ''`, `evaluateReply` uses `brief.updatedAt ?? ''`, and `createSnapshot` uses `brief.updatedAt ?? ''`. The engine contains no `Date.now()`, `new Date()`, or `Math.random()`. The UI and storage receive a `Clock` (`src/clock.ts`) through `App` and `createLocalStore({ clock })`.
- **Storage schema v2 with v1 compatibility**: `CURRENT_SCHEMA_VERSION` is now `2`. `migrateStoredState` upgrades v1/unversioned state, adds deterministic reply ids, parsed messages, speaker roles, and pack defaults, and still rejects only versions newer than 2. Project JSON exports declare `schemaVersion: 2`; v1 project files remain importable and are upgraded on import. `verifyBrief` is the default import verifier, so trail/chosen data is re-checked (I10).
- **No-network guarantee**: `index.html` declares `default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'`. New tests assert the engine has no ambient time/randomness and that the UI makes zero `fetch` calls with AI off.
- **Documented test changes**: `tests/storage.test.ts` now asserts `schemaVersion: 2` (the previous literal `1` assertions encoded the old schema). `tests/ui-phase1.test.tsx` and `tests/ui-phase3.test.tsx` now use `getAllByText` because a quote/reading can legitimately appear in both the item card and the new Quote Trail/choice chips. These are presentation-level assertions, not invariant changes.

## 2026-12-14 — iOS glass visual system

- **Palette**: the UI now uses only the supplied maroon palette (`#4C0000`, `#AD0000`) plus white. `:root` is the default dark-glass theme; `[data-theme='light']` is a white-and-rose glass variant so the existing `system → light → dark` toggle still behaves as tests expect.
- **Borders removed, depth from light**: `--border` is transparent, so the previous one-pixel outlines disappear without changing layout. Glass depth comes from translucent white surfaces, `backdrop-filter` saturation, inset top highlights, and neutral shadows. `--border-strong` remains for deliberate hover/edge cases.
- **Self-hosted font**: Figtree variable woff2 files live in `public/fonts/` and are declared with `@font-face` + `unicode-range` in `tokens.css`. The CSP adds `font-src 'self'`. This keeps the app offline and dependency-free while replacing the system default typeface.
- **Readable native dropdowns**: a native `<select>` popup cannot use transparency, so the closed control is glass and `option`/`optgroup` rows get an opaque `--surface-solid` background with theme text. The sample picker stays a native select because tests drive it with `fireEvent.change` / `getByLabelText`.
- **Motion**: entrance animations, press feedback, hover states, and the switch are CSS-only. The ambient background drift and all entrances are disabled under `prefers-reduced-motion`; no new JS timers or library were added.

## 2026-12-12 — V2 Phases B–H: speaker-aware paste through lexicon UI

- **Phase B — speaker-aware paste (I9)**: `parse.ts` parses WhatsApp iOS/Android exports and email threads without rewriting `raw`. Each `Message` carries header/body spans, quoted-reply spans, and a `quotable` flag. `assignMessageRoles` plus `clientRegions` restrict scanning to client-authored regions, so a line written by the freelancer or an ignored speaker can never become a quote. The UI renders chat bubbles and a `SpeakerMap`; applying roles re-runs `analyze` and re-verifies every quote.
- **Phase C — choice questions**: Unclear and missing items can carry up to five lettered `options`, always ending with an “other” option. Replies like `B`, `Option B`, or `B) …` settle the item with `chosen` metadata while keeping the literal reply quote. Options are additive; existing free-text replies still work.
- **Phase D — Quote Trail**: Every item can carry a chronological `TrailEvent[]`: `quoted`, `asked`, `answered`, `overridden`, `snapshotted`, `confirmed`, and `later`. The UI shows an expandable trail with timestamps; `verifyBrief` re-checks every trail quote and span (I10) and drops invalid events.
- **Phase E — framing signals and neutral wording (I11)**: `scopeGuard.ts` extracts minimizer/addition/urgency/reopen signals from later requests and combines them with uncovered/difference items. The scope panel labels these “Wording signals (not conclusions)” and provides a neutral reply draft that asks rather than asserting.
- **Phase F — snapshot confirmation**: `classifySnapshotConfirmation` recognizes `confirmed`, `conditional`, `changes`, `acknowledged`, and `unclear` replies and records a verified quote plus reply id on the latest snapshot. A neutral follow-up is offered for changes or conditions; no confirmed line is changed automatically.
- **Phase G — nudge and pushback templates (I11, I13)**: `templates.ts` builds a friendly nudge from ranked open questions and a calm reply to “it should be quick” pushback. Both ask for the exact change and never claim cost, time, authority, or entitlement.
- **Phase H — lexicon packs and custom words (I12)**: The UI lists shipped packs with an `unreviewed` badge, supports custom literal phrases, and validates entries before applying them. Pack data is treated strictly as literal phrase data, never executable code.

