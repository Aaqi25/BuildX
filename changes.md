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
- `.gitignore` — Ignores `node_modules`, `dist`, coverage, and local files.
- `eslint.config.mjs` & `.prettierrc` — Lint and formatting rules (`@typescript-eslint/no-explicit-any: error`).
- `.github/workflows/ci.yml` — CI pipeline running `lint`, `typecheck`, `test`, and `build`.
- `index.html` — Root HTML document for Vite.
- `src/engine/types.ts` — Pure domain types (`Kind`, `AnswerType`, `Status`, `Item`, `Deliverable`, `Brief`, `Lexicon`, `AnswerEvaluation`, `ScopeGuardResult`).
- `src/engine/lexicon.json` — Initial lexicon skeleton with seed risk words (`modern`, `quickly`), 4 essentials (`Deadline`, `Pages`, `Content owner`, `Definition of done`), seed deliverable noun (`website`), and deflection patterns.
- `src/styles/tokens.css` & `src/styles/app.css` — Base CSS design tokens (light & dark mode via `prefers-color-scheme` and `[data-theme]`) and layout styles.
- `src/ui/App.tsx` & `src/main.tsx` — Minimal application shell ready for Phase 1.
- `demo/requests.md` — Section 12 regression inputs and expected results.
- `tests/setup.ts` & `tests/smoke.test.tsx` — Test setup and Phase 0 smoke test.
- `DECISIONS.md`, `CHANGELOG.md`, `README.md`, `changes.md` — Documentation and decision logs.

### Verification & Adjustments
- `npm install` — Installed 284 packages (generated `package-lock.json`).
- `npm run format:check` — Passed (all matched files use Prettier code style).
- `npm run lint` — Passed (`eslint src tests`, 0 errors/warnings).
- `npm run typecheck` — Passed (`tsc --noEmit`, 0 errors).
- `npm test` — Passed (`tests/smoke.test.tsx`: 1 file, 1 test passed).
- `npm run build` — Passed (`tsc -b && vite build`: 32 modules transformed, emitted `dist/index.html`, CSS, and JS bundles).
- `npm run dev` — Verified Vite dev server started and served HTTP `200` on `http://localhost:5173/` (and `5174` on clean stop check), then stopped.
- Adjustment: Added `*.tsbuildinfo` to `.gitignore` so `tsc -b` incremental build cache files are not committed.
