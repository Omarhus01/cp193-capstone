import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ConversationProvider } from "@/components/chat/ConversationProvider";
import { PageLayout } from "@/components/layout/PageLayout";
import { FeedbackButton } from "@/components/surah/FeedbackButton";
import { QaPanel } from "@/components/surah/QaPanel";
import { ReadingControls } from "@/components/surah/ReadingControls";
import { ReadingSectionCard } from "@/components/surah/ReadingSectionCard";
import { ReadingSectionNav } from "@/components/surah/ReadingSectionNav";
import { RecitationPlayer } from "@/components/surah/RecitationPlayer";
import { ReviewNote } from "@/components/surah/ReviewNote";
import { SurahHeader } from "@/components/surah/SurahHeader";
import { SurahPager } from "@/components/surah/SurahPager";
import { SurahReader } from "@/components/surah/SurahReader";
import type { Locale } from "@/i18n/locale";
import { blockSpan } from "@/lib/services/ask/span";
import { surahPagePath } from "@/lib/services/auth/paths";
import { requireUserId } from "@/lib/services/auth/require-user";
import { loadSectionConversation } from "@/lib/services/chat/conversation";
import { feedbackFormUrl } from "@/lib/services/feedback";
import { questionsForSection } from "@/lib/services/qa";
import { parsePreferences } from "@/lib/services/reading/preferences";
import { loadSurahPage } from "@/lib/services/reading/surah-page";
import { parseSurahNumber } from "@/lib/services/surah";
import { loadSurahLinks } from "@/lib/services/surah-list";
import { adjacentSurahs } from "@/lib/services/surah-search";

type SurahPageProps = PageProps<"/[locale]/surah/[n]">;

// A reader's own question (the ask box's server action) reads the question, searches the books and
// waits for the model, which can take 10–20 seconds (ADR 0030, 0033).
export const maxDuration = 60;

/** A surah's verses in reading sections, with their explanations. Logged-in users only. */
export default function SurahPage({ params }: SurahPageProps) {
  // The surah number, the session and the reader's preferences are only known at request time.
  return (
    <Suspense>
      <SurahContent params={params} />
    </Suspense>
  );
}

async function SurahContent({ params }: Pick<SurahPageProps, "params">) {
  const { locale: localeParam, n } = await params;
  const locale = localeParam as Locale;

  const surahNumber = parseSurahNumber(n);
  if (!surahNumber) {
    notFound();
  }
  await requireUserId(locale, `/${locale}/surah/${n}`);

  const [view, surahs, cookieStore, t, conversation] = await Promise.all([
    loadSurahPage(surahNumber),
    loadSurahLinks(locale),
    cookies(),
    getTranslations("surah"),
    // The reader's conversation from this surah's page reopens where they left it (ADR 0033).
    loadSectionConversation(surahNumber),
  ]);
  if (!view) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t("title", { number: surahNumber })}</h1>
        <p className="text-ink-muted">{t("unavailable")}</p>
      </section>
    );
  }

  const { sections } = view;
  const feedbackUrl = feedbackFormUrl();
  const neighbours = adjacentSurahs(surahs, surahNumber);
  return (
    <SurahReader
      locale={locale}
      initialPreferences={parsePreferences((name) => cookieStore.get(name)?.value)}
      firstSection={sections[0]?.position ?? 1}
    >
      <RecitationPlayer>
        <ConversationProvider
          initial={conversation}
          locale={locale}
          next={surahPagePath(locale, surahNumber)}
        >
          <ReviewNote />
          <PageLayout
            sidebar={
              <ReadingSectionNav
                sections={sections.map(
                  ({ position, kind, page, anchor, label, previewAr, published }) => ({
                    position,
                    kind,
                    page,
                    anchor,
                    label,
                    previewAr,
                    published,
                  }),
                )}
              />
            }
            aside={
              // Fits the window under the column's sticky top (top-6, and as much below), so the
              // panel scrolls inside it and the feedback button stays in view (ADR 0032).
              <div className="flex max-h-[calc(100dvh-3rem)] flex-col gap-4">
                <QaPanel
                  variant="panel"
                  sections={Object.fromEntries(
                    sections.map((s) => [
                      s.position,
                      {
                        label: s.label,
                        span: blockSpan(s.verses),
                        explained: Boolean(s.explanation),
                      },
                    ]),
                  )}
                  questions={view.questions}
                />
                <div className="shrink-0">
                  <FeedbackButton url={feedbackUrl} />
                </div>
              </div>
            }
          >
            <div className="flex flex-col gap-6">
              <SurahHeader
                surah={view.surah}
                shownVerseCount={view.shownVerseCount}
                brief={view.brief}
                locale={locale}
                surahs={surahs}
                neighbours={neighbours}
              />
              <ReadingControls hasWordMeanings={Object.keys(view.words).length > 0} />
              {sections.map((section) => (
                <ReadingSectionCard
                  key={section.position}
                  section={section}
                  questions={questionsForSection(view.questions, section.position)}
                  locale={locale}
                />
              ))}
              {/* A reader who has finished the surah can go on to the next one. */}
              <SurahPager
                previous={neighbours.previous}
                next={neighbours.next}
                label={t("pager.labelEnd")}
              />
              {/* On phones the right column is hidden, so the feedback form comes at the end. */}
              <div className="lg:hidden">
                <FeedbackButton url={feedbackUrl} />
              </div>
            </div>
          </PageLayout>
        </ConversationProvider>
      </RecitationPlayer>
    </SurahReader>
  );
}
