/** A reading section on the page: its position, and how far its top is below the window's top. */
export type SectionTop = { position: number; top: number };

/**
 * A section the reader chose (from the section list, or a link to it), and the scroll position
 * the page jumped to for it; `landedAt` is null until the jump has happened.
 */
export type Choice = { position: number; landedAt: number | null };

/** How far the page may move from where a jump landed and still count as not scrolled. */
const SCROLL_TOLERANCE = 2;

/** Whether the page has scrolled away from where the jump to a chosen section landed. */
export function scrolledAway(choice: Choice, scrollY: number): boolean {
  return choice.landedAt !== null && Math.abs(scrollY - choice.landedAt) > SCROLL_TOLERANCE;
}

type PageState = {
  /** In page order. */
  sections: SectionTop[];
  windowHeight: number;
  /** Scrolled all the way down (and not at the top). */
  atBottom: boolean;
  /** A chosen section the reader hasn't scrolled away from, if any. */
  choice: Choice | null;
};

/**
 * The section the reader is at:
 * - a section they chose, until they scroll away from it (issue 64: a jump to a section near the
 *   end of a short page lands at the bottom, which would otherwise mark the last section);
 * - else the last section, once the page is scrolled to the bottom, since the last sections of a
 *   page may never reach the line below;
 * - else the last section whose top has passed a line a quarter down the window, or the first.
 */
export function currentSectionAt({
  sections,
  windowHeight,
  atBottom,
  choice,
}: PageState): number | undefined {
  if (choice && sections.some((section) => section.position === choice.position)) {
    return choice.position;
  }
  if (atBottom) {
    return sections.at(-1)?.position;
  }
  const line = windowHeight / 4;
  const passed = sections.filter((section) => section.top <= line);
  return (passed.at(-1) ?? sections[0])?.position;
}
