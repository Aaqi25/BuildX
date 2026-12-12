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

## Reply Samples (Answer Check)

- `ASAP, you decide.` -> Deadline: `Deflected`
- `By 20 February. Pages: home, about, contact. I'll send the content.` -> Deadline: `Settled`; Pages: `Settled`; Content owner: `Settled`; Definition of done: `Open`
- `Actually 8 pages, not 3.` (against confirmed `"3 pages"`) -> Pages: `Conflicts`
