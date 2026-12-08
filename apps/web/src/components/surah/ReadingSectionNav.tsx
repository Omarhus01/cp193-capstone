"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, type ChangeEvent } from "react";
import { ArabicText } from "@/components/text/ArabicText";
import { scrollTopToShow } from "@/lib/services/reading/list-scroll";
import type { SectionView } from "@/lib/services/reading/surah-view";
import { useReader } from "./SurahReader";

export type SectionNavItem = Pick<
  SectionView,
  "position" | "kind" | "page" | "anchor" | "label" | "previewAr" | "published"
>;

/**
 * The surah page's sidebar: its reading sections and page blocks, with the one in view
 * highlighted. A list on wide screens, a dropdown on phones. A reading section whose explanation
 * isn't published is marked as in review; page blocks have no explanation yet and no mark.
 *
 * On wide screens the list fits the window and scrolls on its own, keeping the block in view
 * visible in it (ADR 0032).
 */
export function ReadingSectionNav({ sections }: { sections: SectionNavItem[] }) {
  const t = useTranslations("surah");
  const { currentSection, chooseSection } = useReader();
  const selectId = useId();
  const list = useRef<HTMLUListElement>(null);
  const labelOf = (section: SectionNavItem) =>
    section.kind === "page" && section.page
      ? t("pageLabel", { page: section.page, range: section.label })
      : section.label;
  const inReview = (section: SectionNavItem) => section.kind === "section" && !section.published;

  // Scrolls the list, and only the list: scrollIntoView would also move the page under the reader.
  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (!list.current || !current) {
      return;
    }
    const listBox = list.current.getBoundingClientRect();
    const itemBox = current.getBoundingClientRect();
    list.current.scrollTop = scrollTopToShow({
      itemTop: itemBox.top - listBox.top + list.current.scrollTop,
      itemHeight: itemBox.height,
      listScrollTop: list.current.scrollTop,
      listHeight: list.current.clientHeight,
    });
  }, [currentSection]);

  function onSelect(event: ChangeEvent<HTMLSelectElement>) {
    const section = sections.find((s) => s.position === Number(event.target.value));
    if (section) {
      chooseSection(section.position);
      document.getElementById(section.anchor)?.scrollIntoView();
      history.replaceState(null, "", `#${section.anchor}`);
    }
  }

  return (
    <>
      {/* Fits the window under the column's sticky top (top-6, and as much below). */}
      <nav
        aria-label={t("readingSections")}
        className="hidden max-h-[calc(100dvh-3rem)] flex-col lg:flex"
      >
        <h2 className="mb-2 px-1 text-xs font-semibold text-ink-muted">{t("readingSections")}</h2>
        <ul ref={list} className="flex min-h-0 flex-col gap-1 overflow-y-auto">
          {sections.map((section) => {
            const current = section.position === currentSection;
            return (
              <li key={section.position}>
                <a
                  href={`#${section.anchor}`}
                  aria-current={current ? "location" : undefined}
                  onClick={() => chooseSection(section.position)}
                  className={`block rounded-lg border-l-4 px-3 py-2 ${
                    current ? "border-brand bg-brand-soft" : "border-transparent hover:bg-white"
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{labelOf(section)}</span>
                    {inReview(section) ? (
                      <span className="text-xs text-ink-muted">{t("inReview")}</span>
                    ) : null}
                  </span>
                  <ArabicText as="span" size="sm" className="block">
                    {section.previewAr}
                  </ArabicText>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="lg:hidden">
        <label htmlFor={selectId} className="mb-1 block text-xs font-semibold text-ink-muted">
          {t("readingSections")}
        </label>
        <select
          id={selectId}
          value={currentSection}
          onChange={onSelect}
          className="w-full rounded-lg border border-line bg-white px-3 py-2"
        >
          {sections.map((section) => (
            <option key={section.position} value={section.position}>
              {inReview(section) ? `${labelOf(section)} · ${t("inReview")}` : labelOf(section)}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
