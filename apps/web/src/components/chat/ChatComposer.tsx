"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { spanLabel } from "@/lib/services/ask/span";
import { QUESTION_MAX, QUESTION_MIN, type AskTarget } from "@/lib/services/ask/types";
import { useConversation } from "./ConversationProvider";

type ChatComposerProps = {
  target: AskTarget;
  /** The label above the box, and the hint inside it. */
  label: string;
  placeholder: string;
};

/**
 * The question box and its button (ADR 0033). A section's box says which verses the question is
 * about. Every box on a page continues the page's one conversation, so while one question is
 * being answered, no box sends another.
 */
export function ChatComposer({ target, label, placeholder }: ChatComposerProps) {
  const t = useTranslations("qa.ask");
  const inputId = useId();
  const { state, ask, pending, asking, locale, next } = useConversation();
  const span = target.kind === "section" ? target.span : "";
  const askingHere = asking === (span || "general");
  return (
    <form action={ask}>
      <label htmlFor={inputId} className="mb-1 block text-xs font-semibold">
        {label}
      </label>
      <textarea
        id={inputId}
        name="question"
        required
        rows={2}
        minLength={QUESTION_MIN}
        maxLength={QUESTION_MAX}
        placeholder={placeholder}
        className="w-full resize-y rounded-md border border-line bg-white px-3 py-2 text-sm"
      />
      <input type="hidden" name="conversationId" value={state.conversationId ?? ""} />
      <input type="hidden" name="target" value={target.kind} />
      <input type="hidden" name="span" value={span} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {/* Wraps with large text, rather than pushing the button past the panel's edge. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {span ? (
          <p className="text-xs text-ink-muted">{t("about", { range: spanLabel(span) })}</p>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={pending || (target.kind === "section" && !span)}
          className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {askingHere ? t("pending") : t("submit")}
        </button>
      </div>
    </form>
  );
}
