"use client";

import { useTranslations } from "next-intl";
import { ReportProblem } from "@/components/surah/ReportProblem";
import { answerLanguageOf } from "@/lib/services/ask/language";
import { spanLabel } from "@/lib/services/ask/span";
import { QUESTION_MAX } from "@/lib/services/ask/types";
import type { ChatTurn } from "@/lib/services/chat/types";
import type { ChatProblem } from "@/app/[locale]/chat-actions";
import { useConversation } from "./ConversationProvider";
import { ChatAnswer } from "./ChatAnswer";

/**
 * The conversation's turns: each question, the verses it was about, and its answer with "Report a
 * problem" (ADR 0033). The surah page's panel shows the newest first, under its ask box; the Chat
 * page the oldest first, above its box.
 */
export function ConversationTurns({ order }: { order: "newest" | "oldest" }) {
  const t = useTranslations("qa.ask");
  const { state } = useConversation();
  if (state.turns.length === 0) {
    return null;
  }
  const turns = order === "newest" ? [...state.turns].reverse() : state.turns;
  return (
    <ol aria-label={t("conversationLabel")} className="flex flex-col gap-3">
      {turns.map((turn) => (
        <li key={turn.key}>
          <Turn turn={turn} />
        </li>
      ))}
    </ol>
  );
}

function Turn({ turn }: { turn: ChatTurn }) {
  const t = useTranslations("qa.ask");
  const { locale, next } = useConversation();
  return (
    <section aria-label={t("answerLabel")} className="rounded-lg border border-line bg-page p-3">
      <p className="text-xs text-ink-muted">
        {turn.about ? t("youAsked", { range: spanLabel(turn.about) }) : t("youAskedGeneral")}
      </p>
      <p className="mt-0.5 text-sm font-semibold">{turn.question}</p>
      {turn.answer.kind === "answered" ? (
        <>
          <ChatAnswer
            paragraphs={turn.answer.paragraphs}
            language={answerLanguageOf(turn.question)}
          />
          {turn.answer.logId !== null ? (
            <ReportProblem logId={turn.answer.logId} locale={locale} next={next} />
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-sm">{t("declined")}</p>
      )}
    </section>
  );
}

/** What went wrong with the last question, announced when it happens; the unsaved-answer note. */
export function ConversationProblem() {
  const t = useTranslations("qa.ask");
  const { state, pending } = useConversation();
  if (pending) {
    return null;
  }
  if (state.unsaved) {
    return (
      <p role="status" className="text-xs text-ink-muted">
        {t("unsaved")}
      </p>
    );
  }
  return state.problem ? (
    <p role="alert" className="text-sm text-ink-muted">
      {problemText(state.problem, t)}
    </p>
  ) : null;
}

function problemText(
  problem: ChatProblem,
  t: ReturnType<typeof useTranslations<"qa.ask">>,
): string {
  if (problem.kind !== "invalid") {
    return t(problem.kind);
  }
  return problem.problem === "tooLong" ? t("tooLong", { max: QUESTION_MAX }) : t(problem.problem);
}
