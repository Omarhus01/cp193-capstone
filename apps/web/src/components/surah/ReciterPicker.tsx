"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { RECITERS, isReciterId } from "@/lib/services/reading/recitation";
import { useRecitation } from "./RecitationPlayer";
import { useReader } from "./SurahReader";

/**
 * Picks whose recitation the Listen buttons play. The choice is kept like the other reading
 * preferences (ADR 0014); changing it stops what is playing.
 */
export function ReciterPicker() {
  const t = useTranslations("surah");
  const { preferences, setPreference } = useReader();
  const { stop } = useRecitation();
  const id = useId();

  return (
    <div className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm">
      <label htmlFor={id}>{t("reciter")}</label>
      <select
        id={id}
        value={preferences.reciter}
        onChange={(event) => {
          const reciter = event.target.value;
          if (isReciterId(reciter)) {
            stop();
            setPreference("reciter", reciter);
          }
        }}
        className="max-w-full rounded bg-transparent font-medium text-brand focus-visible:outline-2 focus-visible:outline-brand"
      >
        {RECITERS.map(({ id: reciter }) => (
          <option key={reciter} value={reciter}>
            {t(`reciters.${reciter}`)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** "Recitation: Mahmoud Khalil al-Husary (EveryAyah)", naming the chosen reciter and the source. */
export function RecitationCredit() {
  const t = useTranslations("surah");
  const { preferences } = useReader();
  return (
    <p className="text-xs text-ink-muted">
      {t.rich("recitationCredit", {
        name: t(`reciters.${preferences.reciter}`),
        source: (chunks) => (
          <a
            href="https://everyayah.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`EveryAyah ${t("feedback.newTab")}`}
            className="underline hover:text-brand"
          >
            {chunks}
          </a>
        ),
      })}
    </p>
  );
}
