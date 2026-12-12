# QuoteTrail: Full Build Prompt (PRD + Requirements)

> Paste this whole document into your AI coding tool (Claude Code, Cursor, etc.) as the first message. It is self-contained. Build in the phases given in Section 14, and stop for review at the end of each phase.

---

## 0. Your role and how to work

You are a senior full-stack engineer building **QuoteTrail**, a browser-only web app, from scratch.

Working rules:

1. Read this whole document before writing code.
2. Build in the phases in Section 14, in order. At the end of each phase: run the tests, run the app, summarise what works, list anything you deliberately skipped, then continue to the next phase unless a blocker needs my decision.
3. Do not ask questions you can answer from this document. If something is truly ambiguous, pick the simplest option that preserves the invariants in Section 3, and record the choice in `DECISIONS.md`.
4. Keep the engine (all analysis logic) as **pure, deterministic TypeScript functions with no React or DOM imports**, so it can be tested in isolation.
5. Commit after each phase with a clear message.
6. Do not add a backend, accounts, analytics, telemetry or any network call, except the optional AI enhancer in Phase 7 (off by default).
7. Do not add dependencies beyond those listed in Section 9 without recording the reason in `DECISIONS.md`.

---

## 1. Product summary

**QuoteTrail** (formerly BriefReady) helps a freelancer who receives a vague client request, such as "Build a modern website quickly.", turn it into a **draft brief** that can be verified, sent to the client, and later used to check new requests.

Core rule, which everything else follows from:

> **Every line in the brief is either a verbatim quote from the client's request or a question. The tool never invents a requirement. A quote that is not found in the pasted text is dropped by code.**

The tool serves the **freelancer**, who pastes the request. The client never needs an account or a link.

Tagline: *QuoteTrail turns a vague client request into a brief that the freelancer can verify, send, and later use to check new requests.*

---

## 2. Problem and goals

### Problem
Clients send requests by chat or email that omit pages, features, content, deadline and the definition of done. Builder and client then expect different results. The same sentence supports very different projects ("a 3-page site" versus "a custom web app"), and the difference usually appears only after work has started.

### Target user
Freelancers and small teams who receive requests by chat or email, mainly web and app work.

### User pain points the product must address
1. **Vague words** ("modern", "quickly", "like Uber") hide different expectations.
2. **Long question lists** get skimmed or ignored by clients.
3. **Non-answers** ("you decide", "ASAP") read like answers but settle nothing.
4. **No baseline**: a mid-project "also add a blog" has no agreed record to compare against.
5. **Messy input**: multi-message chats, mixed languages, voice notes.

### Goals
- G1. Produce a useful draft brief from a pasted request in under one second, with no network.
- G2. Guarantee that every quote in the brief exists verbatim in the input.
- G3. Ask the client a short, ranked set of questions, as one copyable message.
- G4. Check whether the client's reply actually settles each question.
- G5. Produce an agreement snapshot the client can confirm with one word.
- G6. Later, flag new requests that no confirmed line covers.

### Non-goals (do not build)
Accounts or login, email sending, shared links, integrations, payments, pricing or time estimates, technology or stack suggestions, completeness percentages or scores, a backend or database, multi-user features, a mobile app.

---

## 3. Invariants (must hold everywhere; test them)

- **I1 Quote integrity.** For every item with a `quote`, `raw.slice(span[0], span[1]) === quote`. Any item that fails is removed before display.
- **I2 No invention.** The brief contains only: verified quotes, questions, reasons, readings (labelled "not facts"), and items marked TBC.
- **I3 No numbers the client did not give.** Never output price, hour, day or cost figures that are not in the input.
- **I4 Suggestions are labelled.** Readings carry the label "Possible readings (not facts)". Scope Guard output carries "Not covered by any confirmed line".
- **I5 Freelancer decides.** The tool never decides scope, price, deadline or technology. Every section is editable, and nothing is "sent" without the user copying it.
- **I6 Privacy by default.** With AI off, no input leaves the browser.
- **I7 Determinism.** With AI off, the same input always gives the same output.
- **I8 Graceful fallback.** If any optional layer (AI, voice, storage) fails, the rule engine's result is still shown.

---

## 4. The brief (output structure)

A draft brief has exactly five parts:

1. **Confirmed requirements**, each with its exact quote.
2. **Unclear wording**, each with the quote, why it is unclear, and a fixing question.
3. **Missing decisions**: Deadline, Pages, Content owner, Definition of done. These are always evaluated, even if the request never hints at them.
4. **Deliverables checklist**, limited to items found in the request. Unknowns are marked **TBC**.
5. **Questions for the client**, one per unclear or missing item.

Status chips: `CONFIRMED`, `UNCLEAR`, `MISSING`, `QUESTION`. Chips always show text, never colour alone.

Worked example, input: `Build a modern website quickly.`

| Part | Output |
|---|---|
| Confirmed | "website" (quoted from the request) |
| Unclear | "modern": reason: style word with no visual definition; question: "Can you share 2 or 3 sites you like, and what you like about them?" |
| Unclear | "quickly": reason: no date given; question: "By what date do you need this live?" |
| Missing | Deadline, Pages, Content owner, Definition of done, each with its question |
| Deliverables | `website`, with pages, features and content as TBC |
| Questions | One per unclear or missing item (6 in this example) |

"Modern" and "quickly" must always land in Unclear.

---

## 5. Functional requirements

Priority: **P0** must ship, **P1** should ship, **P2** stretch.

### F1. Paste box and generate (P0)
- Large textarea, placeholder with a sample request, a **Generate brief** button, a **Clear** button, and a **Load sample** menu with the demo inputs from Section 12.
- Accept multi-line, multi-message pasted chats. Do not modify the raw text; all analysis uses offsets into it.
- Empty or whitespace-only input shows a friendly message and creates nothing.
- Very long input (over 20,000 characters) shows a notice but still works.

### F2. Brief view with editing and copy (P0)
- Five sections as in Section 4, each collapsible.
- Every item is editable (question text, reason, deliverable text) and deletable. Editing a **quote** is not allowed; to change a quote the user must delete the item.
- The user can add a manual question or deliverable. Manual items are visually marked "added by you" and carry no quote.
- **Copy section** and **Copy whole brief** buttons give plain text. Copy confirmation is announced to screen readers.

### F3. Rule engine (P0)
See Section 7 for the algorithm. Requirements:
- A JSON lexicon (`lexicon.json`) holds about 15 risk words with readings and fixing questions, the four essentials, deliverable nouns, and deflection patterns.
- All matching is case-insensitive and word-bounded, and works on the raw text offsets.
- Matches overlapping the same span are merged, and the longest phrase wins.
- If a phrase is matched twice, show one item with the first span and a count.

### F4. Quote verifier (P0)
- A function `verifyBrief(brief)` checks I1 for every item and removes failures. It returns the cleaned brief plus a list of dropped item ids for logging.
- Run it after the rule engine, after any AI enhancement, and after any user edit that touches data.

### F5. Click-to-prove highlight (P0)
- Clicking a quote item scrolls to and highlights its span in the original message. Clicking a highlight in the message scrolls to its item.
- Hovering shows a tooltip "Exact words from the client".
- Highlights are accessible (keyboard focusable, not colour alone).

### F6. Risk-word warnings with fixing questions (P0)
Each risk word match shows a warning with the reason and the fixing question (see lexicon, Section 8).

### F7. Reading Spread (P1)
- For each risk word, show 2 to 3 possible readings as **scope tiers** (for example "a 3-page site" versus "a custom web app").
- Heading must read: **Possible readings (not facts)**.
- Never include time or price figures (I3).

### F8. Top-5 message (P1)
- Rank the open blockers (algorithm in Section 7.5), take the top 5, and assemble **one paragraph** the freelancer can copy and send. Questions are numbered inline.
- Start: `Hi, before I start I need to confirm a few things:`. End: `Thanks, once I have these I'll send you a short summary to confirm.`
- The user can edit the text before copying.
- If there are fewer than 5 blockers, include all of them. If there are none, show "No blocking questions".

### F9. Answer Check (P1)
- A second paste box: "Paste the client's reply".
- For every open question, classify the reply as **Settled**, **Partial**, **Deflected** or **Conflicts** (algorithm in Section 7.6), and show the reason and the matched text from the reply.
- Settled answers can be attached to the item. The user can override any status manually.
- Replies may be pasted multiple times; the latest classification per item wins, and the history is kept in storage.

### F10. Ready-to-quote gate (P1)
- A bar at the top: **"Ready to quote"** (green, with text) when no blockers remain, otherwise **"Not ready: N open blockers"** with the list.
- Never show a percentage or score.
- Blockers are items of kind `unclear` or `missing` whose status is not `settled`.

### F11. Agreement Snapshot (P1)
- Lists the confirmed lines, each with its quote and any settled answer (with its reply quote), then ends with the exact sentence: **Reply YES if this matches.**
- Export as text or Markdown, copy to clipboard.
- A snapshot is versioned (v1, v2) and each version is saved in storage with a timestamp.

### F12. Scope Guard (P2)
- Third paste box: "Paste a later request".
- Compare it with the confirmed lines (and settled answers). Show new items found in the later request (nouns, features, counts) that no confirmed line covers.
- Output heading: **"Not covered by any confirmed line"** with the label "suggestions".
- Never say "out of scope", "extra charge" or give any cost or time figure.

### F13. Storage and export (P0)
- Save the current project automatically to `localStorage` (or IndexedDB if size demands). Support several projects: a project list with rename and delete.
- Versioned storage schema with migration stub (`schemaVersion`).
- **Export** the brief to `.txt` and `.md`. **Import** a previously exported project JSON.
- A **Clear all data** button with an in-page confirmation (not `window.confirm`).
- If storage is unavailable or full, the app still works in memory and shows a small notice.

### F14. Optional AI enhancer (P2, off by default)
See Section 10.

### F15. Optional voice input (P2)
- Microphone button using the Web Speech API (`SpeechRecognition`) that appends transcript text to the paste box.
- Feature-detect. If unsupported, hide the button and show a short note on hover or focus. Never block the rest of the app.

---

## 6. Non-functional requirements

- **Performance:** analysis of a 2,000-character input finishes in under 100 ms.
- **Offline:** after first load the app works offline (static build; a service worker is optional).
- **Accessibility:** WCAG 2.1 AA target. Full keyboard use, visible focus, labels on all controls, `aria-live` for copy confirmations and gate changes, colour never the only signal, contrast of at least 4.5:1.
- **Responsive:** usable at 360 px wide and up. Two columns at 1024 px and wider (message on the left, brief on the right), stacked below.
- **Themes:** respect `prefers-color-scheme`, with a manual toggle.
- **Browser support:** current Chrome, Edge, Firefox and Safari. Voice is Chrome and Edge only.
- **Privacy:** no cookies, no analytics, no third-party scripts or fonts. System font stack.
- **i18n:** UI is English. Input may be any language; the lexicon is English-first. When no English risk words are found, show: "No known risk words found. Language support is English-first."
- **Code quality:** TypeScript `strict`, ESLint, Prettier, no `any` without a comment.

---

## 7. Engine specification

### 7.1 Types

```ts
export type Kind = "confirmed" | "unclear" | "missing";
export type AnswerType = "date" | "count" | "person" | "criteria";
export type Status = "open" | "settled" | "partial" | "deflected" | "conflicts";

export interface Item {
  id: string;
  kind: Kind;
  label: string;                 // e.g. "modern", "Deadline"
  quote?: string;                // verbatim from raw; absent for missing/manual
  span?: [number, number];       // offsets into raw
  reason?: string;
  readings?: string[];           // 2-3, labelled "not facts" in UI
  question?: string;
  answerType?: AnswerType;
  status: Status;                // confirmed items use "settled"
  answer?: { text: string; span: [number, number] }; // quote from reply
  manual?: boolean;
  priority: number;              // blocker weight, higher = ask first
}

export interface Deliverable { id: string; text: string; tbc: boolean; sourceItemId?: string }

export interface Brief {
  id: string;
  raw: string;
  replyHistory: { at: string; text: string }[];
  items: Item[];
  deliverables: Deliverable[];
  snapshots: { version: number; at: string; text: string }[];
  createdAt: string;
  updatedAt: string;
}
```

### 7.2 Pipeline

`analyze(raw: string, lexicon: Lexicon): Brief`

1. **Scan** the raw text for lexicon matches using word-bounded, case-insensitive regexes. Record `[start, end]` and slice `quote = raw.slice(start, end)` (never reconstruct the quote from a normalised string).
2. **Risk words** → `unclear` items (reason, readings, question from the lexicon).
3. **Deliverable nouns** (website, landing page, app, logo, blog, online store, dashboard, login, payment, booking, and so on) → `confirmed` items and deliverables with `tbc: false`.
4. **Explicit facts** by pattern → `confirmed` items:
   - counts: `\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(pages?|sections?|screens?|languages?|revisions?)\b`
   - dates and durations: `by <weekday|date>`, `in N days|weeks`, `before <date>`, `deadline`, `ASAP` is **not** a date (it is a risk word).
5. **Essentials** (Deadline, Pages, Content owner, Definition of done): if a confirming pattern is found, produce a `confirmed` item with its quote; otherwise produce a `missing` item with the essential's question. Essentials are evaluated always.
6. **Deliverables**: from step 3. Add TBC placeholders only for the ones the request implies by a found noun (for a website: "Pages: TBC", "Features: TBC", "Content: TBC"). Never add a deliverable that no noun implies.
7. **Questions**: each `unclear` or `missing` item gets exactly one question.
8. **Merge and dedupe**, assign stable ids (hash of label and span), compute priorities (7.5), run `verifyBrief`.

### 7.3 Verification

```ts
export function verifyBrief(b: Brief): { brief: Brief; dropped: string[] }
```
An item with `quote` and `span` passes only if `b.raw.slice(span[0], span[1]) === quote`. For answers, the same check applies against the reply text that produced them.

### 7.4 Quote selection rule
Use the **shortest span that carries the meaning**: the matched word or phrase, not the whole sentence. For explicit facts, the matched fact (for example "3 pages").

### 7.5 Ranking (for Top-5)
`priority = base + severity`, where base is 100 for essentials, 60 for risk words, 0 for manual. Use the lexicon `severity` (1 to 5) and these tie-breakers: Deadline, Pages, Content owner, Definition of done, then risk words by severity, then order in the text. Take the first 5 open blockers.

### 7.6 Answer Check algorithm
For each open item in order of priority, run against the reply text:

1. **Deflected** if the reply segment for that item matches any deflection pattern (`you decide`, `up to you`, `whatever (works|you think)`, `asap`, `as soon as possible`, `not sure`, `don't know`, `anything is fine`, `surprise me`, `later`, `tbd`) and no typed value is found.
2. **Settled** if a value of the item's `answerType` is present:
   - `date`: a concrete date, weekday, or duration (`by Friday`, `15 March`, `in 3 weeks`).
   - `count`: a number or a list of page names (`home, about, contact`).
   - `person`: a first-person ownership statement (`I will provide`, `we will write`) or a named owner or role.
   - `criteria`: at least 8 words containing a verifiable condition (`done when`, `approved by`, `should be able to`) or a bullet list.
3. **Conflicts** if the value contradicts a confirmed quote or earlier settled answer (for example confirmed "3 pages", reply "8 pages", or two different dates).
4. **Partial** if the reply references the topic (keyword overlap with the item label or question) but no typed value is found.
5. Otherwise the item stays **open**.

How to map the reply to items: first try explicit numbering (`1)`, `1.`, `Q1`); otherwise search the whole reply per item. Return the matched span and a one-line reason for each result so the user can see why. The user can override.

Do not use AI for Answer Check in the default path.

### 7.7 Gate
`blockers(brief) = items.filter(i => i.kind !== "confirmed" && i.status !== "settled")`. Ready when the list is empty.

### 7.8 Scope Guard algorithm
1. Run the same scan (7.2, steps 1 to 4) on the later request to extract its nouns, features and counts.
2. For each extracted item, check whether any confirmed line or settled answer covers it: same lexicon noun, or the same count and unit, or word overlap of at least one significant (non-stopword) token with a confirmed quote.
3. Items with no match go to **"Not covered by any confirmed line"**, each with its quote from the later request (verified against that text). Items that match show which confirmed line covers them.
4. If the same noun appears with a different count (confirmed "3 pages", later "5 pages"), flag it as "differs from confirmed line".

---

## 8. Lexicon (seed content; store as `lexicon.json`, extend if useful)

Risk words (case-insensitive; synonyms allowed). Each has `severity` (1 to 5), `reason`, `readings` (2 to 3, tier labels with no time or price), and `question`.

| Word or phrase | Sev | Reason | Possible readings (not facts) | Fixing question |
|---|---|---|---|---|
| modern | 3 | A style word with no visual definition | Clean, minimal template look; Custom designed look with brand styling; Trend-heavy animated look | Can you share 2 or 3 sites you like, and what you like about each? |
| quickly / fast / asap / urgent | 5 | No date is given | A launch-ready basic site; A phased release with a first version; A full build on a compressed timeline | By what date do you need this live, and is there a fixed event behind it? |
| simple | 3 | "Simple" hides how many features it needs | A single page; A few static pages; A site with one interactive feature | Which 3 things must it do, and what is not needed? |
| like Uber / like Amazon / like Airbnb | 5 | Names a large product with many features | A look and feel only; One core flow of that product; A full marketplace system | Which exact features of that product do you want? |
| user-friendly / easy to use | 3 | No measurable meaning | Clear navigation on a basic site; Guided flows with onboarding; Accessibility-focused design | Who will use it, and what is the one task they must finish easily? |
| professional | 2 | Style and quality are undefined | Standard business template; Custom branded design | Do you have a logo, colours or brand guide? |
| SEO / SEO-friendly | 3 | Scope of SEO work is undefined | Basic on-page settings; Content and keyword planning; Ongoing optimisation | Which pages and keywords matter, and is ongoing SEO part of this? |
| responsive / mobile | 2 | Level of device support is undefined | Works on phones and desktops; A separate mobile layout; A dedicated mobile app | Which devices and browsers must it work on? |
| e-commerce / store / shop | 4 | Size of the store is undefined | A few products with simple checkout; A catalogue with inventory; A full store with accounts and shipping | How many products, which payment methods, and who handles shipping? |
| dashboard | 3 | Contents and data source are undefined | A static summary page; Charts from one data source; A full admin area with roles | What data, from where, and who sees it? |
| integrate / integration | 4 | Which systems are not named | One embedded widget; One data connection; Multiple two-way integrations | Which systems must it connect to, and what flows between them? |
| AI / smart / automated | 4 | Capability is undefined | A simple rule-based feature; A third-party AI service call; A custom trained model | What should the AI actually do, with what input and output? |
| secure | 3 | Level of security is undefined | Standard HTTPS and basic protection; Login and data protection; Compliance requirements | Is there personal or payment data, and any compliance requirement? |
| scalable | 3 | Expected load is undefined | A small site with few visitors; Moderate traffic; High-traffic architecture | How many users do you expect now and in a year? |
| full / complete / everything | 4 | "Full" has no boundary | The pages listed so far; A list to be agreed; Open-ended scope | Can you list what must be included for it to count as complete? |

Essentials (always evaluated). Each has a `confirmPatterns` list, `answerType`, `severity` 5, and a question:

| Essential | Answer type | Question |
|---|---|---|
| Deadline | date | What is the date you need this delivered, and is it fixed? |
| Pages | count | Which pages should the site include (for example home, about, services, contact)? |
| Content owner | person | Who will provide the text, images and logo, and by when? |
| Definition of done | criteria | What must be true for you to consider this finished and approved? |

Deliverable nouns (confirmed when found): website, web site, landing page, web app, app, mobile app, logo, brand, blog, store, shop, dashboard, login, sign-up, payment, booking, contact form, portfolio, newsletter, CMS.

Deflection patterns: listed in 7.6.

---

## 9. Tech stack and project structure

- **Language and build:** TypeScript (strict), Vite.
- **UI:** React 18 with function components and hooks. Plain CSS modules or a single small CSS file with CSS variables; no UI kit.
- **State:** React state plus a small store (`useReducer` or Zustand). Persist through a storage module.
- **Tests:** Vitest, React Testing Library, and `fast-check` for the property test.
- **Lint and format:** ESLint, Prettier.
- **Deploy:** static build (Vercel, Netlify or GitHub Pages) with a README section on how.

```
quotetrail/
  README.md  DECISIONS.md  CHANGELOG.md
  package.json  vite.config.ts  tsconfig.json
  src/
    engine/
      types.ts  lexicon.json  scan.ts  analyze.ts  verify.ts
      rank.ts  top5.ts  answerCheck.ts  gate.ts  snapshot.ts  scopeGuard.ts
    ai/        enhancer.ts  providers.ts      (Phase 7)
    voice/     speech.ts                       (Phase 8)
    storage/   local.ts  export.ts  migrate.ts
    ui/        App.tsx  PasteBox.tsx  BriefView.tsx  ItemCard.tsx  Highlighter.tsx
               GateBar.tsx  Top5.tsx  ReplyCheck.tsx  Snapshot.tsx  ScopeGuard.tsx
               ProjectList.tsx  Toast.tsx
    styles/    tokens.css  app.css
  tests/
    verify.test.ts  analyze.test.ts  rank.test.ts  answerCheck.test.ts
    gate.test.ts  snapshot.test.ts  scopeGuard.test.ts  storage.test.ts  property.test.ts
  demo/requests.md   (the Section 12 inputs and expected results)
```

---

## 10. Optional AI enhancer (Phase 7; default OFF)

Purpose: improve wording of questions and readings, and catch risk phrases the lexicon missed. **It may never bypass the verifier.**

- A visible **AI enhancer** toggle, off by default. Turning it on opens an in-page notice: "Your pasted text will be sent to the model provider you configure. Turn this off to keep everything in your browser." The user must accept before any network call.
- Provider-agnostic interface: `interface Enhancer { enhance(raw: string, base: Brief): Promise<Brief> }`. The user supplies their own API key at runtime. **Keep the key in memory only**, never in storage or logs.
- The model must return JSON matching the `Brief` item shape. Validate with a schema (for example Zod). Run `verifyBrief`. If validation or verification fails for any reason (including network errors or timeouts), **discard the AI output and keep the rule-engine result**, and show a small notice "AI result rejected; using rule-based result".
- AI can add `unclear` items and better questions, but every quote it returns must pass I1. It cannot add `confirmed` items without a verified quote.
- Prompt for the model (store in `ai/prompt.ts`): "You are given a client request. Return only JSON. Add items only with an exact verbatim quote from the request. Never add requirements, prices, times or technologies. Every item needs a question."

---

## 11. UI/UX specification

**Layout:** header (logo text "QuoteTrail", project name, theme toggle, project list), gate bar under the header, then two columns:

- **Left:** tabs "Request", "Reply", "Later request". The Request tab shows the paste box and, after generating, the same text with highlights.
- **Right:** the brief (five collapsible sections), then **Top-5 message** and **Agreement Snapshot** panels.

**Interaction details**
- Item card: chip (`CONFIRMED`, `UNCLEAR`, `MISSING`, `QUESTION`), label, quote in a quote block, reason, readings (collapsed under "Possible readings (not facts)"), the question as an editable field, a status control (Open, Settled, Partial, Deflected, Conflicts), and **Show in message**.
- Gate bar always visible and sticky. Changes are announced with `aria-live="polite"`.
- Copy buttons show "Copied" for 2 seconds.
- Empty states for each panel, with a one-line hint.
- Tone of microcopy: plain, calm, no hype.

**Visual design**
- Clean and modern, restrained palette, one accent colour, status chips with icon plus text, quote blocks with a left border. System font stack. Respect dark mode.

---

## 12. Demo inputs and expected results (use as regression tests and sample menu)

1. `Build a modern website quickly.` Expected: confirmed "website"; unclear "modern", "quickly"; missing Deadline, Pages, Content owner, Definition of done; 6 questions; Top-5 contains 5.
2. `I need a simple online store like Amazon, ASAP.` Expected: confirmed "online store" (and "store" is not duplicated); unclear "simple", "like Amazon", "ASAP"; missing Pages, Content owner, Definition of done, Deadline.
3. `Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.` Expected: confirmed "3-page" (Pages), "by 15 January" (Deadline), "I'll send the photos and text" (Content owner); missing Definition of done only; no "unclear" items.
4. A multi-message chat (5 short messages, including a changed mind midway). Expected: all quotes verify; duplicates merged.
5. Input in Hinglish or Tamil mixed with English words ("website venum, modern ah irukanum"). Expected: no crash, English risk words still found, language note shown.
6. Input with extra whitespace, emoji and URLs. Expected: quote integrity holds.
7. Input with no risk words ("Add a contact form to the existing site"). Expected: confirmed "contact form"; missing essentials.
8. Very short input: `website`. Expected: confirmed "website"; four missing essentials.

Reply samples for Answer Check:
- `ASAP, you decide.` → Deadline: Deflected.
- `By 20 February. Pages: home, about, contact. I'll send the content.` → Deadline: Settled; Pages: Settled; Content owner: Settled; Definition of done: Open.
- `Actually 8 pages, not 3.` against confirmed "3 pages" → Pages: Conflicts.

---

## 13. Testing requirements

- **Unit:** verifier (including a tampered quote), lexicon matching and longest-match merge, essentials detection, ranking and Top-5 assembly, Answer Check on each reply sample above, gate logic, snapshot text (must end with "Reply YES if this matches."), Scope Guard differences.
- **Property test** (`fast-check`): for random strings built from the lexicon words plus noise, every item's quote satisfies I1 and the brief never contains digits that are not in the input, except item counts and ids (I3).
- **Regression:** run all Section 12 inputs and assert on the expected structure.
- **UI tests:** copy buttons, highlight toggling, gate changes, storage round-trip, export and import.
- **Manual accessibility check:** keyboard-only pass and a screen-reader pass on the gate and copy confirmations.
- A single command `npm test` must run everything. CI (GitHub Actions) runs lint, typecheck, test and build.

---

## 14. Phases and definition of done

| Phase | Build | Done when |
|---|---|---|
| 0. Setup | Repo, tooling, types, lexicon skeleton, demo inputs, CI | `npm run dev`, `npm test` and `npm run build` all work |
| 1. Core brief (F1, F2, F3 basic, F13 basic) | Paste, analyze, five sections, editing, copy, autosave | Demo input 1 gives the exact expected structure |
| 2. Verifier and highlights (F4, F5) | `verifyBrief`, click-to-prove both ways | The tampered-quote test passes, and clicking highlights the source |
| 3. Risk words, Reading Spread, Top-5 (F6, F7, F8) | Full lexicon, readings, ranking, send-ready paragraph | One click copies a message with 5 numbered questions |
| 4. Answer Check and gate (F9, F10) | Reply box, classification, statuses, gate | All reply samples in Section 12 classify as expected; gate turns green only with no blockers |
| 5. Agreement Snapshot and export (F11, F13) | Snapshot versions, `.txt` and `.md` export, import, project list | A snapshot pastes cleanly into a chat and ends with the required sentence |
| 6. Scope Guard (F12) | Later-request comparison | Output is labelled "Not covered by any confirmed line" and contains no cost or time words |
| 7. AI enhancer (F14) | Optional layer with consent, schema check, verifier, fallback | A fake provider returning a bad quote is rejected in a test |
| 8. Voice (F15) | Web Speech input | Appends text; hidden if unsupported |
| 9. Polish | Accessibility pass, dark mode, README, deploy, demo script | Lighthouse accessibility at least 95; 3-minute demo runs offline |

Cut line if time runs short: ship Phases 0 to 5, then 6, then 7 to 9 in that order.

---

## 15. Deliverables

1. The working app in the repo structure above.
2. `README.md` with setup, scripts, architecture overview, the invariants, and how to deploy.
3. `DECISIONS.md` with every judgment call you made.
4. `demo/requests.md` and a **3-minute demo script** covering: paste the sample, click a quote to prove it, show Reading Spread, copy Top-5, paste a vague reply (gate stays red), paste a good reply (gate turns green), copy the Agreement Snapshot, optionally run Scope Guard.
5. A short **limitations** section in the README: English-first lexicon, rule-based Answer Check is heuristic and the user can override, voice is Chrome and Edge only.

---

## 16. Acceptance checklist (final)

- [ ] Every displayed quote exists verbatim in the input (property test passes).
- [ ] "modern" and "quickly" always land in Unclear for demo input 1.
- [ ] The four essentials are always evaluated.
- [ ] No price, hour, day or percentage appears unless the client wrote it.
- [ ] Readings are labelled "not facts"; Scope Guard output is labelled "Not covered by any confirmed line".
- [ ] The gate lists open blockers and never shows a percentage.
- [ ] The snapshot ends with "Reply YES if this matches."
- [ ] With AI off, there are zero network requests after load.
- [ ] A rejected AI result falls back to the rule engine's result.
- [ ] Keyboard-only use works; status is never colour alone.
- [ ] `npm test`, lint, typecheck and build are all green.
