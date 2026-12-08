import { useTranslations } from "next-intl";

/** What happens when the sources don't support an answer, the search's credit, and privacy. */
export function ChatNotes() {
  const t = useTranslations("qa");
  return (
    <div>
      <p className="text-xs text-ink-muted">{t("declineNote")}</p>
      <p className="mt-1 text-xs text-ink-muted">
        {t.rich("ask.credit", {
          link: (chunks) => (
            <a
              href="https://athars.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand underline underline-offset-2"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{t("ask.privacy")}</p>
    </div>
  );
}
