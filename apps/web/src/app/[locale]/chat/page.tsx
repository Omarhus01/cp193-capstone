import { Suspense } from "react";
import { ChatScreen } from "@/components/chat/ChatScreen";
import type { Locale } from "@/i18n/locale";
import { requireUserId } from "@/lib/services/auth/require-user";
import { loadConversationList } from "@/lib/services/chat/conversation";

// A question reads the question, searches the books and waits for the model, which can take
// 10–20 seconds (ADR 0030, 0033).
export const maxDuration = 60;

/** The Chat page with a new conversation (ADR 0033). Logged-in readers only. */
export default function ChatPage({ params }: PageProps<"/[locale]/chat">) {
  // The session and the reader's conversations are only known at request time.
  return (
    <Suspense>
      <NewChat params={params} />
    </Suspense>
  );
}

async function NewChat({ params }: Pick<PageProps<"/[locale]/chat">, "params">) {
  const locale = (await params).locale as Locale;
  await requireUserId(locale, `/${locale}/chat`);
  const conversations = await loadConversationList(locale);
  return <ChatScreen locale={locale} conversations={conversations} conversation={null} />;
}
