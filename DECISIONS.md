# QuoteTrail Architectural Decisions

## 2026-12-12 — Phase 0: Project location and initial setup

- **Workspace root placement**: Placed `package.json`, `src/`, `tests/`, and docs directly at the workspace root (`BuildX/`) alongside `QuoteTrail_Build_Prompt.md` and `changes.md` rather than nesting another `quotetrail/` subfolder, so `npm run dev`, `npm test`, and `npm run build` execute directly from the workspace root.
- **No external CSS framework**: Used plain CSS with CSS variables in `src/styles/tokens.css` and `src/styles/app.css` as specified in Section 9.
- **Zero-dependency state & validation plan**: Using React `useReducer` + context/hooks for app state and planning a zero-dependency TypeScript validator in Phase 7 instead of adding extra packages outside Section 9.
- **ESLint + TypeScript strict**: Configured `@typescript-eslint/no-explicit-any: error` and `tsconfig.json` `strict: true` with `noUncheckedIndexedAccess: true` to enforce code quality from Phase 0.
