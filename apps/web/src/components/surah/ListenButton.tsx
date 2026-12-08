"use client";

import { useTranslations } from "next-intl";
import { PauseIcon, PlayIcon } from "@/components/icons";
import type { VerseRef } from "@/lib/domain/content";
import { useRecitation } from "./RecitationPlayer";

type ListenProps = {
  /** The section's position on the page. */
  section: number;
  /** The section's label ("1:1–2"), which names the button for screen readers. */
  label: string;
  verses: VerseRef[];
};

/** A section's Listen button. While its section plays it is a Pause button; Listen then resumes. */
export function ListenButton({ section, label, verses }: ListenProps) {
  const t = useTranslations("surah");
  const { state, listen, pause } = useRecitation();
  const playing = state.status === "playing" && state.section === section;

  return (
    <button
      type="button"
      aria-label={playing ? t("pauseSection", { label }) : t("listenTo", { label })}
      onClick={() => (playing ? pause() : listen(section, verses))}
      className="flex items-center gap-1 rounded-full border border-line px-3 py-1 text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand"
    >
      {playing ? <PauseIcon className="size-3" /> : <PlayIcon className="size-3" />}
      {playing ? t("pause") : t("listen")}
    </button>
  );
}

/** "Audio couldn't load. Try again.", under a section whose audio failed, until the next press. */
export function ListenError({ section }: { section: number }) {
  const t = useTranslations("surah");
  const { state } = useRecitation();
  const failed = state.status === "idle" && state.failedSection === section;
  return (
    <p role="alert" className="mt-2 text-sm text-red-800 empty:hidden">
      {failed ? t("audioError") : null}
    </p>
  );
}
