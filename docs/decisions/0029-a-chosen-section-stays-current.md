# 0029. A chosen section stays current until the reader scrolls

- Status: Accepted
- Date: 2026-12-07
- Issue: #64

## Context

The surah page marks one reading section as current: the section list highlights it, its card is outlined, and the questions panel shows its questions ([0014](0014-page-layout-preferences-and-caching.md), [0018](0018-fixed-qa-as-stored-content.md)). The current section is the last one whose top has passed a line a quarter down the window. Once the page is scrolled to the bottom, it is the last section, because the last sections of a page may never reach that line.

Picking a section from the list jumps to it. On a short page, or for a section near the end, the jump can't bring the section to the top: it lands at the bottom of the page instead. The bottom rule then marked the last section, not the one the reader picked. The questions panel showed another section's questions. The end-to-end test for the panel failed this way, until the previous and next links made its test page taller.

## Decision

- **A section the reader picks stays current until they scroll.** Picking it from the list (or the phone dropdown), or opening the page at a link to it, records where the jump landed. While the page stays there, give or take 2 pixels, that section is current, even at the bottom of the page.
- **The jump itself doesn't count as scrolling.** The landing position is recorded in the first animation frame after the click, before the jump's scroll event is handled.
- **Any scroll after that** returns to the usual rules: the line a quarter down the window, and the last section at the bottom.
- The rule is pure logic (`lib/services/reading/current-section.ts`, with unit tests). `SurahReader` measures the page and calls it.

## Alternatives

- **Drop the bottom rule:** a short last section could then never become current by scrolling.
- **Keep the choice for a fixed time, such as a second:** a reader who scrolls at once would see the wrong section, and one who waits would lose the choice without moving.
- **Add space after the last section,** so every section can reach the top: a large empty area at the end of short pages, only to fix the highlight.

## Consequences

- Picking a section always shows that section in the list, the card and the questions panel.
- The current section now depends on how the reader got there, not only on what is in view. A reader who picks a section, then resizes the window without scrolling, keeps the section they picked.
