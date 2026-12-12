# QuoteTrail

> QuoteTrail turns a vague client request into a draft brief that the freelancer can verify, send, and later use to check new requests.

**Core rule:** Every line in the brief is either a verbatim quote from the client's request or a question. QuoteTrail never invents requirements, prices, hours, or dates. Any quote not found verbatim in the pasted text is dropped by code.

## Quick Start

```bash
npm install
npm run dev
```

Open the local Vite URL printed in your terminal. With AI enhancer off (the default), QuoteTrail runs 100% locally in your browser with zero network requests after load.

## Scripts

- `npm run dev` — Start Vite development server
- `npm test` — Run all Vitest unit, property (`fast-check`), regression, and UI tests
- `npm run build` — Typecheck (`tsc -b`) and build static production bundle (`dist/`)
- `npm run preview` — Preview the static production build locally
- `npm run lint` — Run ESLint (`eslint src tests`)
- `npm run typecheck` — Run TypeScript strict compiler check (`tsc --noEmit`)
- `npm run format:check` — Verify Prettier code formatting

## Architecture Overview

- `src/engine/` — Pure, deterministic TypeScript analysis engine with zero React or DOM imports and no ambient time/randomness:
  - `packs/*.json` — Reviewable lexicon packs (core web, branding/design, video, copywriting, mobile, social, Hinglish, Tamil transliteration). `lexicon.json` remains the legacy essentials source.
  - `lexicon.ts` — Deterministic pack merge (`custom > non-core pack > core-web`), pack catalogue, literal-data validation (I12).
  - `scan.ts` — Unicode-boundary, case-insensitive literal scanner on raw UTF-16 offsets with longest-match overlap resolution and URL-slug exclusion.
  - `parse.ts` — Plain-text, WhatsApp, and email parsing with quoted-reply/header separation and client-region calculation (I9).
  - `analyze.ts` — 5-part brief generator (`confirmed`, `unclear`, `missing`, `deliverables`, `questions`), choice options, and Quote Trail creation.
  - `verify.ts` — `verifyQuote` & `verifyBrief` enforcing I1, I9, and I10 across raw inputs, reply history, chosen answers, and trail events.
  - `rank.ts` & `top5.ts` — Blocker priority ranking and single-paragraph Top-5 client message builder.
  - `answerCheck.ts` & `gate.ts` — Heuristic reply classifier (`settled`, `partial`, `deflected`, `conflicts`, `open`), lettered choice replies, and Ready-to-quote gate.
  - `snapshot.ts` — Versioned Agreement Snapshot formatter ending with `Reply YES if this matches.`, plus confirmation classification.
  - `scopeGuard.ts` — Later-request comparator labelled `Not covered by any confirmed line` (`suggestions`), framing signals, and neutral reply drafts (I11).
  - `templates.ts` — Neutral nudge and pushback templates (I11, I13).
- `src/storage/` — Versioned `localStorage` persistence (`schemaVersion: 2`) with automatic in-memory fallback (`local.ts`), v1→v2 migration (`migrate.ts`), and `.txt`, `.md`, and `.json` export/import with I1/I9/I10 re-verification (`export.ts`). Old schema v1 project files still import; v2 files round-trip.
- `src/ai/` — Optional, default-OFF AI enhancer (`enhancer.ts`, `prompt.ts`, `providers.ts`) requiring explicit user consent, memory-only API keys, strict schema/I3 validation, and automatic fallback to the rule engine on any bad quote or failure.
- `src/voice/` — Optional Web Speech API (`SpeechRecognition`) controller (`speech.ts`) with browser feature detection.
- `src/ui/` & `src/styles/` — Accessible, responsive React 18 UI with CSS variables supporting system/light/dark themes, two-way click-to-prove highlights, speaker-aware chat bubbles, choice chips, Quote Trail, snapshot confirmation, follow-up templates, and lexicon settings.

## Core Invariants

1. **I1 Quote integrity:** For every item with a `quote`, `raw.slice(span[0], span[1]) === quote`; failures are dropped by `verifyBrief`.
2. **I2 No invention:** Briefs contain only verified quotes, questions, reasons, readings labelled `"not facts"`, and `TBC` items.
3. **I3 No invented numbers:** Never outputs prices, hours, days, or percentages not present in the client's text.
4. **I4 Suggestions labelled:** Reading Spread displays `"Possible readings (not facts)"`; Scope Guard displays `"Not covered by any confirmed line"`.
5. **I5 Freelancer decides:** All sections and statuses are editable/overridable; nothing is sent automatically.
6. **I6 Privacy by default:** Zero network requests when AI enhancer is off.
7. **I7 Determinism:** Identical inputs always yield identical outputs with AI off.
8. **I8 Graceful fallback:** Storage, AI, or voice failures never block the rule engine.
9. **I9 Client-only quotes:** Only client-authored regions (after speaker mapping and quoted-reply removal) can become quotes; messages marked `me`, `ignored`, or `unknown` are never quoted.
10. **I10 Trail re-verification:** Every Quote Trail event is re-checked against the source text (`raw` for requests, the stored reply for answers/confirmations); invalid events and chosen answers are dropped.
11. **I11 Neutral wording:** Signals are labelled as signals, and nudge/pushback/scope drafts ask questions instead of asserting scope, effort, cost, or blame.
12. **I12 Lexicon as literal data:** Word packs and custom words are literal phrase lists, validated as data and never executed as code.
13. **I13 No legal/authority claims:** Output never claims legal authority, entitlement, contract terms, or that the freelancer is “right”.

## Deployment (Static Build)

`npm run build` produces a static bundle in `dist/` with zero backend dependencies:

- **Vercel:** Connect the repo, set build command to `npm run build` and output directory to `dist`.
- **Netlify:** Connect the repo (or run `netlify deploy --prod --dir=dist`), build command `npm run build`, publish directory `dist`.
- **GitHub Pages:** Build `dist/` and publish the static directory (e.g., via `actions/deploy-pages`), setting `base` in `vite.config.ts` if hosted under a repository subpath.

## Limitations

- **Pack-based lexicon:** Risk words, deliverable nouns, and essential patterns are literal phrase lists per pack. The core-web pack is English-first; Hinglish and Tamil-transliteration packs cover some mixed-language phrasing, and custom words cover local usage. Mixed-language inputs still extract known tokens without crashing and display a notice when zero risk words are matched.
- **Heuristic Answer Check:** Reply classification (`Settled`, `Partial`, `Deflected`, `Conflicts`) uses deterministic pattern matching rather than semantic NLU; freelancers can always override any item's status manually.
- **Voice input browser support:** Web Speech API dictation (`SpeechRecognition` / `webkitSpeechRecognition`) is supported in Chrome and Edge; unsupported browsers hide the microphone button and show a focusable/hoverable notice.

## Demo Script

See [demo/requests.md](demo/requests.md) for all 10 regression inputs, V2 speaker/snapshot flows, and 3 reply samples, and [demo/demo-script.md](demo/demo-script.md) for the 3-minute offline demo walkthrough.
