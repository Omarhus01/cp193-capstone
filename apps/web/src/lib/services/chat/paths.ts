/** The Chat page, or one conversation on it, without the locale (Link adds it). */
export function chatPath(conversationId?: string | null): string {
  return conversationId ? `/chat/${conversationId}` : "/chat";
}
