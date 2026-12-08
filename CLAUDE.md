# CLAUDE.md

## Project

CP193 capstone (Minerva University): a Quran explanation platform for Korean-speaking learners who don't read Arabic. Each verse shows:

- the Arabic text
- a Korean explanation of its context (an explanation, not a literal translation)
- an English toggle
- the meaning of each word as it applies in that verse
- a link to the source of every explanation

Later sprints add:

- a Q&A panel backed by RAG over tafsir and hadith books, which cites its sources and declines when they don't support an answer; readers' own questions are one saved chat, asked from the surah page or the Chat page ([ADR 0033](docs/decisions/0033-one-chat-engine-two-targets-saved-per-reader.md))
- Duolingo-style exercises, chosen by a sign-up questionnaire
- daily and weekly reminders
- saved progress

The full proposal, with the market research, sprint plan, and user-testing plan, is in [`docs/proposal.pdf`](docs/proposal.pdf). Read it for product context before making product decisions.

## Content rules (non-negotiable)

- **Islamic terms follow the Arabic word** ([ADR 0008](docs/decisions/0008-terms-follow-the-arabic-word.md), proposal §2.1):
  - الله is a name: always "Allah" in English and 알라 in Korean, never "God" or 하나님.
  - إله means god or deity, so "god" is correct (لا إله إلا الله = "there is no god but Allah").
  - رب means Lord (وهو رب العرش العظيم = "He is the Lord of the Mighty Throne").
  - 하나님 is banned everywhere. It is the Christian term and changes the meaning of the verse.
  - Prophet is 예언자 in Korean, never 선지자 (the owner's decision).
  - The owner's Korean term decisions from the Translation Quality Log are in `docs/translation/korean-terms.json`, which every Korean answer's prompt carries. When the log gets a decision, the file gets its entry. Only the owner adds decisions.
  - The Korean terms for إله and رب come from the Islamic terms glossary once the owner's reviewers approve it (#8). Don't invent them.
  - `findBannedTerms` (`src/lib/services/terminology.ts`) flags 하나님, 선지자 and capitalized "God" used as a name. Lowercase "god" passes. A unit test runs it over the message files.
- **Never write Quran verses, translations, explanations, or word meanings.** The project owner provides and validates all religious content in `content/`. Don't generate placeholder verses, explanations or meanings either. The Quran text comes only from Tanzil, through `npm run content:import-tanzil`, and is never edited by hand.
- **Only published content reaches readers.** Explanations, word meanings, surah briefs and fixed questions go draft → en_approved → ko_drafted → ko_approved → published, one step at a time ([ADR 0011](docs/decisions/0011-content-in-git-seeded-into-supabase.md), `content/README.md`).

## Stack (fixed for all sprints)

- **Web:** Next.js 16 (App Router, TypeScript strict), Tailwind CSS 4, next-intl with locale routes `/en` and `/ko` (default `en`)
- **Backend:** Supabase for auth and Postgres, through `@supabase/ssr`. The schema lives in `supabase/migrations/`.
- **AI (sprint 2):** server-only code inside the Next.js app (`src/lib/ai/` calls Athars and OpenRouter; `src/lib/services/ask/` holds the checks, limits, cache, log and reports). Answers and translations come from Gemini 3.8 Flash at low reasoning effort ([model comparison](docs/evaluation/model-comparison.md)), with one deploy on Vercel ([ADR 0030](docs/decisions/0030-ai-runs-inside-the-nextjs-app.md)). No separate Python service.
- **Hosting:** Vercel (root directory `apps/web`, production from `main`, no previews). Setup and release order: [`docs/deploy.md`](docs/deploy.md), [ADR 0017](docs/decisions/0017-vercel-hosting-and-release-order.md)
- **Tests:** Vitest for unit tests, Playwright for end-to-end tests
- **CI:** GitHub Actions, a required check on `main`
- **Formatting:** Prettier

Ask before adding any dependency that isn't already in a package.json.

## Layout

```
apps/web/                 Next.js site (npm workspace)
  messages/{en,ko}.json   every UI string
  e2e/                    Playwright specs
  src/proxy.ts            Next 16 "proxy" (formerly middleware): locale routing, session refresh, protected-route redirect
  src/i18n/               next-intl routing, navigation, request config, locale helpers
  src/lib/services/       business logic: auth/ (paths, validation, accounts, requireUserId), surah, terminology,
                          qa (fixed questions per section), review (review steps and tracks), content/ (content file schema, loading, validation,
                          seed payload), reading/ (surah page view, reading preferences, recitation), passages/ (finds a verse's pages
                          in tafsir books; pure, the scripts read the files), ask/ (the one engine for a reader's own
                          question: answer language, verses a question names, checks, verse links, source chips,
                          limits, cache, log), chat/ (saved conversations around it: history, turns, saving),
                          quran/ (Tanzil verse counts)
  src/lib/data/           all database access: auth, session, content (cached, published only), health, question-log, conversations; the only
                          importers of lib/supabase
  src/lib/supabase/       server, proxy and public (cookie-less, for published content) client factories
  scripts/                content tooling run with tsx: import-tanzil, import-tanzil-metadata, write-content-schema,
                          seed-content, find-passages (test-export/ is a made-up export for its tests)
  src/lib/domain/         domain types shared by every layer
  src/lib/ai/             server-only: RetrievalProvider and the real pipeline (config reads the two API keys, Athars search,
                          OpenRouter chat, translation, prompt, answer parsing, Korean terms); fixtures/ holds recorded
                          responses
  src/architecture.test.ts  checks the ESLint layer rules
  src/app/[locale]/       pages: home, login, signup, surah/[n] and chat, chat/[id] (protected), auth, chat and report
                          server actions
  src/app/auth/confirm/   email confirmation route (outside the locale prefix)
  src/components/         layout/ (top bar, phone menu, footer, PageLayout with sidebar and aside slots),
                          surah/ (surah page: sections, word popover, toggles, recitation player, Q&A panel), chat/ (the conversation: provider,
                          ask box, turns, answer, Chat page list), auth/ (forms),
                          text/ArabicText
  e2e/fixtures/           content seeded by the surah page e2e tests (placeholder text only)
  e2e/mock-ai-server.mjs  stands in for Athars and OpenRouter in e2e runs (recorded responses, placeholder text)
content/                  Quran text (Tanzil), explanations, word meanings, fixed Q&A, sources as JSON; see content/README.md
supabase/migrations/      SQL migrations
docs/proposal.pdf         project proposal
docs/design/              approved page designs (surah page, desktop and phone)
docs/content-drafts/      the owner's content drafts under review (not loaded by the site)
docs/translation/         Translation Quality Log, and korean-terms.json: its Korean term decisions, which every
                          Korean answer's prompt carries (bundled when the site is built)
docs/evaluation/          the question set and the model comparison (npm run eval:compare-models)
docs/decisions/           architecture decision records (ADRs)
```

## Commands (from the repo root)

```bash
npm run dev            # dev server on :3000
npm run build
npm run format         # Prettier write; format:check in CI
npm run lint
npm run typecheck      # next typegen && tsc --noEmit
npm test               # Vitest
npm run test:e2e       # Playwright (builds and serves on :3100)
npx supabase db push   # apply migrations to the linked project
npm run content:seed   # load content/ into Supabase (needs SUPABASE_SERVICE_ROLE_KEY in the shell)
npm run content:seed -- 2 4  # load only surahs 2 and 4, plus sources and passages
npm run content:schema # rewrite content/schema/ after changing the Zod schemas
E2E_BASE_URL=https://<domain> npm run test:smoke   # read-only smoke run against a deployed site
npm run content:import-tanzil-metadata -- <quran-data.xml>  # rewrite content/quran-metadata.json
npm run content:find-passages -- <export folder> <surah:verse> [<quran-uthmani.xml>]  # copy the tafsir books' pages on a verse into <export folder>/found/ (never into the repo)
```

`.github/workflows/keep-alive.yml` reads one public row from Supabase once a day so the free project doesn't pause (`docs/deploy.md`, section 9).

`.github/workflows/ci.yml` runs format:check, lint, typecheck, test, and build (with placeholder Supabase values) on every push and PR. Its job, `Format, lint, typecheck, unit tests`, is a required check on `main`. The job keeps that name even though it also builds, because branch protection matches the name.

## Workflow

Details are in the README, under [How I work](README.md#how-i-work).

- Work starts from a GitHub issue on the board "CP193 Capstone" (Backlog → Ready → In progress → In review → Done), with milestones `Sprint 1` and `Sprint 2`.
- One branch per issue: `feat/<issue>-<short-name>`, `fix/…` or `chore/…`.
- Changes reach `main` only through a pull request that says `Closes #<issue>` and uses `.github/pull_request_template.md`. `main` is protected: a PR and a passing CI check are required, admins included.
- Merge with a merge commit (`gh pr merge --merge`), never squash or rebase, so each commit stays in the history. Commit messages follow the existing Conventional Commits style.
- **Write PRs, issue comments and commit messages for a reader who doesn't know the repo.**
  - Use plain words.
  - Never use a code or number on its own: an ADR number, an issue number, an abbreviation, or a status or file name (ADR 0017, #35, RLS, ko_approved).
  - Say what it means first, then add the link or code after it if useful. For example: "Release order: database first, then content, then merge (decision record: hosting on Vercel)."
  - `Closes #<issue>` stays, because GitHub needs it to close the issue, but the text around it says what the issue is.

## Definition of done

- Acceptance criteria met.
- Unit and e2e tests added and passing.
- en and ko strings both present.
- No Supabase calls outside `src/lib/data`.
- ADR written in `docs/decisions/` if a decision was made.
- PR merged, with a merge commit.
- Issue closed.

## Architecture

Each layer imports only from the layers below it ([ADR 0009](docs/decisions/0009-layered-architecture.md)):

```
app/ (routes, pages, server actions) → components/ → lib/services/ → lib/data/ → lib/supabase/ → Supabase
```

- **`lib/data`** holds all database access. It is the only code that imports `@/lib/supabase/*` or `@supabase/*`, and it returns plain results, not Supabase objects. `src/proxy.ts` is infrastructure and calls `lib/data/session` directly. The one exception outside `src` is `scripts/seed-content.mts`, which writes content with the service role key through the seed database functions, one surah per request ([ADR 0011](docs/decisions/0011-content-in-git-seeded-into-supabase.md), [ADR 0027](docs/decisions/0027-seed-one-surah-per-request.md)).
- **`lib/services`** holds the business logic. Pages and components use it and never import `lib/data` or `lib/ai`. Components may import server actions from `app/`.
- **`lib/ai`**: server-only code that talks to the AI providers (every file starts with `import "server-only"`; it imports only `lib/domain`). `RetrievalProvider` turns a reader's question into a draft answer in two steps: `read` (the English for the search, and the verses the question names), then `answer` (two Athars searches, the optimized one with the conversation's last turns as `chat_history`, and the model's answer from those passages, with the last turns as earlier messages; [ADR 0033](docs/decisions/0033-one-chat-engine-two-targets-saved-per-reader.md)). For a section, or a verse the question names, with a published explanation it also gets the explanation and the published passages it cites (read by `lib/services/ask/` through `getPassages`), which the answer may cite like the search's. It doesn't judge the draft: `lib/services/ask/` checks it (citations, Quran quotes against Tanzil, banned terms), applies the limits and cache, and logs the question ([ADR 0030](docs/decisions/0030-ai-runs-inside-the-nextjs-app.md), [ADR 0031](docs/decisions/0031-how-typed-questions-are-answered-and-checked.md)). Fixed questions are stored content, not AI answers (`lib/services/qa.ts`, [ADR 0018](docs/decisions/0018-fixed-qa-as-stored-content.md)).
- **`lib/domain`**: domain types live here, in one place, and every layer may import them. It imports no other layer.
- **Enforced:** `no-restricted-imports` blocks in `apps/web/eslint.config.mjs`, checked by `src/architecture.test.ts`. Use the `@/` alias for imports across layers.

## Conventions

- **Next.js 16 differs from older versions.** Read the bundled docs in `node_modules/next/dist/docs/` before writing Next code (see `apps/web/AGENTS.md`). Middleware is now `src/proxy.ts`.
- **Cache Components is on.** Anything that reads request data (cookies, session, `searchParams`, `useSearchParams`, `usePathname` on dynamic routes) must render inside `<Suspense>`, or the build fails.
- **No hardcoded UI text.** Add keys to both `messages/en.json` and `messages/ko.json`. A unit test checks that the two files have the same keys, and the next-intl types make an unknown key a type error.
- **The server locale comes from the route.** `src/i18n/request.ts` reads it with `next/root-params`, never from request headers. Don't add `setRequestLocale` (deprecated). Pass `{ locale }` explicitly to next-intl only outside Server Components.
- **Arabic always goes through `ArabicText`**, which sets `dir="rtl"`, `lang="ar"` and the Amiri font.
- **Use the navigation exports from `@/i18n/navigation`** (`Link`, `redirect`, `usePathname`, `useRouter`), not `next/link` or `next/navigation`. They keep the locale.
- **Auth:**
  - Server code checks the session with `getCurrentUserId()` (`@/lib/services/auth/accounts`) or `requireUserId()` (`@/lib/services/auth/require-user`), which use `getClaims()` and so verify the JWT.
  - Pages check the session themselves and don't rely on the proxy alone.
  - Redirect targets from user input go through `safeNextPath`.
- **Content:** explanations attach to spans, not verses, and verse numbering follows the Hafs mushaf as in Tanzil ([ADR 0012](docs/decisions/0012-explanations-attach-to-spans.md)). Public content is read with `createPublicClient()` and filtered on `status = 'published'` on top of RLS. The functions in `lib/data/content.ts` are cached with `"use cache"` and `cacheTag("content")` ([ADR 0014](docs/decisions/0014-page-layout-preferences-and-caching.md)). Explanation parts and the brief are lists of points, each with its own citations; related verses and elsewhere notes are verse references checked against `content/quran-metadata.json` ([ADR 0015](docs/decisions/0015-explanation-items-and-verse-references.md)). Content text renders through `RichText` (bold, italic, paragraphs; never HTML).
- **Tanzil credit:** every page that shows Quran text must credit the Tanzil Project with a link to tanzil.net. The global `SiteFooter` does this; don't remove it.
- **Layout:** pages with columns use `PageLayout` (`sidebar` and `aside` props). The right column shows on wide screens only, so a page puts its phone version inline. The side columns stick to the window, so each is capped at the window's height and scrolls on its own; the surah page's questions panel keeps the ask box at its top ([ADR 0032](docs/decisions/0032-side-columns-fit-the-screen.md)).
- **e2e with content:** the fixtures are seeded into a local Supabase once per run, before any page opens (`e2e/global-setup.ts`, `e2e/local-supabase.ts`, ADR 0028); tests that need content are skipped unless `E2E_LOCAL_SUPABASE=1` with a local URL. Never point them at the hosted project.
- **Database:** every table has row level security enabled. Quran text, source records and the reading structure are public to read. Explanations, word meanings, briefs, transliterations, fixed questions, their citations and the passages they cite are readable only when published. `profiles` lets a user read and update their own row. The five `*_review` tables and `question_log` (readers' own questions, for the Sprint 2 report) have no policies and no grants, so they deny everything to `anon` and `authenticated`; `question_log` is written only through `begin_question`, `finish_question` and `report_question` (a reader's note on their own answered question), which act on the caller's own rows. `conversations` and `messages` (readers' saved chats) let a reader see, add and delete only their own rows, and rename only their own conversations; messages are never edited, and both are deleted with the account. Content is written only by the seed functions (`seed_surah_text`, `seed_shared_content`, `seed_surah_content`, `seed_content_finish`), with the service role. Change the schema only through a new migration file. Never edit an applied migration. The database changes before the code (db push, seed, then merge), so a migration must keep working with the code already on `main`.
- **Secrets:** the deployed site holds the public values `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the optional `NEXT_PUBLIC_FEEDBACK_URL`, and two server-only keys, `ATHARS_SOURCES_API_KEY` and `OPENROUTER_API_KEY`. Only `src/lib/ai/config.ts` reads the keys; they never go into client code, logs, error messages or the repository (`src/deploy.test.ts`). The service role key is never read by app code (`src/deploy.test.ts`) and never goes to Vercel or GitHub. The keep-alive workflow uses only the `SUPABASE_URL` and `SUPABASE_ANON_KEY` repository secrets.
- **AI in tests:** no test calls Athars or OpenRouter. Unit tests inject `fetch` and answer from the recorded responses in `src/lib/ai/fixtures/` (book and answer text replaced with placeholders); every Quran quote in a test is built from the Tanzil text in `content/`. e2e runs point the AI code at `e2e/mock-ai-server.mjs` (`playwright.config.ts`); `src/lib/ai/config.ts` accepts an address override only on this machine.
- **Test data stays local:** helpers that write data (`e2e/local-supabase.ts`) refuse a non-local Supabase URL, and before signing up or logging in through the app they check the server's `/health` (`assertLocalTestServer`). Use them in any new script that writes test data; never sign up test accounts through a server you haven't checked.
- **Code style:** keep components small and clearly named. Other people read this code. Put pure logic in `src/lib/services/`, with a colocated `*.test.ts`.

## Safety rules

- Stay inside the approved plan. Anything outside it, ask first.
- Never use git worktrees, junctions or symlinks in this repo.
- Never run rm, git clean, git worktree remove, git reset --hard or any forced delete without asking me first.
- Commit on the branch after each finished step, so work is never only on disk.
- Known failing tests are listed in the Sprint 2 issues. Check there before investigating a failure on main.
