# 0033. One chat for readers' own questions: one engine, two places to ask, saved for each reader

- Status: Accepted
- Date: 2026-12-08
- Issue: #87

## Context

Readers' own questions were answered one at a time on the surah page ([decision record: how readers' own questions are answered and checked](0031-how-typed-questions-are-answered-and-checked.md)):

- The box kept only the last answer, and lost it when the page reloaded.
- A follow-up question knew nothing about the one before it.
- The answer was in the page's language, even when the reader typed in Korean on the English site.
- There was no place to ask about another surah, or about the Quran in general.

An earlier record proposed making the home page a chat ([decision record: chat as the home page](0019-chat-as-the-home-page.md)). It left two questions open: whether chats are saved, and whether a chat needs a login.

## Decision

**One engine, two targets.** The surah page's ask box and a new Chat page (`/en/chat`, `/ko/chat`, linked in the top bar) use the same pipeline, with the same checks, credits and "Report a problem" (`src/lib/services/ask/`). The one difference is the target:

- **A section** ("2:1-5"): the verses on screen, with that section's approved explanation and the passages it cites.
- **General**: any question from the Chat page.

**What the engine adds to the earlier pipeline:**

1. **Answer language.** A question with Hangul in it is answered in Korean, with the Korean term rules. Any other question is answered in English. Buttons and labels stay in the page's language, and the log still records the page's language.
2. **A read step for every question.** The model replies in structured output with two things:
   - the English for the search (the question itself when it isn't Korean);
   - the verses the question names, even by a name such as Ayat al-Kursi.

   Code also finds verses named as "2:255", "2장 255절", "surah 2 verse 255" or "al-Baqara 5", using the surah names the site already has. Every verse is checked against Tanzil's verse counts. At most three references are kept.

   A named verse brings its own Tanzil text, its section's published explanation, and the passages that explanation cites. When the read fails, an English question is still searched as it is; a Korean one can't be, since the search takes English or Arabic only.
3. **Follow-ups.** The conversation's last 3 questions, each with its answer, go with each new question:
   - to the model, as earlier messages;
   - to Athars as `chat_history`, on the optimized search only (Athars ignores it without the optimizer).

   The prompt says earlier answers are background, never sources. Follow-ups are never answered from the cache.
4. **Other verses.** When the passages or the approved explanation show the topic in other verses, the answer names them as "(2:255)". These links:
   - become links to the verse's place on the surah page (`/surah/2#verse-2-255`), only when the site has that verse;
   - when opened, select the verse's section, as a section link does.

   A reference to a verse that doesn't exist declines the answer. A quote from another verse is checked against Tanzil like any quote.
5. **At most 4 citations a paragraph.** The prompt asks each paragraph to list only the passages it uses, and at most 4. The check declines a paragraph citing more.

**Saved for each reader.** Two tables, `conversations` and `messages` (migration `20261210120000_conversations.sql`):

- **A conversation** has a target (section or general), a surah and a span for a section conversation, a title (the start of its first question, which the reader can rename), and timestamps.
- **A message** is a question or an answer. It holds:
  - the verses the question was about;
  - for an answer, the answer as shown (paragraphs, quotes, verse links, source chips) and whether it was answered or declined;
  - the question's row in the private question log, so "Report a problem" works on a reopened answer.
- **What isn't saved.** A question stopped by a limit or an outage gets no turn: the reader asks again.
- **Access.**
  - Row level security lets a reader see, add and delete only their own rows, and rename only their own conversations.
  - Messages are never edited.
  - Visitors who aren't logged in get nothing.
  - Rows are deleted with the account.
- **A reader's own rows.** Since a reader can write their own rows, a saved answer is checked before it is shown: its links must stay on the site, and its sources must be web addresses.
- **The question log.** The private log stays as it was: it keeps the limits and the record for the Sprint 2 report.

**The surah page.**

- The reader's latest conversation from that surah's page reopens on their next visit, on any device.
- Moving to another section keeps the conversation. Each question shows which verses it was about, and a new question is about the section in view.
- The side panel keeps the ask box at its top and shows the newest question first under it.
- On phones, the conversation shows under the ask box of the section where the latest question was asked.
- "New conversation" starts another one, and "Continue in chat" opens this one on the Chat page.

**The Chat page.**

- Logged-in readers only, like the surah pages.
- The reader's conversations are listed newest first: those from surah pages (labelled with the surah and verses) and general ones. Each can be opened, renamed or deleted, with a confirmation before deleting.
- On a large screen the list is on the left; on a phone it is behind a button.
- A new conversation gets its own address (`/chat/<id>`) once its first question is saved.
- A conversation from a surah page keeps asking about that surah's verses.

## Alternatives

- **Chat as the home page** ([decision record: chat as the home page](0019-chat-as-the-home-page.md)). It would have put the chat in front of every visitor, but each question costs a model call and needs a login. A Chat page in the top bar leaves the home page as it is.
- **Two separate features.** A chat page with its own pipeline would have doubled the checks that keep answers safe: the citations, the Quran quote check and the banned terms. One engine keeps one set.
- **Saving chats in the browser only.** That needs no new tables, but a conversation would not follow the reader to another device, and it would be lost when the browser's storage is cleared.
- **Answering in the page's language.** That was simpler, but a Korean reader on the English site, or the reverse, got an answer in a language they didn't ask in.

## Consequences

- **Cost.** Every question now makes two model calls (the read step and the answer), where an English question made one before.
- **Generated answers are now kept for each reader.** They are a reader's private record, not content. They never reach the site's published content, and other readers never see them ([decision record: stored explanations, generated chat answers](0020-stored-explanations-and-generated-chat-answers.md)). The privacy line under the box says so.
- **The limits are unchanged.** A reader may ask 3 questions a minute and 30 a day, and the site may send 9 a minute to the search. A follow-up counts like any question.
- **Superseded record.** The chat-as-home-page record is superseded by this one.
- **Tests.**
  - Database tests check that no reader can read, add to, rename or delete another reader's conversation, and that conversations are deleted with the account.
  - Browser tests cover both places to ask, in English and Korean, on a large screen and a phone.
  - A test helper moves the question log back in time between tests, so parallel tests don't reach the site-wide limit.
- **Before merging:** push the migration to the hosted database (database first, then the code). Nothing on `main` uses the new tables, so pushing it early is safe.
