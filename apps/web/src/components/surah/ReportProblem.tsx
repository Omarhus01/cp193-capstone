"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";
import { report, type ReportState } from "@/app/[locale]/qa-actions";
import type { Locale } from "@/i18n/locale";
import { REPORT_MAX, type ReportResult } from "@/lib/services/ask/types";

const INITIAL: ReportState = { result: null };

/**
 * "Report a problem" under a generated answer (ADR 0031): a short note, saved with the answer in
 * the private question log for the project team. Readers never see anyone's reports.
 */
export function ReportProblem({
  logId,
  locale,
  next,
}: {
  logId: number;
  locale: Locale;
  /** The page a reader whose session ended comes back to after logging in. */
  next: string;
}) {
  const t = useTranslations("qa.ask.report");
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(report, INITIAL);

  if (state.result?.kind === "saved") {
    return (
      <p role="status" className="mt-3 text-xs text-ink-muted">
        {t("saved")}
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 text-xs text-brand underline underline-offset-2"
      >
        {t("button")}
      </button>
    );
  }
  return (
    <form action={formAction} className="mt-3">
      <label htmlFor={noteId} className="mb-1 block text-xs font-semibold">
        {t("label")}
      </label>
      <textarea
        id={noteId}
        name="note"
        required
        rows={2}
        maxLength={REPORT_MAX}
        placeholder={t("placeholder")}
        className="w-full resize-y rounded-md border border-line bg-white px-3 py-2 text-sm"
      />
      <input type="hidden" name="logId" value={logId} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <p className="mt-1 text-xs text-ink-muted">{t("who")}</p>
      {state.result ? <ReportError result={state.result} /> : null}
      <div className="mt-2 flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {pending ? t("pending") : t("submit")}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md border border-line px-3 py-1.5 text-xs"
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

function ReportError({ result }: { result: ReportResult }) {
  const t = useTranslations("qa.ask.report");
  if (result.kind === "saved") {
    return null;
  }
  const message =
    result.kind === "failed"
      ? t("failed")
      : result.problem === "tooLong"
        ? t("tooLong", { max: REPORT_MAX })
        : t(result.problem);
  return (
    <p role="alert" className="mt-1 text-xs text-ink-muted">
      {message}
    </p>
  );
}
