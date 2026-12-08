import { getTranslations } from "next-intl/server";
import { PageLayout } from "@/components/layout/PageLayout";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locale";
import { parseSpan, spanLabel } from "@/lib/services/ask/span";
import type { AskTarget } from "@/lib/services/ask/types";
import { verseHref } from "@/lib/services/ask/verse-links";
import { chatPath } from "@/lib/services/chat/paths";
import type { ConversationSummary, ConversationView } from "@/lib/services/chat/types";
import { ChatConversation } from "./ChatConversation";
import { ConversationList } from "./ConversationList";
import { ConversationProvider } from "./ConversationProvider";

type ChatScreenProps = {
  locale: Locale;
  conversations: ConversationSummary[];
  /** The conversation opened, or null for a new general one. */
  conversation: ConversationView | null;
};

/**
 * The Chat page (ADR 0033): the reader's conversations on the left, the open one on the right.
 * A conversation from a surah page keeps asking about that surah's verses; a new one is general.
 */
export async function ChatScreen({ locale, conversations, conversation }: ChatScreenProps) {
  const t = await getTranslations("chat");
  const summary = conversation ? conversations.find((c) => c.id === conversation.id) : undefined;
  // A section conversation's next question is about the verses of its latest one.
  const sectionSpan =
    conversation?.target === "section"
      ? (conversation.turns.at(-1)?.about ?? conversation.span)
      : null;
  const target: AskTarget = sectionSpan
    ? { kind: "section", span: sectionSpan }
    : { kind: "general" };
  const next = `/${locale}${chatPath(conversation?.id)}`;
  const firstVerse = sectionSpan ? parseSpan(sectionSpan) : null;

  return (
    <PageLayout
      sidebar={
        <ConversationList conversations={conversations} currentId={conversation?.id ?? null} />
      }
    >
      <div className="flex flex-col gap-4">
        <header>
          <h1 className="text-2xl font-semibold break-words">
            {conversation?.title ?? t("title")}
          </h1>
          {sectionSpan && firstVerse ? (
            <p className="mt-1 text-sm text-ink-muted">
              {t("aboutSection", {
                surah: summary?.surahName ?? String(firstVerse.surah),
                range: spanLabel(sectionSpan),
              })}{" "}
              <Link
                href={verseHref({ surah: firstVerse.surah, ayah: firstVerse.from })}
                className="text-brand underline underline-offset-2"
              >
                {t("openSurah")}
              </Link>
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink-muted">{t("intro")}</p>
          )}
        </header>
        <ConversationProvider initial={conversation} locale={locale} next={next}>
          <ChatConversation conversationId={conversation?.id ?? null} target={target} />
        </ConversationProvider>
      </div>
    </PageLayout>
  );
}
