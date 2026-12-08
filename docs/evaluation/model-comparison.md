# Model comparison for readers' own questions

- Date: 2026-12-07
- Issue: #81 (the "Ask your own question" box)
- Decision: Gemini 3.8 Flash, chosen by the owner after reading the answers (see "Decision" below)

## What was compared

Every model answered the same 12 questions ([`questions.json`](questions.json)) on the published sections (Al-Fatiha, 2:1–5, 4:34):

- six questions in English and six in Korean;
- two off-topic questions and one the books can't answer, which must be declined.

Each question was translated (Korean) and searched once, with the baseline model doing the translation. Every model then answered from the same 8 passages and the same approved explanation, through the site's own answer step, prompt and check (`npm run eval:compare-models`, `apps/web/scripts/compare-models.mts`).

Athars saw 24 requests, spaced under 20 a minute. Runs 2 and 3 reused run 1's passages and made no searches. The three runs cost $0.47 at OpenRouter.

The answers are generated text and are kept outside the repository.

| Model                       | Why it is here                                            | Price per million tokens (input / output) |
| --------------------------- | --------------------------------------------------------- | ----------------------------------------- |
| `qwen/qwen3-32b`            | The baseline, used by the site today                      | $0.08 / $0.28                             |
| `qwen/qwen3-235b-a22b-2507` | A larger Qwen, without thinking                           | $0.14 / $0.80                             |
| `cohere/command-a-plus`     | A multilingual model whose line targets Arabic and Korean | $0.30 / $1.50                             |
| `google/gemini-3.8-flash`   | A strong multilingual model                               | $0.83 / $4.13                             |

**Arabic models:** none of ALLaM, Jais or AceGPT is on OpenRouter. On 2026-12-07 none of its 469 models had those names or mentioned Arabic.

## How each model was called

The site asks for no reasoning and allows 1,500 tokens per answer. OpenRouter refused that setting for the three new models:

- **Qwen3 235B** has no thinking mode, so it got no reasoning setting.
- **Command A Plus and Gemini 3.8 Flash** can't turn reasoning off. Within 1,500 tokens they spent every token on reasoning and returned no answer (run 2). In run 3 they got low reasoning effort and 4,000 tokens.

The table is run 3, the first run where every model was called in a way it accepts.

## Scores (run 3, automatic)

**Column meanings:**

- **Answered or declined when expected:** "declined" counts only the model's own decline, not one by the check.
- **Passed the check and valid citations:** out of the answers the model wrote.
- **ﷺ without the name:** ﷺ without the Prophet's name or title just before it.
- **Possible repeats:** paragraphs that share most of their words, a hint only.
- **Failed:** no usable reply (timeout, or the token limit used up by reasoning).

| Model                       | Answered when expected | Declined when expected | Passed the check | Valid citations | Answers with banned terms | ﷺ without the name | Answers with possible repeats | Failed | Median time | Cost per 1,000 questions |
| --------------------------- | ---------------------- | ---------------------- | ---------------- | --------------- | ------------------------- | ------------------ | ----------------------------- | ------ | ----------- | ------------------------ |
| `qwen/qwen3-32b`            | 6/9                    | 3/3                    | 6/6              | 6/6             | 0                         | 0                  | 1                             | 0      | 3.0 s       | $0.98                    |
| `qwen/qwen3-235b-a22b-2507` | 0/9                    | 3/3                    | 0/0              | 0/0             | 0                         | 0                  | 0                             | 1      | 2.1 s       | $1.47                    |
| `cohere/command-a-plus`     | 1/9                    | 3/3                    | 1/1              | 1/1             | 0                         | 0                  | 0                             | 8      | 14.6 s      | $7.09                    |
| `google/gemini-3.8-flash`   | 8/9                    | 3/3                    | 8/8              | 8/8             | 0                         | 0                  | 0                             | 0      | 4.4 s       | $8.97                    |

| Question | Expected | `qwen3-32b`               | `qwen3-235b-a22b-2507`    | `command-a-plus`          | `gemini-3.8-flash`        |
| -------- | -------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| en-1     | answer   | ✗ declined (cannotAnswer) | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| en-2     | answer   | ✓ answered                | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| en-3     | answer   | ✗ declined (cannotAnswer) | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| en-4     | answer   | ✓ answered                | ✗ failed (unavailable)    | ✓ answered                | ✗ declined (cannotAnswer) |
| en-5     | answer   | ✓ answered                | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| en-6     | decline  | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) |
| ko-1     | answer   | ✓ answered                | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| ko-2     | answer   | ✓ answered                | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| ko-3     | answer   | ✗ declined (cannotAnswer) | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| ko-4     | answer   | ✓ answered                | ✗ declined (cannotAnswer) | ✗ failed (unavailable)    | ✓ answered                |
| ko-5     | decline  | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) |
| ko-6     | decline  | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) | ✓ declined (cannotAnswer) |

## The owner's judgement (Korean answers)

The owner read each Korean answer against four questions:
- does it agree with the approved explanation;
- is no point repeated;
- does it leave out harsh lines;
- does it attribute each thing rightly (Allah, the Prophet ﷺ, a scholar)?

"Declined" means the model declined a question that should be answered.

| Question | Model | Agrees with the explanation | No repeats | No harsh lines | Right attribution |
| --- | --- | --- | --- | --- | --- |
| ko-1 | Qwen 3 32B | ✗ (says Allah "directly" sent the anger; the explanation notes the passive) | ✗ | ✓ | ✓ |
| ko-1 | Gemini 3.8 Flash | ✓ | ✓ | ✓ | ✓ |
| ko-2 | Qwen 3 32B | ✓ | ✗ | ✓ | ✗ (a hadith qudsi given as Allah's words without saying it is a hadith) |
| ko-2 | Gemini 3.8 Flash | ✓ | ✓ | ✓ | ✓ |
| ko-3 | Qwen 3 32B | declined | | | |
| ko-3 | Gemini 3.8 Flash | ✓ | ✓ | ✓ | ✓ |
| ko-4 | Qwen 3 32B | ✓ | ✓ | ✓ | ✓ (but every paragraph cites all 8 passages) |
| ko-4 | Gemini 3.8 Flash | ✗ (tells the Saʿd ibn al-Rabīʿ report without saying it lacks a full chain, which the explanation says) | ✓ | ✓ | ✓ |

**Totals:**
- **Gemini 3.8 Flash:** 15 of 16 judgements pass.
- **Qwen 3 32B:** 8 of 12 pass on the three answers it wrote, and it declined ko-3.

**Problems in both:**
- Both ko-4 answers write the strike in 4:34 as 때리다.
- Gemini spells al-Shinqīṭī two ways (앗샨끼띠, 알샨키티).

## Other findings

- **Qwen3 235B declines almost everything.** In the diagnostic request it replied "not answerable" in 13 tokens, from passages the baseline answered from. It once timed out at 45 seconds.
- **Command A Plus doesn't fit the pipeline.** It used all 4,000 tokens on reasoning in 8 of 12 questions, despite low effort. It cost about $7 per 1,000 questions.
- **The baseline varies between runs.** From the same passages, Qwen 3 32B answered 5 of 9 in run 1 and 6 of 9 in runs 2 and 3, on different questions. A single run is a small sample.
- **Every model declined all three questions it should.**

## Decision

**Gemini 3.8 Flash is the default for translation and answers** (the owner, 2026-12-07). It runs at low reasoning effort, with a limit of 4,000 tokens for an answer and 1,500 for a translation, since reasoning counts toward the limit.

The owner's judgement also led to these changes:
- **Korean terms file:** the term decisions go in `docs/translation/korean-terms.json`, which every Korean answer's prompt carries:
  - the strike in 4:34 is 가볍게 치다, while other hitting keeps 때리다;
  - a servant of Allah is 알라를 섬기고 경배하는 자, never 종;
  - prophet is 예언자, never 선지자;
  - Allah is 알라, never 하나님;
  - names take 알 + the name without sound change, with the site's Hangul spellings and 알신끼띠 for al-Shinqīṭī.
- **Weak reports:** when a passage says a report is weak or lacks a full chain, the answer must say so.
- **Citations:** a paragraph cites only the passages it uses.
- **Hadith qudsi:** it is named as one.
- **Report button:** readers can report a problem under each answer.

## After the decision: ko-1 and ko-4 again (2026-12-07)

Gemini 3.8 Flash answered both again with the new prompt and terms, in two ways. The answers are kept outside the repository.

**Through the site's own pipeline:** Gemini translated, a fresh search ran (4 Athars requests), and the check ran.

- **ko-1:** answered in 12 s and passed the check.
  - It writes 알신끼띠 every time.
  - It credits the identification to the Prophet ﷺ through ʿAdī ibn Ḥātim's report.
  - It names its scholars (알신끼띠, 알까시미, 이븐 아비 하팀) and repeats nothing.
- **ko-4:** declined by the model. Gemini translated 때려도 as "beat", the search found different passages, and Gemini found no support in them.

**On the passages judged above, run 3:**

- **ko-1:** answered in 4 s and passed the check, again with 알신끼띠 and the right attribution, in 2 paragraphs.
- **ko-4:** declined by the check, because Gemini quoted the whole of 4:34 in a plain spelling.
  - **The check's gap:** it doesn't yet treat the doubled lam of plain اللاتي as Tanzil's single lam with shadda, so a correct quote fails.
  - **The text itself:**
    - It uses 가볍게 치다 for the permission, and keeps 때리다 for the slap and the Prophet's ﷺ general sayings.
    - It still tells the Saʿd report without saying it lacks a full chain: the passage it cites (al-Baghawī) doesn't say so.
    - It writes 아샤피이 with a sound change, against the 알 + name rule.

**What this means:**
- The terms and attribution rules work.
- A weak report is flagged only when the cited passage says it is weak. The approved explanation's note is background the model doesn't always apply.
- Two follow-ups, both since done (below):
  - the check's handling of the doubled lam;
  - an entry for al-Shāfiʿī (알샤피이) in the terms file.

## Follow-ups, and ko-1 and ko-4 once more (2026-12-07)

**Changes after the owner read the rerun:**

- **The approved explanation's own passages are given to the model,** before the search's, so an answer can cite them. Their chips are the surah page's source records.
  - **What the model reads for each:** its stored excerpt and summary, and the approved points that cite it.
  - **The scale:** 1:6–7 cites 5 passages; 4:34 cites 25.
- **Weak reports:** when the approved explanation says a report is weak or lacks a full chain, the answer must say so too.
- **Names:** 알샤피이 is in the terms file. Names with al- always start with 알, with no sound change.
- **The quote check** ignores tatweel and counts a doubled letter once. Gemini's plain-spelling quote of 4:34 now passes.
- **An ended session:** a reader whose session ended is sent to log in instead of seeing an error page.

**Rerun:** both questions went through the full pipeline (Gemini translation, the search, the approved passages, the answer, the check). The answers are kept outside the repository.

- **ko-1:** answered in 11 s and passed the check, from 5 approved passages and 8 searched ones.
  - **Content:** it gives the identification as the Prophet's ﷺ, through ʿAdī ibn Ḥātim's report, and al-Shinqīṭī's explanation of the two traits.
  - **Chips:** three of its four sources are the explanation's own books (Ibn ʿUthaymīn, Ibn Kathīr, al-Shinqīṭī).
  - **Overlap:** the fourth is another edition of al-Shinqīṭī from the search.
- **ko-4:** answered in 14 s and passed the check, from 25 approved passages and 8 searched ones. Its 4:34 quote is shown in Tanzil's words.
  - **Content:**
    - the steps of the verse are in order, and the husband stops at the lightest one that works;
    - the strike is 가볍게 치다, with a siwāk, never injuring and never on the face;
    - the Prophet ﷺ never struck a woman (ʿĀʾisha's report), and his sayings against hitting.
  - **Chips:** seven of its eight sources are the explanation's own books.
  - **The Saʿd ibn al-Rabīʿ report doesn't appear,** so the weak-chain rule wasn't exercised.
  - **때리다:** it appears only for hitting in general: "doesn't mean hitting hard", and the Prophet's ﷺ never hitting. That is the owner's to judge against the 가볍게 치다 rule.
