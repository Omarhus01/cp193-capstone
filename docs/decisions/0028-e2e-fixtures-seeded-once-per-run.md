# 0028. End-to-end fixtures seeded once per run

- Status: Accepted
- Date: 2026-12-07
- Issue: #77

## Context

The surah page's end-to-end tests run against a local Supabase with made-up fixture content (`e2e/fixtures/content.ts`). The spec seeded it in its own `beforeAll` and put `content/` back in its `afterAll`.

The site caches published content for a minute ([0014](0014-page-layout-preferences-and-caching.md)). Other spec files run in parallel and open the home page. So does the web server's readiness check, which loaded `/en`. Either could cache the real list of surahs before the fixtures were in. The tests for the home page's list and for moving between surahs then reloaded for up to two minutes until the list changed, with their time limit raised to 150 seconds. The test surahs' names also leaked into other specs at random, which made the language switch test fail now and then (#34).

Playwright starts the web server first, then runs the global setup, then the tests.

## Decision

- **Seed once, before any page is opened.** `e2e/global-setup.ts` seeds the fixtures when the run uses the local Supabase, and returns a teardown that puts `content/` back. It refuses a server whose Supabase isn't local, like the specs do.
- **The readiness check asks `/health`**, which reads no content, so nothing is cached before the fixtures are in.
- **Local database runs start their own server** (`reuseExistingServer` is off with `E2E_LOCAL_SUPABASE=1`), since a server already running may hold content it cached earlier.
- The specs open pages once: no reload loops, and the usual time limits.

## Alternatives

- **A route that clears the content cache**, called after seeding: it works with any server, but it puts test code in the site. Protected by a secret, it would need a secret on the deployed site, which holds only public values. Unprotected, anyone could empty the cache.
- **A shorter cache lifetime for test builds:** a setting that exists only for tests, and the tests would still wait for it.
- **Keep the reload loops:** correct, but every run waits, and a 150-second limit hides real failures.

## Consequences

- Every spec now sees the fixture content for the whole run, not the real content. Only the surah page spec reads content, and the other specs no longer depend on which spec ran first.
- A run against the local database always builds and starts its own server, which takes a minute longer than reusing one.
- A spec that needs other content than the fixtures would have to seed it itself and live with the cache, or the fixtures would grow.
