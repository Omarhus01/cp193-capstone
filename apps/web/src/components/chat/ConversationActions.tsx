"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { chatPath } from "@/lib/services/chat/paths";
import { useConversation } from "./ConversationProvider";

/**
 * Under a surah page's ask box, once the conversation has a turn: "Continue in chat" opens it on
 * the Chat page, and "New conversation" starts another (ADR 0033).
 */
export function ConversationActions() {
  const t = useTranslations("qa.ask");
  const { state, startNew, pending } = useConversation();
  if (state.turns.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      {state.conversationId ? (
        <Link
          href={chatPath(state.conversationId)}
          className="font-semibold text-brand underline underline-offset-2"
        >
          {t("continueInChat")}
        </Link>
      ) : null}
      <button
        type="button"
        onClick={startNew}
        disabled={pending}
        className="font-semibold text-brand underline underline-offset-2 disabled:opacity-60"
      >
        {t("newConversation")}
      </button>
    </div>
  );
}
