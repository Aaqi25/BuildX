# QuoteTrail Demo Inputs and Expected Results

These regression samples mirror Section 12 of `QuoteTrail_Build_Prompt.md`.

## Request Samples

1. **Vague website request**
   - Input: `Build a modern website quickly.`
   - Expected:
     - Confirmed: `"website"`
     - Unclear: `"modern"`, `"quickly"`
     - Missing: `Deadline`, `Pages`, `Content owner`, `Definition of done`
     - Questions: 6 total
     - Top-5: 5 questions

2. **Marketplace comparison + ASAP**
   - Input: `I need a simple online store like Amazon, ASAP.`
   - Expected:
     - Confirmed: `"online store"` (and `"store"` is not duplicated)
     - Unclear: `"simple"`, `"like Amazon"`, `"ASAP"`
     - Missing: `Deadline`, `Pages`, `Content owner`, `Definition of done`

3. **Concrete bakery site**
   - Input: `Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.`
   - Expected:
     - Confirmed: `"3-page"` (Pages), `"by 15 January"` (Deadline), `"I'll send the photos and text"` (Content owner)
     - Missing: `Definition of done` only
     - Unclear: none

4. **Multi-message chat**
   - Input:
     ```
     Client [10:01]: Hey, we need a landing page for our product launch
     Client [10:02]: Actually make it a full website with a blog
     Client [10:03]: Needs to look professional and modern
     Client [10:04]: Can we also add a contact form?
     Client [10:05]: Need it quickly, ideally responsive too
     ```
   - Expected: all quotes verify against raw text; duplicate deliverables/risk words merged cleanly.

5. **Mixed-language (Tanglish/Hinglish + English)**
   - Input: `website venum, modern ah irukanum`
   - Expected: no crash, `"website"` confirmed, `"modern"` flagged as unclear, language note shown (`No known risk words found...` when no English risk words are matched; here `"modern"` is matched).

6. **Whitespace, emoji, and URLs**
   - Input: `  Hey!!   Check https://example.com/modern-design 🚀   We want a   website   with a dashboard 📊   `
   - Expected: quote integrity holds (`raw.slice(span[0], span[1]) === quote`).

7. **No risk words**
   - Input: `Add a contact form to the existing site`
   - Expected: confirmed `"contact form"`; missing essentials; language/risk note when 0 risk words.

8. **Very short input**
   - Input: `website`
   - Expected: confirmed `"website"`; four missing essentials.

9. **WhatsApp chat (two speakers)**
   - Input (also available as demo sample 9):
     ```
     12/12/2026, 10:01 - Priya: Hey, we need a landing page for our launch.
     12/12/2026, 10:02 - Priya: Also add a blog and a contact form please.
     12/12/2026, 10:03 - Aaqil: By when do you need it?
     12/12/2026, 10:04 - Priya: ASAP, and make it look modern.
     ```
   - Expected: four chat bubbles; `Priya` defaults to `Client` and `Aaqil` to `Me`. The question `By when do you need it?` is never quoted (I9). Changing `Priya` to `Me` and applying roles removes the client quotes and re-checks the brief.

10. **Email thread with quoted reply**
    - Input (also available as demo sample 10):
      ```
      From: Priya Sharma <priya@example.com>
      Sent: 12 December 2026 10:01
      To: Aaqil <aqil@example.com>
      Subject: Bakery website

      Hi, we want a 3-page site for our bakery, launch by 15 January.
      I'll send the photos and text.

      On Fri, 11 Dec 2026 at 18:00, Aaqil wrote:
      > Can you confirm the deadline?
      ```
    - Expected: one client message; the quoted reply line `> Can you confirm the deadline?` is excluded from client regions and can never be quoted.

## V2 flows (choice questions, Quote Trail, snapshot confirmation, packs)

- **Choice replies:** For an unclear item with options, reply `B` (or `Option B` / `B) …`) and check the answer. The item settles with the chosen key while the literal reply quote is preserved.
- **Quote Trail:** Expand `Quote trail` on any item after generating, answering, overriding, or snapshotting to see chronological `quoted`, `asked`, `answered`, `overridden`, `snapshotted`, and `confirmed` events.
- **Framing signals:** In the Later request tab, paste `Can we also just add a blog?`. `blog` is uncovered and `just` appears under `Wording signals (not conclusions)`; copy the neutral draft reply.
- **Snapshot confirmation:** Save a snapshot, then paste `Yes, that matches.` into `Paste the client's confirmation`. It is classified `confirmed`; `Yes, but change the deadline.` is `conditional` and offers a neutral follow-up.
- **Follow-up templates:** Expand `Follow-up templates` to copy a friendly nudge or the calm pushback reply.
- **Word packs:** Expand `Word packs and custom words`, enable a pack (e.g. Hinglish or Tamil transliteration), or add a custom literal phrase, then click `Apply word packs`. Unreviewed packs are marked.

## Reply Samples (Answer Check)

- `ASAP, you decide.` -> Deadline: `Deflected`
- `By 20 February. Pages: home, about, contact. I'll send the content.` -> Deadline: `Settled`; Pages: `Settled`; Content owner: `Settled`; Definition of done: `Open`
- `Actually 8 pages, not 3.` (against confirmed `"3 pages"`) -> Pages: `Conflicts`

---

## 3-Minute Offline Demo Script

Run `npm run dev` (or `npm run preview` after `npm run build`), then open the app offline with AI enhancer off:

1. **Paste & generate (~25s):** In the **Request** tab, open **Load sample…** and choose **1. Vague website request** (`Build a modern website quickly.`). Click **Generate brief**. Point out the sticky red gate bar (`Not ready: 6 open blockers` — no percentages) and the 5-part brief (`website` confirmed, `modern` and `quickly` unclear, 4 missing essentials).
2. **Click-to-prove highlights (~25s):** Click **Show in message** on the `modern` card to jump to and highlight `"modern"` (`Exact words from the client`). Collapse **1. Confirmed requirements**, then click `"website"` in **Verified source message** to expand and highlight the confirmed card.
3. **Reading Spread (~20s):** Expand **Possible readings (not facts)** on `modern` (`Clean, minimal template look`, `Custom designed look with brand styling`, `Trend-heavy animated look`) to show scope tiers with zero invented prices or times.
4. **Copy Top-5 (~20s):** Scroll to **Top-5 message**. Show the single-paragraph message with 5 numbered questions, edit a word if desired, and click **Copy Top-5** (button shows `Copied` for 2 seconds; toast announces copy).
5. **Vague reply keeps gate blocked (~30s):** Switch to the **Reply** tab. Paste `ASAP, you decide.` and click **Check reply**. Point out that `Deadline` is classified as `Deflected` and the sticky gate stays blocked.
6. **Good reply turns gate green (~35s):** Paste `By 20 February. Pages: home, about, contact. I'll send the content. Done when all pages are live and approved by the owner.` and click **Check reply** (or settle `quickly`/`modern` via the Reply/Item status controls). Watch the sticky gate bar turn green: **Ready to quote**.
7. **Agreement Snapshot (~25s):** Scroll to **Agreement Snapshot**, verify it lists confirmed quotes and settled reply quotes ending with `Reply YES if this matches.`, click **Save snapshot (v1)**, and click **Copy text**.
8. **Scope Guard (~20s, optional):** Switch to the **Later request** tab, paste `Also add a blog and make it 5 pages.`, and click **Check later request**. Show `blog` under **Not covered by any confirmed line** (`suggestions`) and `5 pages` flagged as `differs from confirmed line` with zero cost or time figures.
