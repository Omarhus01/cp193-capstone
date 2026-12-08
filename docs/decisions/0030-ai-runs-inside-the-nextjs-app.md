# 0030. The question-answering code runs inside the Next.js app

- Status: Accepted
- Date: 2026-12-07
- Issue: #81

## Context

Readers' own questions are answered from tafsir, hadith and dictionary passages found by the Athars search, with the answer written by a model ([decision record: stored explanations, generated chat answers](0020-stored-explanations-and-generated-chat-answers.md), [decision record: Athars search and Shamela links](0021-athars-search-and-shamela-links.md)). The stack planned this as a separate Python service (FastAPI, in `services/ai/`), called by the site.

The work it does is small: two search requests, one or two model requests, and checks on the answer. Athars and OpenRouter do the heavy parts. A second service would need its own host, its own deploy, its own secrets and its own health checks, and the site would need a way to call it securely. Sprint 2 has little time left.

## Decision

- **The question-answering code runs inside the Next.js app**, as server-only code in `apps/web/src/lib/ai/` (the calls to Athars and OpenRouter) and `apps/web/src/lib/services/ask/` (the rules: checks, limits, cache, log). A server action on the surah page calls it.
- **One deploy on Vercel**, as today ([decision record: Vercel hosting and release order](0017-vercel-hosting-and-release-order.md)). There is no second host and no `services/ai/` folder.
- **The two API keys stay on the server.** `ATHARS_SOURCES_API_KEY` and `OPENROUTER_API_KEY` are set in Vercel and in `apps/web/.env.local`, never with the `NEXT_PUBLIC_` prefix. Only `src/lib/ai/config.ts` reads them, and every file in `src/lib/ai/` starts with `import "server-only"`, so the build fails if one is ever imported into browser code. A unit test (`src/deploy.test.ts`) checks both. The keys never appear in logs, error messages or the repository.

## Alternatives

- **A Python FastAPI service, as first planned.** Python has more AI libraries, but this pipeline uses none of them: it is HTTP calls and text checks. It would mean a second host (with its own free-tier limits and cold starts), a second deploy to keep in step with the site, and a shared secret between the two.
- **A Vercel serverless function in Python next to the site.** One deploy, but two languages in one app, and the checks would not be able to reuse the site's TypeScript code (the banned-terms check, the source chips).

## Consequences

- One deploy, one set of tests and one CI job cover the whole feature.
- The checks reuse the site's own code: `findBannedTerms` and the source chips the surah page already uses.
- A question has to finish within the server action's time limit on Vercel. The surah page raises it to 60 seconds (`maxDuration`).
- If the project later needs heavy Python tools (its own search index, for example), that part can move to a separate service behind the same `RetrievalProvider` interface, without page changes.
