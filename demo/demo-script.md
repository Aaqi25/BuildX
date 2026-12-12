# QuoteTrail — 3-Minute Offline Demo Script

This script walks through QuoteTrail end-to-end in roughly 3 minutes with **zero network calls** (AI enhancer off).

## Pre-Demo Prep

1. Run `npm run dev` (or open a deployed static build of `dist/`).
2. Confirm the **AI enhancer** toggle is **OFF**.
3. Optional proof of offline execution: open Browser DevTools -> **Network** tab -> set throttling to **Offline** (or watch the Network log stay empty throughout the demo).

---

## Minute-by-Minute Walkthrough

### 0:00 – 0:20 | Intro & Privacy Baseline
- **Say:** *"Clients send vague messages like 'Build a modern website quickly.' QuoteTrail turns that into a draft brief in the browser—every line is either a verbatim quote from the client or a question to ask."*
- **Show:** Point out the clean two-column layout, the **AI enhancer** toggle (OFF by default), and the **Offline / Network** tab showing zero requests.

### 0:20 – 0:45 | 1. Paste the Sample & Generate Brief
- **Action:** Open **Load sample** and choose **`1. Vague website request`** (or paste `Build a modern website quickly.`). Click **Generate brief**.
- **Point out:**
  - **Confirmed requirements:** `"website"` (verbatim quote).
  - **Unclear wording:** `"modern"` and `"quickly"`, each with a clear reason and fixing question.
  - **Missing decisions:** all four essentials (`Deadline`, `Pages`, `Content owner`, `Definition of done`) are always evaluated.
  - **Deliverables checklist:** `website` plus `TBC` placeholders only for implied unknowns.
  - **Questions for the client:** 6 total questions.
  - **Sticky Gate Bar:** reads **`Not ready: 6 open blockers`** (never a percentage).

### 0:45 – 1:05 | 2. Click a Quote to Prove It (Bidirectional Highlight)
- **Action:** Click **Show in message** on the `"modern"` item card (or click the quote block).
- **Point out:** The left-hand request pane scrolls to and highlights `"modern"` in the exact original text. Hover to show the **`Exact words from the client`** tooltip.
- **Action:** Click the `"quickly"` highlight inside the left-hand message pane.
- **Point out:** Selection jumps back to the `"quickly"` card in the brief on the right—confirming Invariant I1 (`raw.slice(span[0], span[1]) === quote`).

### 1:05 – 1:25 | 3. Show Reading Spread
- **Action:** On the `"modern"` card, expand **`Possible readings (not facts)`**.
- **Point out:** QuoteTrail lists 2–3 concrete scope tiers (for example, clean template look vs. custom brand styling vs. trend-heavy animated look) clearly labelled **`(not facts)`** and containing **zero invented prices or timelines**.

### 1:25 – 1:45 | 4. Copy Top-5 Message
- **Action:** Scroll to the **Top-5 message** panel.
- **Point out:** Instead of overwhelming the client with 6+ items, QuoteTrail ranks the blockers (essentials + highest-severity risk words first) into **one send-ready paragraph** starting with `Hi, before I start I need to confirm a few things:` and ending with `Thanks, once I have these I'll send you a short summary to confirm.`.
- **Action:** Click **Copy** (point out the `"Copied"` confirmation).

### 1:45 – 2:05 | 5. Paste a Vague Reply (Gate Stays Not-Ready)
- **Action:** Switch to the **Reply** tab on the left and paste:
  ```text
  ASAP, you decide.
  ```
  Run Answer Check.
- **Point out:**
  - **`Deadline`** (and/or `"quickly"`) classifies as **`Deflected`** with the verbatim reply quote (`ASAP` / `you decide`).
  - The sticky gate bar **stays red / not-ready** (`Not ready: 6 open blockers`) because non-answers do not settle blockers.

### 2:05 – 2:30 | 6. Paste a Good Reply (Gate Turns Green)
- **Action:** Paste a concrete client reply that answers the blockers:
  ```text
  1) By 20 February, fixed launch date.
  2) Pages: home, about, contact.
  3) I'll send the photos and text by next Monday.
  4) Done when all 3 pages are live on our domain and approved by me.
  5) Clean minimal look like Stripe, focused on a 3-page brochure site.
  ```
  Run Answer Check. (If any remaining unclear item stays `Partial` or `Open`, demonstrate the manual status override dropdown—showing the freelancer always has final control.)
- **Point out:** Each settled item attaches its verbatim quote from the reply, and once no open blockers remain, the sticky gate bar flips to green: **`Ready to quote`**.

### 2:30 – 2:45 | 7. Copy Agreement Snapshot
- **Action:** Open/view the **Agreement Snapshot** panel on the right and click **Copy** (or export `.txt` / `.md`).
- **Point out:** Every confirmed line and settled reply quote is summarized in a versioned snapshot (`v1`, timestamped) ending with the exact line:
  > **`Reply YES if this matches.`**

### 2:45 – 3:00 | 8. Run Scope Guard Offline
- **Action:** Switch to the **Later request** tab on the left and paste a mid-project addition:
  ```text
  Also add a blog and make it 5 pages.
  ```
  Run Scope Guard.
- **Point out:**
  - Heading **`Not covered by any confirmed line`** (labelled **`suggestions`**) highlights **`blog`** with its verified quote from the later message.
  - **`5 pages`** is flagged as **`differs from confirmed line`** against the earlier 3-page confirmation.
  - Zero `"out of scope"`, cost, or hour estimates appear—giving the freelancer calm, factual evidence to discuss the change.

---

## V2 Add-On Walkthrough (optional, ~90 seconds)

### Speaker-aware paste (I9)
- **Action:** Load sample **9. WhatsApp chat (two speakers)** and click **Generate brief**.
- **Point out:** The request pane becomes chat bubbles. Only `Priya` (client) lines are quoted; the `Aaqil` question is visible but never quoted. Change `Priya` to **Me (I wrote it)** and click **Apply speaker roles** to prove the brief re-checks and drops those quotes.

### Choice questions and Quote Trail
- **Action:** On an unclear card, show the lettered **Choice options** ending with “write your own”. Optionally check a reply of `B`.
- **Point out:** Expand **Quote trail** to show `quoted`, `asked`, `answered`, and `snapshotted` events with timestamps. Trail quotes are re-verified on load/import (I10).

### Framing signals and neutral draft
- **Action:** In **Later request**, paste `Can we also just add a blog?` and click **Check later request**.
- **Point out:** `blog` is under **Not covered by any confirmed line**, and `just` appears under **Wording signals (not conclusions)**. Copy the **Draft reply (neutral wording)** — it asks rather than asserting.

### Snapshot confirmation, templates, and packs
- **Action:** Save a snapshot, paste `Yes, that matches.` under **Paste the client's confirmation**, and click **Check confirmation**.
- **Point out:** It is classified `confirmed`, and the snapshot gains a verified confirmation quote. Paste `Yes, but change the deadline.` to see the neutral follow-up.
- **Action:** Open **Follow-up templates** and copy the nudge; open **Word packs and custom words**, enable **Hinglish** or **Tamil transliteration**, and click **Apply word packs**.
- **Point out:** Packs are literal phrase data (I12), and the nudge/pushback templates never claim cost, time, or authority (I11, I13).
