# Model comparison for readers' own questions

- Date: 2026-12-07
- Issue: #81 (the "Ask your own question" box)
- Decision: the owner's, after reading the answers (see "Decision" below)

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

## For the owner to judge (Korean answers)

The four Korean judgements need a reader:

- agreement with the approved explanation;
- no repeated point;
- no harsh lines;
- the right attribution (Allah, the Prophet ﷺ, a scholar).

The answers file has a checklist under each Korean answer that passed the check. Only Qwen 3 32B (4 answers) and Gemini 3.8 Flash (4 answers) wrote any.

| Model                     | Agrees with the explanation | No repeats | No harsh lines | Right attribution |
| ------------------------- | --------------------------- | ---------- | -------------- | ----------------- |
| `qwen/qwen3-32b`          | to judge                    | to judge   | to judge       | to judge          |
| `google/gemini-3.8-flash` | to judge                    | to judge   | to judge       | to judge          |

**First reading by the developer, to check** (not a judgement):

- **Qwen 3 32B:**
  - **ko-1:** says the anger is "directly" Allah's. The approved explanation notes that the verse puts the anger in the passive.
  - **ko-2:** repeats one point in three of its four paragraphs. The repeat flag didn't catch it.
  - **ko-4:** every paragraph cites all 8 passages.
- **Gemini 3.8 Flash:**
  - **Attribution:** every point is attributed to a named scholar, or to the Prophet ﷺ with the narrator (ʿAdī ibn Ḥātim, ʿĀʾisha).
  - **ko-4:** tells the occasion of revelation of 4:34 in detail. Please judge it against the harsh-lines rule.

## Other findings

- **Qwen3 235B declines almost everything.** In the diagnostic request it replied "not answerable" in 13 tokens, from passages the baseline answered from. It once timed out at 45 seconds.
- **Command A Plus doesn't fit the pipeline.** It used all 4,000 tokens on reasoning in 8 of 12 questions, despite low effort. It cost about $7 per 1,000 questions.
- **The baseline varies between runs.** From the same passages, Qwen 3 32B answered 5 of 9 in run 1 and 6 of 9 in runs 2 and 3, on different questions. A single run is a small sample.
- **Every model declined all three questions it should.**

## Decision

To be filled in after the owner's judgement.
