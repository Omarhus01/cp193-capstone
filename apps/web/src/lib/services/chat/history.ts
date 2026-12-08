import type { SavedMessage } from "@/lib/domain/chat";
import type { HistoryTurn } from "@/lib/domain/qa";
import type { AnswerParagraphView } from "@/lib/services/ask/types";
import { parseSavedAnswer } from "./saved-answer";
import type { ChatTurn } from "./types";

// A conversation's saved messages as the reader sees them (turns), and as a follow-up question
// takes them (history: ADR 0033).

/** How many earlier questions, with their answers, go with a follow-up. */
export const HISTORY_TURNS = 3;
/** How much of each earlier message goes with it, in characters. */
export const HISTORY_CHARS = 2000;

/** What an earlier declined question's answer reads as in the history. */
export const DECLINED_IN_HISTORY =
  "[No answer: the sources found did not support an answer to this question.]";

/** The saved messages as turns: each question with the answer saved after it. */
export function turnsFrom(messages: readonly SavedMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      turns.push({
        key: String(message.id),
        question: message.text,
        about: message.span,
        answer: { kind: "declined" },
      });
      continue;
    }
    const turn = turns[turns.length - 1];
    if (!turn) {
      continue;
    }
    const paragraphs = message.outcome === "answered" ? parseSavedAnswer(message.sources) : null;
    turn.answer = paragraphs
      ? { kind: "answered", paragraphs, logId: message.logId }
      : { kind: "declined" };
  }
  return turns;
}

/**
 * The last HISTORY_TURNS questions and their answers, oldest first, for a follow-up: earlier
 * answers as their plain text, declined ones as a note. Background only, never a source.
 */
export function historyFrom(
  messages: readonly SavedMessage[],
  turns: number = HISTORY_TURNS,
): HistoryTurn[] {
  return turnsFrom(messages)
    .slice(-turns)
    .flatMap((turn) => [
      { role: "user" as const, content: cut(turn.question) },
      {
        role: "assistant" as const,
        content: cut(
          turn.answer.kind === "answered"
            ? answerText(turn.answer.paragraphs)
            : DECLINED_IN_HISTORY,
        ),
      },
    ]);
}

/** An answer as plain text, quotes and verse numbers as the model writes them. */
export function answerText(paragraphs: readonly AnswerParagraphView[]): string {
  return paragraphs
    .map(({ segments }) =>
      segments
        .map((s) =>
          s.kind === "text"
            ? s.text
            : s.kind === "quran"
              ? `﴿${s.textAr}﴾ (${s.ref})`
              : `(${s.ref})`,
        )
        .join(""),
    )
    .join("\n\n");
}

function cut(text: string): string {
  return text.length > HISTORY_CHARS ? `${text.slice(0, HISTORY_CHARS)}…` : text;
}
