# 0031. How readers' own questions are answered, checked, limited and logged

- Status: Accepted
- Date: 2026-12-07
- Issue: #81

## Context

The surah page's "Ask your own question" box answers a logged-in reader's question about the section they are reading. Answers are generated from passages in the books, with their sources ([decision record: stored explanations, generated chat answers](0020-stored-explanations-and-generated-chat-answers.md)). The passages come from the Athars search ([decision record: Athars search and Shamela links](0021-athars-search-and-shamela-links.md)), and the code runs inside the Next.js app ([decision record: the AI code runs inside the Next.js app](0030-ai-runs-inside-the-nextjs-app.md)).

A generated answer can be wrong in ways a reader who doesn't read Arabic can't see: a source that doesn't exist, a misquoted verse, or 하나님 for Allah. The Athars search allows 20 requests a minute for the whole site. The Sprint 2 report needs a record of what was asked and how the model did.

Twelve live searches on 2026-12-07 showed:

- **Two modes, different results.** Athars' query optimizer on and off return almost entirely different passages. Dictionary entries came only with the optimizer off, as in the owner's trials.
- **Scores don't compare.** The two modes' scores are on different scales.
- **Many categories.** Results came from 24 Shamela categories, many of them fiqh, fatwas, creed and history.

## Decision

**The pipeline**, one module per step (`src/lib/ai/`, then `src/lib/services/ask/`):

1. **Question in.** Logged-in readers only. The question comes with the span of the section in view ("1:1-7") and the page language. Questions are 3 to 500 characters.
2. **Translation.** A question with Korean in it is translated to English by the model first, because Athars takes Arabic or English only. The answer is still written in the page language.
3. **Search.**
   - Two Athars searches at once, by meaning only (`sparse: false`): one with the optimizer and one without. The query is the question, preceded by the verses it is about.
   - Only these categories are kept: التفسير, علوم القرآن وأصول التفسير, كتب السنة, شروح الحديث, التخريج والأطراف, النحو والصرف and الغريب والمعاجم (tafsir, Quran sciences, hadith collections, their commentaries and sourcing, grammar, dictionaries).
   - The two lists are taken in turn by rank, without repeats, up to 8 passages.
4. **Answer.** Gemini 3.8 Flash on OpenRouter gets the material below, with structured output, low reasoning effort (it can't turn reasoning off), and 4,000 tokens for an answer and 1,500 for a translation, since reasoning counts toward the limit. The owner chose it from a comparison of four models ([model comparison](../evaluation/model-comparison.md)); Qwen 3 32B, the first choice, declined more often and repeated points in Korean. The model gets:
   - the Tanzil text of the verses;
   - the question;
   - when the section has a published explanation, that explanation as approved background: the points the page shows (Meaning, Background, Related verses), in the page language, with the English after each point on Korean pages;
   - the passages, each cut to 2,000 characters:
     - first, when the section has a published explanation, the passages its points cite, labelled P1, P2…. Each one's text is its stored Arabic excerpt and summary, when it has them, and the approved points that cite it: the project's reviewed reading of that passage. Most passages in `content/sources/` store no text, so for many sections the points are all the model reads of them;
     - then the search's passages, labelled after them;
   - for a Korean answer, every Korean term decision in `docs/translation/korean-terms.json`.
     - **Each entry:** the Arabic word, where it applies, the Korean to use, the Korean never to use, and why.
     - **Examples:** the strike in 4:34 is 가볍게 치다, a servant of Allah is 알라를 섬기고 경배하는 자, a prophet is 예언자, and the name spellings.
     - **The source:** the owner keeps the file in step with the Translation Quality Log, so a new decision reaches the next answers. A test checks that every entry reaches the prompt.

   It replies in JSON: whether the passages support an answer, and up to 4 paragraphs, each with the labels it relies on. Its rules:
   - answer only from the passages, in the page language;
   - cite a passage for every paragraph, and only the passages that paragraph uses;
   - say who said each thing: the Quran is Allah's words; a hadith is the Prophet's ﷺ, with the narrator when the passage names one; a hadith qudsi is named as one; anything else is the scholar's. Never attribute a hadith or a scholar's words to Allah;
   - when the approved explanation or a passage says a report is weak or lacks a full chain, say so;
   - make each point once, without repeating it across paragraphs;
   - when it has the approved explanation: don't contradict it (leaving out its note that a report is weak counts as contradicting it), and don't cite the explanation itself; its passages can be cited like the others;
   - follow the terms rule ([decision record: terms follow the Arabic word](0008-terms-follow-the-arabic-word.md)): Allah, never "God" or 하나님;
   - write ﷺ after the Prophet, always with his name or title before it;
   - quote the Quran only in Arabic, as ﴿…﴾ (s:v);
   - **leave out harsh or extreme lines from the passages, without mentioning that anything was left out** (the owner's choice for a learners' platform; readers can still open every cited page);
   - say it can't answer when the passages don't support one.
5. **Check, before the reader sees anything.** The answer is declined when:
   - it has no paragraph, or a paragraph cites nothing;
   - a citation isn't one of the passages retrieved;
   - `findBannedTerms` finds a banned term;
   - a Quran quote isn't a run of whole words of the verse it names, in the Tanzil text from `content/` (as seeded into the database).
     - Quotes are compared on their consonants, so plain and Uthmani spellings agree. Tatweel is ignored, and a letter written twice in a row counts once, since plain spelling writes out a doubled letter (اللاتي, الليل) that Tanzil writes once with a shadda.
     - Two or more Arabic words outside quote marks must match a verse the same way.
     - A quote of a verse that isn't in the database can't be checked, so it is declined.
6. **Show.**
   - **Quotes:** shown in Tanzil's words, never the model's Arabic.
   - **Source chips:** built from the search result only (book, author, volume, printed pages, and the Shamela link from `book_id` and `start_page_id` when both are valid), never from the model's text.
   - **Label:** the answer is marked as written by an AI model and not reviewed.
   - **Declines:** every decline shows the same polite message.
   - **Under the box:** credit to Athars (linked) and Ali, and a note that questions are saved privately to improve answers.
   - **Report a problem:** under each answer, the reader can send a short note, which is saved with that answer in the log for the owner. Readers never see reports.
7. **Limits.**
   - **Per reader:** 3 questions a minute and 30 a day.
   - **For the whole site:** 9 searched questions a minute, which is 18 Athars requests, under the shared 20. A rate-limited reply from Athars or OpenRouter counts as a limit too.
   - **When a limit is reached:** the reader is asked to try again shortly.
   - **Repeats:** a repeated question (same verses, same language, same words ignoring case and spacing) is answered from an in-memory cache for a day. It makes no search and doesn't count toward the site-wide limit.
   - **What is cached:** answers, and declines where the search or the model found no support. Declines from the check are not cached, because another try may pass.
8. **Log.**
   - **Table:** each question goes into a private table, `question_log`. It records:
     - the span, the language and the question;
     - the model and the English sent to the search;
     - the search time, the total time and the number of passages;
     - whether it was answered, declined, limited or unavailable, and why;
     - a reader's report on the answer, and when it was sent.
   - **Access:** readers can't read it. Three database functions are the only way in, and they act on the caller's own rows: `begin_question`, `finish_question` and `report_question`. The last only writes a note on an answered question. The limits are counted from this table and written in those functions, so a reader can't raise them.
   - **Deletion:** rows are deleted with the reader's account.

## Alternatives

- **One search, with the optimizer.** Simpler and half the requests, but it misses the dictionary entries, which explain the words the readers ask about most.
- **All categories.** More passages, but fiqh rulings and fatwas would answer questions about a verse's meaning, and the proposal names tafsir, hadith and dictionaries as the sources.
- **Merge the two searches by score.** Their scores are on different scales, so one search would push out the other.
- **Let the model write Quran text and trust it.** A model misspells and misremembers verses. Readers can't check the Arabic, and the project's rule is that Quran text comes only from Tanzil.
- **Answer in a reviewed form later.** Every answer would wait for a reviewer. The proposal's panel answers the reader's own question now; the checks, the sources and the label make it checkable instead.
- **Limits and cache in a shared store (Redis, for example).** Exact across server instances, but a new service to run. The database already holds the log, so the limits use it. The cache only saves requests, so a per-instance copy is enough.

## Consequences

- **Every answer is checkable.** Every answer the reader sees cites retrieved passages that open on Shamela. Its Quran quotes are Tanzil's text, and it has passed the terms rule.
- **Declines are safe but sometimes avoidable.** The checks decline rather than show a doubtful answer, so some good answers are declined. The log keeps each decline's reason, so the rate can be measured and the prompt or checks adjusted.
- **What the checks can't see:** wrong claims that cite a real passage, a translation of a verse in the model's own words, and the choice of what counts as "harsh or extreme". The sources and the "not reviewed" label are the reader's protection there. The Sprint 2 user tests and the model comparison in #10 look at answer quality.
- **The approved explanation steers, and its books are sources.**
  - **Agreement:** an answer about a section with a published explanation is meant to agree with what the owner wrote and reviewed. Nothing checks this automatically: in a live run, a Korean answer still attributed to Allah what the approved explanation reports from the Prophet ﷺ.
  - **Chips:** the passages the explanation cites are given to the model, so an answer can cite them, and their chips are the same source records the surah page shows.
  - **The cost:** a cited passage stands for what the owner's points say of it, which the owner reviewed against the book, rather than for text the model read itself.
  - **Sections without a published explanation** are answered from the search's passages alone.
  - **Overlap:** a search result can be the same book as an approved passage, sometimes another edition, and then both appear as chips.
- **Leaving out harsh lines means omitting without saying so.** Readers who open the sources may find lines the answer didn't mention. This record states the rule, so it is known to anyone reviewing the project.
- **Cost of one question:** two Athars requests and one or two model requests. With Gemini 3.8 Flash that is about $9 per 1,000 questions, against about $1 with Qwen 3 32B. An answer took 2–7 seconds in the comparison, plus the search and the translation, so the surah page allows a server action 60 seconds.
- **The terms file is read when the site is built.** `docs/translation/korean-terms.json` is outside the app's folder. Vercel builds with the files outside the root directory included, so a change to it reaches readers with the next deploy.
- **Weak reports:** the rule now names the approved explanation as well as the passages. Before that change, a rerun of the 4:34 question told the Saʿd ibn al-Rabīʿ report without the note. The rerun after it didn't mention the report, so the rule is in the prompt but not yet seen working in an answer.
- **An ended session:** if a reader's session ends while the page is open, sending a question or a report takes them to the login page, then back to the surah. The proxy lets form requests through to the server action, which checks the session itself.
- **The limits depend on the database.** If the log can't be written, the question isn't sent to the search.
- **Before merging:** the two migrations (the question log, then the reports) must be pushed to the hosted database (database first, then the code), and the two keys must be set in Vercel.
