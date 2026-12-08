# 0032. The side columns fit the screen, and every block can be asked about

- Status: Accepted
- Date: 2026-12-08
- Issue: #83

## Context

On a wide screen the surah page has two side columns that stay on screen while the page scrolls: the list of reading sections on the left, and the questions panel with the feedback button on the right ([0014](0014-page-layout-preferences-and-caching.md)). Neither had a height limit. Al-Baqara 2:1–5 has 11 prepared questions ([0018](0018-fixed-qa-as-stored-content.md)), so the right column was taller than the window: the "Ask your own question" box and the feedback button sat below the bottom of the screen, and a column that stays on screen can't be scrolled to them. On a long surah the left list, with a block for every mushaf page that has no explanation yet ([0025](0025-every-verse-shows-grouped-by-mushaf-page.md)), ran past the window the same way.

When such a block came into view, the panel switched to it and only said there were no questions. Yet a reader's own question is answered without an approved explanation, from the book search alone ([0031](0031-how-typed-questions-are-answered-and-checked.md)).

## Decision

- **Each side column is at most the window's height** less 3rem: the 1.5rem gap above it where it sticks, and as much below. Its content scrolls inside it.
- **The questions panel puts the ask box first.** The title, the block being read and the ask form stay at the top of the panel. Below them, and scrolling on their own: the answer to the reader's last question, the prepared questions, then the notes (what happens when the sources don't support an answer, the search's credit, privacy). The feedback button stays pinned under the panel.
- **A long list shows its first 3 questions**, then a "Show all N questions" button. Pressing it shows the rest and moves the focus to the first one it revealed. A new block starts folded again. The rule is pure logic (`shownQuestions` in `lib/services/qa.ts`).
- **Every block without a published explanation offers the ask box**: page blocks and reading sections still in review alike. In the panel it says the explanation is coming soon and that the reader can still ask. On phones the ask box sits under every block; the block's own "Explanation coming soon" line is right above it, so it isn't repeated.
- **The section list keeps the block being read in view.** When the current block changes, the list scrolls just enough to show its link, and only the list scrolls: `scrollIntoView` would also move the page under the reader. The amount is pure logic (`lib/services/reading/list-scroll.ts`).
- **On phones nothing scrolls on its own.** The questions sit under each block in the page's flow, so the page's own scrolling reaches all of them.

## Alternatives

- **Let the whole panel scroll, ask box included:** scrolling to the last question would hide the ask box, and the reader would have to scroll back for it.
- **Stop the panel from sticking:** the ask box and the questions would scroll away from the verses they are about.
- **Size the columns to the exact space under the top bar with JavaScript:** the top bar scrolls away with the page, so the space changes as the reader scrolls. A fixed limit fits once the page is scrolled a little, without measuring.
- **Show every question:** 11 questions fill the panel and push the notes far down; 3 show what kind of questions there are, and the rest are one press away.

## Consequences

- The ask box, every question and the feedback button can be reached on any window and text size; the browser tests check this on a laptop and a phone, in English and Korean, at normal and doubled text.
- At the very top of the page, before it scrolls, the bottom of each column can still sit under the bottom of the window by about the top bar's height. Scrolling a little brings it into view.
- With large text on a laptop the panel's scrolling part is small (a few questions at a time), since the ask form keeps its place.
- The ask form and the answer are separate parts (`AskForm`, `AskAnswer`, `AskNotes` in `components/surah/AskBox.tsx`), sharing the state from `useAsk`, so a layout can place them apart.
