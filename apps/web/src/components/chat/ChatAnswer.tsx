import { useTranslations } from "next-intl";
import { SourceChips } from "@/components/surah/SourceLink";
import { ArabicText } from "@/components/text/ArabicText";
import { Link } from "@/i18n/navigation";
import type { AnswerLanguage } from "@/lib/domain/qa";
import type { AnswerParagraphView, AnswerSegment } from "@/lib/services/ask/types";

/**
 * A generated answer (ADR 0031, 0033): its label, then each paragraph with its Quran quotes, the
 * other verses it names (linked to their place on the site when the site has them), and its
 * source chips. The answer is in the question's language, which may differ from the page's.
 */
export function ChatAnswer({
  paragraphs,
  language,
}: {
  paragraphs: AnswerParagraphView[];
  language: AnswerLanguage;
}) {
  const t = useTranslations("qa.ask");
  return (
    <div className="mt-2">
      <p className="rounded bg-white px-2 py-1 text-xs text-ink-muted">{t("generated")}</p>
      <div lang={language}>
        {paragraphs.map((paragraph, i) => (
          <p key={i} className="mt-2 text-sm leading-relaxed">
            {paragraph.segments.map((segment, j) => (
              <Segment key={j} segment={segment} />
            ))}{" "}
            <SourceChips sources={paragraph.sources} />
          </p>
        ))}
      </div>
    </div>
  );
}

function Segment({ segment }: { segment: AnswerSegment }) {
  if (segment.kind === "text") {
    return <span>{segment.text}</span>;
  }
  const ref = segment.href ? (
    <Link href={segment.href} className="text-brand underline underline-offset-2">
      {segment.ref}
    </Link>
  ) : (
    segment.ref
  );
  if (segment.kind === "verse") {
    return <span className="whitespace-nowrap">({ref})</span>;
  }
  return (
    <span>
      <ArabicText as="span" size="sm">
        {segment.textAr}
      </ArabicText>{" "}
      <span className="text-xs text-ink-muted">({ref})</span>
    </span>
  );
}
