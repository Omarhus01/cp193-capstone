"use client";

import { useTranslations } from "next-intl";
import type { SwitchPreference } from "@/lib/services/reading/preferences";
import { RecitationCredit, ReciterPicker } from "./ReciterPicker";
import { useReader } from "./SurahReader";

/**
 * The reader's switches and reciter, the recitation's credit, and a hint about underlined words when
 * the surah has word meanings.
 */
export function ReadingControls({ hasWordMeanings }: { hasWordMeanings: boolean }) {
  const t = useTranslations("surah");
  const { locale } = useReader();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {/* English pages already show the English. */}
        {locale === "ko" ? <Toggle preference="showEnglish" label={t("showEnglish")} /> : null}
        <Toggle preference="showPronunciation" label={t("showPronunciation")} />
        <ReciterPicker />
        {hasWordMeanings ? (
          <p className="text-sm text-ink-muted lg:ml-auto">{t("wordHint")}</p>
        ) : null}
      </div>
      <RecitationCredit />
    </div>
  );
}

function Toggle({ preference, label }: { preference: SwitchPreference; label: string }) {
  const { preferences, setPreference } = useReader();
  const on = preferences[preference];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setPreference(preference, !on)}
      className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm"
    >
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-brand" : "bg-line"}`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${
            on ? "left-[1.125rem]" : "left-0.5"
          }`}
        />
      </span>
      {label}
    </button>
  );
}
