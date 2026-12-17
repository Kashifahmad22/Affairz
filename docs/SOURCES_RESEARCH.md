# Source research: what we can use, and on what terms

Status: first pass, 2026-12-16. Not legal advice. Owner decisions recorded at the end.
Rule used throughout: **we only build the pipeline around terms we have actually read.** Where I could not read a page, it says so and the source stays "unverified" until someone pastes or confirms the terms.

## 1. What was verified (read from the official page) and what was not

| Source | Verified? | Finding |
|---|---|---|
| PIB (pib.gov.in) | **Read** | "Material featured on this website may be reproduced free of charge and there is no need for any prior approval for using the content." Conditions: not third-party material; reproduced accurately; not derogatory or misleading; "the source must be prominently acknowledged". |
| Publications Division (Yojana, Kurukshetra and other journals) | **Copyright page read** | Material "may be reproduced free of charge in any format or media without requiring specific permission", subject to accuracy, no misleading use, source "prominently acknowledged"; excludes material marked as third-party copyright. Not checked: which issues are free to download, and the Hindi/English versions (the site is reachable; check the journal pages by hand). |
| Drishti IAS | **Terms read** | Prohibits to "cut, copy, decompile, distribute, modify, recreate … publish or create derivative works from, transfer, or sell any information … obtained from the Platform"; "With Our prior permission, limited use may be allowed … solely based on Our discretion"; "unlimited or wholesale reproduction, copying of the content for commercial or non-commercial purposes … is not permitted". One account = one user. |
| PW (PhysicsWallah) | **Terms read** | "Any use … including copying or storing it … other than for your own personal, non-commercial use is prohibited without our permission"; no modifying, distributing or re-posting. |
| Vision IAS | **Terms PDF read (partly)** | Reserves the right to take legal action against anyone who will "misuse/alter/reproduce the content/information available on the website". |
| Insights IAS, Shankar IAS | **Homepages reachable; terms page not found** | Treat as "all rights reserved" until their terms are read. |
| The Hindu | **Could not be read** (the fetch tool refuses thehindu.com) | Unverified. See §3: I am not asserting its terms from memory. Please paste the Terms of Use and any "Syndication / content licensing" page text, or confirm them yourself. |
| GODL-India (government open data licence), UP government sites (up.gov.in, information.up.gov.in), yojana.gov.in | **Not reachable** from this sandbox (network policy) | Unverified. UP government press material is likely the best UP-specific free source; its terms still need to be read. |
| Reddit | **Not reachable** | I found no Reddit threads. Everything under §4 about popularity comes from coaching-site blog posts, which are promotional. Please paste 3–5 threads you trust and I will fold them in. |

## 2. The core finding (it changes the plan)

Every coaching institute's terms I could read **forbid copying, re-posting or making derivative works from their content without permission.** Their content (daily analysis, monthly magazines, notes) is exactly what we would be tempted to re-package. A subscription to The Hindu or to an institute is a **personal** licence to read; it does not by itself let us republish, store and redistribute their text, nor feed it to a model to produce a competing product.

What is protected is the **expression** (their wording, their structure and selection), not the **facts and ideas**. So there are three safe-by-design ways to build the product, and I recommend we use only these:

1. **Primary and open sources** whose terms allow reuse with attribution (PIB, Publications Division, and — once read — UP government material). We can build directly on these.
2. **Our own original notes** written from facts and ideas, with a link to where the event was reported. The owner reading The Hindu editorial under their own subscription and writing/approving our note is the normal, defensible workflow; the app stores our note, the facts and the link — **not** the editorial text.
3. **Written permission or a licence** for anything more (full text, republication, bulk use, or AI processing of their text). Ask The Hindu's syndication/licensing team and each institute you want to rely on. This is the only way to get "The Hindu daily editorials in the app".

You wrote that some of this "is not permitted, but we have to do something at this moment." I will not build a pipeline that copies or scrapes restricted content and republishes it: it puts the whole product (and you personally) at legal and account risk, and a takedown after launch would cost far more than the shortcut saves. What I propose instead is §5: a way to launch on time using material we are allowed to use, while the permissions are pursued.

## 3. What this means for the pipeline we already built

- The importer stores `sourceText` privately and never shows it to students unless the source is marked `FULL_TEXT_LICENSED`. That protects the display, but **storing and sending a copy of a restricted editorial (including to Gemini for drafting) is itself a use that needs a right.**
- Recommended policy by source tier (to be added to the Sources desk as a "permitted use" note, no schema change needed):
  - **Tier A — open/reusable (PIB, Publications Division, UP government once verified):** store text, AI-draft from it, show a summary with the source acknowledged and linked. Attribution wording follows the source's own condition.
  - **Tier B — licensed (a source with a written licence):** whatever the licence says; record the licence reference on the source.
  - **Tier C — restricted (The Hindu, coaching institutes, other newspapers, without a licence):** **do not upload their text to the system and do not send it to the AI.** The owner reads it, then enters a short **own-words** note (or dictates facts) with the link. AI may help only with text the owner wrote or with Tier A text.
- The Python `article draft` command already supports an owner-written file as input, so this needs no code change; the SOP records the rule.

## 4. Source map for UPPCS (candidate list, ranked by usefulness vs. risk)

Popularity evidence below is from coaching/prep-site articles (not Reddit) and is only directional.

| Rank | Source | Why it matters | Use in Affairz | Tier |
|---|---|---|---|---|
| 1 | **PIB press releases** (incl. PIB Lucknow) | Primary, reliable, reusable with attribution; schemes, policy, economy, defence | Ingest directly, daily | A |
| 2 | **UP government / UP Information Department** (press releases, budget, economic survey, scheme pages) | UPPCS has heavy UP-specific current affairs; no coaching site owns this | Ingest after reading the terms | A (verify) |
| 3 | **Yojana / Kurukshetra** (Publications Division) | Widely recommended for socio-economic topics; reuse allowed with acknowledgement | Ingest issue summaries | A |
| 4 | **Economic Survey / Budget documents (Union and UP)** | Annual, high-yield for economy | Annual import of key facts | A |
| 5 | **The Hindu editorials** (owner's subscription) | The owner's chosen daily source; strongest for ideas and analysis | Owner reads and writes own-words notes + link; seek a licence for more | C → B |
| 6 | **Hindi/UP dailies** (Dainik Jagran, Amar Ujala, Hindustan) for UP news | State-level facts UPPCS asks about | Same as The Hindu (own-words + link) | C |
| 7 | **Coaching monthly magazines / daily analysis** (Drishti, Vision, Insights, PW) | Best guide to *what* is considered exam-relevant and *how it is structured* | **Study only** (see §6); do not re-publish | C |

## 5. Launch plan that respects the above ("what we do at this moment")

1. **Backbone content = Tier A.** Daily brief built from PIB + UP government releases, each with attribution and link. This is real, permitted, and already relevant to UPPCS.
2. **Add the owner's editorial layer.** Each day the owner picks the 3–5 editorials worth covering and writes (or approves AI-assisted-from-own-words) a short note: issue, key facts, why it matters, link. This is the "The Hindu editorial" feature, done in a way that does not republish the article.
3. **Pursue permissions in parallel:** write to The Hindu's syndication/licensing contact and, if desired, to one institute for a content partnership. Record outcomes on the Source record.
4. **Study the institutes' structure** (below) and apply it to *our* notes and questions.
5. Revisit tiers after replies; a licence upgrades a source to Tier B without code changes.

## 6. Pattern analysis of the institutes' monthly magazine

You said you will share the monthly magazine/contents you have. Studying it for **structure and approach** (how topics are chosen, grouped by subject, note length, key-fact boxes, "prelims pointers", PYQ links, practice questions) is fine for our own internal analysis and does not copy their text. What I will produce from it: a **format spec** (section order, length targets, what a "key fact" is, how they tag Prelims vs Mains relevance, their question formats) that we apply to *our own* writing. Please share it as files here; I will not copy passages into the product or the repository (the repository's `data/` folder is git-ignored; keep their files there).

## 7. Decisions recorded from the owner (2026-12-16)

- Reviewer and publisher of the daily content: **the owner**; publish deadline set by the owner.
- Language: **English first**, Hindi integrated afterwards.
- Daily editorials come from The Hindu (subscription); more sources to be mapped.

## 8. Open items

1. Paste The Hindu's Terms of Use and any syndication/licensing page, and say whether you have a subscription tier that mentions republication (almost certainly personal use only).
2. Pick one or two institutes to approach for a licence, if any.
3. Share the monthly magazine files (to `data/`) for structure analysis.
4. Share 3–5 Reddit threads you trust, or allow a way for me to read them.
5. Confirm UP-government sources' terms (I will read them once reachable).
