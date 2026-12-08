"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { deleteChat, renameChat } from "@/app/[locale]/chat-actions";
import { Link, useRouter } from "@/i18n/navigation";
import { spanLabel } from "@/lib/services/ask/span";
import { chatPath } from "@/lib/services/chat/paths";
import { TITLE_MAX, type ConversationSummary } from "@/lib/services/chat/types";

type ConversationListProps = {
  conversations: ConversationSummary[];
  /** The conversation open on the page, if any. */
  currentId: string | null;
};

/**
 * The reader's conversations on the Chat page, the most recently used first (ADR 0033): those
 * from surah pages, labelled with their surah and verses, and general ones. Each can be opened,
 * renamed or deleted. On a large screen the list is the left column; on a phone it is behind a
 * button.
 */
export function ConversationList({ conversations, currentId }: ConversationListProps) {
  const t = useTranslations("chat");
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <nav aria-label={t("listLabel")} className="flex flex-col gap-3 lg:max-h-[calc(100dvh-3rem)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="self-start rounded-md border border-line px-3 py-1.5 text-sm font-semibold lg:hidden"
      >
        {open ? t("hideList") : t("showList")}
      </button>
      <div id={listId} className={`${open ? "flex" : "hidden"} min-h-0 flex-col gap-3 lg:flex`}>
        <h2 className="hidden text-sm font-semibold lg:block">{t("listLabel")}</h2>
        <Link
          href={chatPath()}
          className="self-start rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-white"
        >
          {t("new")}
        </Link>
        {conversations.length === 0 ? (
          <p className="text-sm text-ink-muted">{t("empty")}</p>
        ) : (
          <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto">
            {conversations.map((conversation) => (
              <ConversationItem
                key={conversation.id}
                conversation={conversation}
                current={conversation.id === currentId}
              />
            ))}
          </ul>
        )}
      </div>
    </nav>
  );
}

function ConversationItem({
  conversation,
  current,
}: {
  conversation: ConversationSummary;
  current: boolean;
}) {
  const t = useTranslations("chat");
  const router = useRouter();
  const inputId = useId();
  const [mode, setMode] = useState<"view" | "rename" | "confirm">("view");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const { id, title, surahName, span } = conversation;

  function rename(formData: FormData) {
    startTransition(async () => {
      const result = await renameChat(id, String(formData.get("title") ?? ""));
      setFailed(result.kind !== "done");
      if (result.kind === "done") {
        setMode("view");
        router.refresh();
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteChat(id);
      setFailed(result.kind !== "done");
      if (result.kind === "done") {
        if (current) {
          router.push(chatPath());
        }
        router.refresh();
      }
    });
  }

  return (
    <li
      className={`rounded-lg border p-2 text-sm ${current ? "border-brand bg-white" : "border-line"}`}
    >
      <Link
        href={chatPath(id)}
        aria-current={current ? "page" : undefined}
        className="block font-semibold break-words hover:text-brand"
      >
        {title}
      </Link>
      {span ? (
        <p className="text-xs text-ink-muted">
          {t("sectionLabel", { surah: surahName ?? "", range: spanLabel(span) })}
        </p>
      ) : null}
      {mode === "rename" ? (
        <form action={rename} className="mt-2">
          <label htmlFor={inputId} className="mb-1 block text-xs font-semibold">
            {t("renameLabel")}
          </label>
          <input
            id={inputId}
            name="title"
            required
            maxLength={TITLE_MAX}
            defaultValue={title}
            className="w-full rounded-md border border-line bg-white px-2 py-1 text-sm"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-md bg-brand px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
            >
              {t("save")}
            </button>
            <button
              type="button"
              onClick={() => setMode("view")}
              className="rounded-md border border-line px-2 py-1 text-xs"
            >
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : mode === "confirm" ? (
        <div role="group" aria-label={t("confirmDelete")} className="mt-2">
          <p className="text-xs">{t("confirmDelete")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className="rounded-md bg-red-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
            >
              {t("confirm")}
            </button>
            <button
              type="button"
              onClick={() => setMode("view")}
              className="rounded-md border border-line px-2 py-1 text-xs"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          <button
            type="button"
            onClick={() => setMode("rename")}
            aria-label={`${t("rename")}: ${title}`}
            className="text-brand underline underline-offset-2"
          >
            {t("rename")}
          </button>
          <button
            type="button"
            onClick={() => setMode("confirm")}
            aria-label={`${t("delete")}: ${title}`}
            className="text-brand underline underline-offset-2"
          >
            {t("delete")}
          </button>
        </div>
      )}
      {failed ? (
        <p role="alert" className="mt-1 text-xs text-ink-muted">
          {t("failed")}
        </p>
      ) : null}
    </li>
  );
}
