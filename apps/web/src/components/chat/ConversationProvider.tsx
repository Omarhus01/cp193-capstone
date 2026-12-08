"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useActionState,
  type ReactNode,
} from "react";
import { askChat, type ChatState } from "@/app/[locale]/chat-actions";
import type { Locale } from "@/i18n/locale";
import type { ConversationView } from "@/lib/services/chat/types";

type Conversation = {
  state: ChatState;
  /** Sends a question form. */
  ask: (formData: FormData) => void;
  pending: boolean;
  /** The verses of the question being asked ("2:1-5"), or "general"; null when none is. */
  asking: string | null;
  /** The verses of the last question sent from this page, answered or not; null before one. */
  lastAsked: string | null;
  /** Starts a new conversation: the next question won't continue this one. */
  startNew: () => void;
  locale: Locale;
  /** Where a reader whose session ended comes back to after logging in. */
  next: string;
};

const ConversationContext = createContext<Conversation | null>(null);

export function useConversation(): Conversation {
  const conversation = useContext(ConversationContext);
  if (!conversation) {
    throw new Error("useConversation must be used inside <ConversationProvider>");
  }
  return conversation;
}

/** The state of a saved conversation (null: none yet) as the page starts. */
export function initialChatState(conversation: ConversationView | null): ChatState {
  return {
    conversationId: conversation?.id ?? null,
    turns: conversation?.turns ?? [],
    latestSpan: conversation?.turns.at(-1)?.about ?? null,
    problem: null,
    unsaved: false,
  };
}

const EMPTY = initialChatState(null);

type ConversationProviderProps = {
  initial: ConversationView | null;
  locale: Locale;
  next: string;
  children: ReactNode;
};

/**
 * One conversation for the whole page (ADR 0033): every ask box on a surah page (the side panel,
 * and the one under each section on phones) continues the same conversation, as does the Chat
 * page's box. "New conversation" starts an empty one.
 */
export function ConversationProvider({ initial, ...props }: ConversationProviderProps) {
  const [generation, setGeneration] = useState(0);
  const startNew = useCallback(() => setGeneration((g) => g + 1), []);
  return (
    // A new generation remounts the state with an empty conversation.
    <ConversationState
      key={generation}
      initial={generation === 0 ? initialChatState(initial) : EMPTY}
      startNew={startNew}
      {...props}
    />
  );
}

function ConversationState({
  initial,
  startNew,
  locale,
  next,
  children,
}: Omit<ConversationProviderProps, "initial"> & { initial: ChatState; startNew: () => void }) {
  const [state, formAction, pending] = useActionState(askChat, initial);
  const [asking, setAsking] = useState<string | null>(null);
  const ask = useCallback(
    (formData: FormData) => {
      setAsking(String(formData.get("span") || "general"));
      formAction(formData);
    },
    [formAction],
  );
  const value = useMemo(
    () => ({
      state,
      ask,
      pending,
      asking: pending ? asking : null,
      lastAsked: asking,
      startNew,
      locale,
      next,
    }),
    [state, ask, pending, asking, startNew, locale, next],
  );
  return <ConversationContext.Provider value={value}>{children}</ConversationContext.Provider>;
}
