"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useRouter } from "@/i18n/navigation";
import type { AskTarget } from "@/lib/services/ask/types";
import { chatPath } from "@/lib/services/chat/paths";
import { ChatComposer } from "./ChatComposer";
import { ChatNotes } from "./ChatNotes";
import { useConversation } from "./ConversationProvider";
import { ConversationProblem, ConversationTurns } from "./ConversationTurns";

/**
 * The open conversation on the Chat page (ADR 0033): its turns, oldest first, then the question
 * box. A new conversation gets its own address once its first question is saved, so it reopens
 * from there, and the list beside it is brought up to date after each question.
 */
export function ChatConversation({
  conversationId,
  target,
}: {
  /** The conversation the page was opened at; null for a new one. */
  conversationId: string | null;
  target: AskTarget;
}) {
  const t = useTranslations("chat");
  const router = useRouter();
  const { state } = useConversation();
  const turns = useRef(state.turns.length);

  useEffect(() => {
    if (state.turns.length === turns.current) {
      return;
    }
    turns.current = state.turns.length;
    if (state.conversationId && state.conversationId !== conversationId) {
      router.replace(chatPath(state.conversationId), { scroll: false });
    } else {
      router.refresh();
    }
  }, [state.turns.length, state.conversationId, conversationId, router]);

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite" className="flex flex-col gap-3">
        <ConversationTurns order="oldest" />
        <ConversationProblem />
      </div>
      <div className="rounded-xl border border-line bg-white p-4">
        <ChatComposer target={target} label={t("askLabel")} placeholder={t("askPlaceholder")} />
      </div>
      <ChatNotes />
    </div>
  );
}
