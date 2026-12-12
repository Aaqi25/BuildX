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
