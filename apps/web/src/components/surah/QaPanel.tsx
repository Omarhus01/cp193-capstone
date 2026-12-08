"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type Ref } from "react";
import type { Locale } from "@/i18n/locale";
import type { Localized } from "@/lib/domain/content";
import {
  QUESTIONS_SHOWN,
  questionsForSection,
  shownQuestions,
  type QuestionsBySection,
  type QuestionView,
} from "@/lib/services/qa";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatNotes } from "@/components/chat/ChatNotes";
import { ConversationActions } from "@/components/chat/ConversationActions";
import { useConversation } from "@/components/chat/ConversationProvider";
import { ConversationProblem, ConversationTurns } from "@/components/chat/ConversationTurns";
import { LocalizedText } from "./LocalizedText";
import { SourceChips } from "./SourceLink";
import { useReader } from "./SurahReader";

/** What the panel needs to know about each block of the page. */
export type PanelSection = {
  label: string;
  /** The block's verses, "2:1-5", for questions the reader asks. */
  span: string;
  /** Whether the block has a published explanation. */
  explained: boolean;
};

type QaPanelProps =
  /** The right column on wide screens, following the block in view. */
  | { variant: "panel"; sections: Record<number, PanelSection>; questions: QuestionsBySection }
  /** Under a block, on phones. */
  | { variant: "inline"; span: string; explained: boolean; questions: QuestionView[] };

/**
 * Questions and answers: the reader's own questions about the block's verses first, in the page's
 * one saved conversation (ADR 0031, 0033), then the block's fixed questions (ADR 0018), each
 * opening its answer with the sources behind it.
 *
 * In the right column the panel fits the window (ADR 0032): the title and the ask form stay at its
 * top, and the conversation (newest turn first), the questions and the notes scroll below them.
 * Moving to another block keeps the conversation; a new question is about the block in view. A
 * block without a published explanation says so there, and the reader can still ask about its
 * verses. On phones the conversation shows under the block where the latest question was asked.
 */
export function QaPanel(props: QaPanelProps) {
  const t = useTranslations("qa");
  const { currentSection, locale } = useReader();
  const headingId = useId();
  const panel = props.variant === "panel";
  const section = panel ? props.sections[currentSection] : undefined;
  const span = panel ? (section?.span ?? "") : props.span;
  const explained = panel ? (section?.explained ?? false) : props.explained;
  const questions = panel ? questionsForSection(props.questions, currentSection) : props.questions;
  const { state, lastAsked } = useConversation();
  const showTurns = panel || state.latestSpan === span;
  const showProblem = panel || lastAsked === span;

  // A new block, or a new answer (shown first), starts at the top of the scrolling part.
  const scrolling = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrolling.current?.scrollTo({ top: 0 });
  }, [currentSection, state.turns.length]);

  return (
    <section
      aria-labelledby={headingId}
      className={
        panel
          ? "flex min-h-0 flex-col rounded-xl border border-line bg-white pt-5"
          : "border-t border-line pt-5"
      }
    >
      <div className={panel ? "px-5" : undefined}>
        <h2 id={headingId} className="font-semibold">
          {t("title")}
        </h2>
        {section ? (
          <p className="mt-0.5 text-xs text-ink-muted">
            {t("readingNow", { range: section.label })}
          </p>
        ) : null}
        <div className="mt-4">
          <ChatComposer
            target={{ kind: "section", span }}
            label={t("askLabel")}
            placeholder={t("askPlaceholder")}
          />
        </div>
      </div>
      <div ref={scrolling} className={panel ? "min-h-0 overflow-y-auto px-5 pb-5" : undefined}>
        <div aria-live="polite" className="mt-3 flex flex-col gap-3 empty:hidden">
          {showProblem ? <ConversationProblem /> : null}
          {showTurns ? <ConversationActions /> : null}
          {showTurns ? <ConversationTurns order="newest" /> : null}
        </div>
        {/* On phones the block's own "coming soon" line is just above, so it isn't repeated. */}
        {!explained && panel ? (
          <p className="mt-4 rounded-lg border border-dashed border-line bg-page p-3 text-sm text-ink-muted">
            {t("unexplained")}
          </p>
        ) : null}
        {explained || questions.length > 0 ? (
          // A new block starts with every answer closed and the list folded.
          <QuestionList
            key={panel ? currentSection : "inline"}
            questions={questions}
            locale={locale}
          />
        ) : null}
        <div className="mt-5">
          <ChatNotes />
        </div>
      </div>
    </section>
  );
}

/**
 * The block's questions. A long list shows its first few until the reader asks for all of them.
 * One answer is open at a time.
 */
function QuestionList({ questions, locale }: { questions: QuestionView[]; locale: Locale }) {
  const t = useTranslations("qa");
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  // The first question the list was hiding, which takes the focus from the button that showed it.
  const firstRevealed = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (showAll) {
      firstRevealed.current?.focus();
    }
  }, [showAll]);

  if (questions.length === 0) {
    return <p className="mt-4 text-sm text-ink-muted">{t("noQuestions")}</p>;
  }
  return (
    <>
      <ul aria-label={t("questionsLabel")} className="mt-4 flex flex-col gap-2">
        {shownQuestions(questions, showAll).map((question, i) => (
          <Question
            key={question.id}
            question={question}
            locale={locale}
            open={openId === question.id}
            onToggle={() => setOpenId(openId === question.id ? null : question.id)}
            buttonRef={i === QUESTIONS_SHOWN ? firstRevealed : undefined}
          />
        ))}
      </ul>
      {!showAll && questions.length > QUESTIONS_SHOWN ? (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-2 rounded-md px-1 text-sm font-semibold text-brand underline underline-offset-2"
        >
          {t("showAll", { count: questions.length })}
        </button>
      ) : null}
    </>
  );
}

type QuestionProps = {
  question: QuestionView;
  locale: Locale;
  open: boolean;
  onToggle: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
};

/** A question that opens its answer, which ends with its source chips. */
function Question({ question, locale, open, onToggle, buttonRef }: QuestionProps) {
  const answerId = useId();
  return (
    <li className="rounded-lg border border-line">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={answerId}
        onClick={onToggle}
        className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-page"
      >
        <QuestionText text={question.question} locale={locale} />
      </button>
      <div id={answerId} hidden={!open} className="border-t border-line px-3 py-2 text-sm">
        <LocalizedText
          text={question.answer}
          locale={locale}
          trailing={<SourceChips sources={question.sources} />}
        />
      </div>
    </li>
  );
}

/**
 * The question in the page's language. On Korean pages the English follows when the reader shows
 * English. Plain text, since it sits inside a button.
 */
function QuestionText({ text, locale }: { text: Localized; locale: Locale }) {
  const english = locale === "ko" ? text.en : null;
  return (
    <>
      <span>{text[locale] ?? text.en}</span>
      {english && text.ko ? (
        <span
          lang="en"
          className="font-normal text-ink-muted group-data-[show-english=false]/reader:hidden"
        >
          {english}
        </span>
      ) : null}
    </>
  );
}
