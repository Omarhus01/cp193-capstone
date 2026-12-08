"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import { ask, type AskState } from "@/app/[locale]/qa-actions";
import { ArabicText } from "@/components/text/ArabicText";
import type { Locale } from "@/i18n/locale";
import { parseSpan, spanLabel } from "@/lib/services/ask/span";
import { surahPagePath } from "@/lib/services/auth/paths";
import {
  QUESTION_MAX,
  QUESTION_MIN,
  type AnswerParagraphView,
  type AskResult,
} from "@/lib/services/ask/types";
import { ReportProblem } from "./ReportProblem";
import { SourceChips } from "./SourceLink";

const INITIAL: AskState = { question: "", span: "", result: null };

// The reader's own question about the verses in view (ADR 0031). The answer is generated from the
// sources, not reviewed, so it is labelled and shown apart from the prepared answers (ADR 0018).
// The form, the answer and the notes are separate parts, so the questions panel can keep the form
// in view at its top while the answer scrolls with the questions below it (ADR 0032).

/** The ask box's state, shared by its form and its answer. */
export type Ask = {
  state: AskState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  span: string;
  locale: Locale;
  /** Where a reader whose session ended comes back to after logging in. */
  next: string;
};

/** The state of a question about `span` (a block's verses, "2:1-5"). */
export function useAsk(span: string, locale: Locale): Ask {
  const [state, formAction, pending] = useActionState(ask, INITIAL);
  const surah = parseSpan(span)?.surah;
  const next = surah ? surahPagePath(locale, surah) : `/${locale}`;
  return { state, formAction, pending, span, locale, next };
}

/** The question box and its button, with the verses the question is about. */
export function AskForm({ ask: { formAction, pending, span, locale, next } }: { ask: Ask }) {
  const t = useTranslations("qa");
  const inputId = useId();
  return (
    <form action={formAction}>
      <label htmlFor={inputId} className="mb-1 block text-xs font-semibold">
        {t("askLabel")}
      </label>
      <textarea
        id={inputId}
        name="question"
        required
        rows={2}
        minLength={QUESTION_MIN}
        maxLength={QUESTION_MAX}
        placeholder={t("askPlaceholder")}
        className="w-full resize-y rounded-md border border-line bg-white px-3 py-2 text-sm"
      />
      <input type="hidden" name="span" value={span} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {/* Wraps with large text, rather than pushing the button past the panel's edge. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-xs text-ink-muted">{t("ask.about", { range: spanLabel(span) })}</p>
        <button
          type="submit"
          disabled={pending || !span}
          className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? t("ask.pending") : t("ask.submit")}
        </button>
      </div>
    </form>
  );
}

/** The last question asked and what came of it, announced when it arrives. */
export function AskAnswer({ ask: { state, pending, locale, next } }: { ask: Ask }) {
  return (
    <div aria-live="polite">
      {state.result && !pending ? (
        <AskOutcome state={state} result={state.result} locale={locale} next={next} />
      ) : null}
    </div>
  );
}

/** What happens when the sources don't support an answer, the search's credit, and privacy. */
export function AskNotes() {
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

/** The last question and what came of it. */
function AskOutcome({
  state,
  result,
  locale,
  next,
}: {
  state: AskState;
  result: AskResult;
  locale: Locale;
  next: string;
}) {
  const t = useTranslations("qa.ask");
  if (result.kind === "invalid") {
    return (
      <p role="alert" className="mt-3 text-sm text-ink-muted">
        {result.problem === "tooLong" ? t("tooLong", { max: QUESTION_MAX }) : t(result.problem)}
      </p>
    );
  }
  return (
    <section
      aria-label={t("answerLabel")}
      className="mt-4 rounded-lg border border-line bg-page p-3"
    >
      <p className="text-xs text-ink-muted">{t("youAsked", { range: spanLabel(state.span) })}</p>
      <p className="mt-0.5 text-sm font-semibold">{state.question}</p>
      {result.kind === "answered" ? (
        <>
          <Answer paragraphs={result.paragraphs} />
          {/* A new answer starts a new report. */}
          <ReportProblem key={result.logId} logId={result.logId} locale={locale} next={next} />
        </>
      ) : (
        <p className="mt-2 text-sm">{t(result.kind)}</p>
      )}
    </section>
  );
}

/** A generated answer: its label, then each paragraph with its Quran quotes and source chips. */
function Answer({ paragraphs }: { paragraphs: AnswerParagraphView[] }) {
  const t = useTranslations("qa.ask");
  return (
    <div className="mt-2">
      <p className="rounded bg-white px-2 py-1 text-xs text-ink-muted">{t("generated")}</p>
      {paragraphs.map((paragraph, i) => (
        <p key={i} className="mt-2 text-sm leading-relaxed">
          {paragraph.segments.map((segment, j) =>
            segment.kind === "text" ? (
              <span key={j}>{segment.text}</span>
            ) : (
              <span key={j}>
                <ArabicText as="span" size="sm">
                  {segment.textAr}
                </ArabicText>{" "}
                <span className="text-xs text-ink-muted">({segment.ref})</span>
              </span>
            ),
          )}{" "}
          <SourceChips sources={paragraph.sources} />
        </p>
      ))}
    </div>
  );
}
