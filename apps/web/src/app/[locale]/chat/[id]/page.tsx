import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatScreen } from "@/components/chat/ChatScreen";
import type { Locale } from "@/i18n/locale";
import { requireUserId } from "@/lib/services/auth/require-user";
import { loadConversation, loadConversationList } from "@/lib/services/chat/conversation";

// A question reads the question, searches the books and waits for the model, which can take
// 10–20 seconds (ADR 0030, 0033).
export const maxDuration = 60;

type ConversationPageProps = PageProps<"/[locale]/chat/[id]">;

/**
 * One of the reader's conversations on the Chat page (ADR 0033), from a surah page or the Chat
 * page. Logged-in readers only; another reader's conversation is not found.
 */
export default function ConversationPage({ params }: ConversationPageProps) {
  // The session and the reader's conversations are only known at request time.
  return (
    <Suspense>
      <OpenChat params={params} />
    </Suspense>
  );
}

async function OpenChat({ params }: Pick<ConversationPageProps, "params">) {
  const { locale: localeParam, id } = await params;
  const locale = localeParam as Locale;
  await requireUserId(locale, `/${locale}/chat/${id}`);
  const [conversations, conversation] = await Promise.all([
    loadConversationList(locale),
    loadConversation(id),
  ]);
  if (!conversation) {
    notFound();
  }
  return <ChatScreen locale={locale} conversations={conversations} conversation={conversation} />;
}
