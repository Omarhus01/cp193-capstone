"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import type { Locale } from "@/i18n/locale";
import {
  currentSectionAt,
  scrolledAway,
  type Choice,
} from "@/lib/services/reading/current-section";
import { preferenceCookie, type ReadingPreferences } from "@/lib/services/reading/preferences";

/** The word whose popover is open. `pinned` once clicked, tapped or focused (not just hovered). */
export type OpenWord = { key: string; pinned: boolean; focus: boolean };

type Reader = {
  locale: Locale;
  preferences: ReadingPreferences;
  setPreference: <K extends keyof ReadingPreferences>(key: K, value: ReadingPreferences[K]) => void;
  /** The position of the reading section the reader is at. */
  currentSection: number;
  /** The reader picked a section to jump to: it stays current until they scroll. */
  chooseSection: (position: number) => void;
  /** One word popover is open at a time, across the page. */
  openWord: OpenWord | null;
  setOpenWord: Dispatch<SetStateAction<OpenWord | null>>;
};

const ReaderContext = createContext<Reader | null>(null);

export function useReader(): Reader {
  const reader = useContext(ReaderContext);
  if (!reader) {
    throw new Error("useReader must be used inside <SurahReader>");
  }
  return reader;
}

type SurahReaderProps = {
  locale: Locale;
  initialPreferences: ReadingPreferences;
  firstSection: number;
  children: ReactNode;
};

/**
 * Holds the surah page's state for its columns: the reader's preferences, the section in view,
 * and the open word popover. The preferences are data attributes on the wrapper, so the English
 * and pronunciation lines are shown or hidden with CSS, and the server renders the stored choice
 * from the cookie without a flash.
 */
export function SurahReader({
  locale,
  initialPreferences,
  firstSection,
  children,
}: SurahReaderProps) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [currentSection, setCurrentSection] = useState(firstSection);
  const [openWord, setOpenWord] = useState<OpenWord | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const choice = useRef<Choice | null>(null);

  const setPreference = useCallback(
    <K extends keyof ReadingPreferences>(key: K, value: ReadingPreferences[K]) => {
      setPreferences((current) => ({ ...current, [key]: value }));
      document.cookie = preferenceCookie(key, value);
    },
    [],
  );

  const chooseSection = useCallback((position: number) => {
    setCurrentSection(position);
    choice.current = { position, landedAt: null };
    // The jump comes right after this (the link's own action, or scrollIntoView). Its scroll is
    // handled in a later animation frame than this one, which records where the jump landed, so
    // the jump itself doesn't count as the reader scrolling away.
    requestAnimationFrame(() => {
      if (choice.current?.position === position) {
        choice.current.landedAt = window.scrollY;
      }
    });
  }, []);

  // Follows the section in view as the reader scrolls (lib/services/reading/current-section.ts).
  useEffect(() => {
    const sections = [...(wrapper.current?.querySelectorAll<HTMLElement>("[data-section]") ?? [])];
    if (sections.length === 0) {
      return;
    }
    // Opening the page at a section's link, or at a verse's (an answer's verse link, ADR 0033),
    // counts as choosing that section. On a full load the browser has already jumped; an in-app
    // link (from the Chat page or another surah) arrives before the verses have streamed in, so
    // the jump is made here.
    const target = window.location.hash
      ? document.getElementById(decodeURIComponent(window.location.hash.slice(1)))
      : null;
    const linked = sections.find((section) => section === target?.closest("[data-section]"));
    if (target && linked) {
      chooseSection(Number(linked.dataset.section));
      target.scrollIntoView();
    }
    let frame = 0;
    function update() {
      frame = 0;
      if (choice.current && scrolledAway(choice.current, window.scrollY)) {
        choice.current = null;
      }
      const atBottom =
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const position = currentSectionAt({
        sections: sections.map((section) => ({
          position: Number(section.dataset.section),
          top: section.getBoundingClientRect().top,
        })),
        windowHeight: window.innerHeight,
        atBottom,
        choice: choice.current,
      });
      if (position !== undefined) {
        setCurrentSection(position);
      }
    }
    function schedule() {
      frame ||= requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [chooseSection]);

  const reader = useMemo(
    () => ({
      locale,
      preferences,
      setPreference,
      currentSection,
      chooseSection,
      openWord,
      setOpenWord,
    }),
    [locale, preferences, setPreference, currentSection, chooseSection, openWord],
  );

  return (
    <ReaderContext.Provider value={reader}>
      <div
        ref={wrapper}
        className="group/reader"
        data-show-english={preferences.showEnglish}
        data-show-pronunciation={preferences.showPronunciation}
      >
        {children}
      </div>
    </ReaderContext.Provider>
  );
}
