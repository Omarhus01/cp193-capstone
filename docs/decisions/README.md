# Architecture decision records

Each file records one decision: why it was needed, what was chosen, what else was considered, and what follows from it. Write one whenever a pull request makes a decision someone might later ask "why?" about (see the definition of done in [How I work](../../README.md#how-i-work)).

Records are not rewritten when a decision changes. Add a new record and set the old one's status to `Superseded by NNNN`. Small clarifications, such as a note that a constraint went away, can go under the old record's Consequences.

| #                                                  | Decision                                                            | Status   |
| -------------------------------------------------- | ------------------------------------------------------------------- | -------- |
| [0001](0001-nextjs-supabase-stack.md)              | Next.js and Supabase as the stack                                   | Accepted |
| [0002](0002-npm-workspaces-monorepo.md)            | One repository with npm workspaces                                  | Accepted |
| [0003](0003-next-intl-locale-routing.md)           | next-intl with `/en` and `/ko` routes, locale read from the route   | Accepted |
| [0004](0004-proxy-auth-with-cache-components.md)   | Session refresh in the proxy, session checks in pages, under Cache Components | Accepted |
| [0005](0005-translate-no.md)                       | Opt pages out of browser translation                                | Accepted |
| [0006](0006-local-logout.md)                       | Log out of the current browser only                                 | Accepted |
| [0007](0007-husky-pre-push-hook.md)                | Run the CI checks in a husky pre-push hook                          | Superseded: CI on GitHub runs these checks. |
| [0008](0008-terms-follow-the-arabic-word.md)       | Islamic terms follow the Arabic word (الله → Allah, never 하나님)   | Accepted |
| [0009](0009-layered-architecture.md)               | Layered architecture with a data layer and AI provider interfaces   | Accepted |
| [0010](0010-github-workflow.md)                    | Issue branches, pull requests with merge commits, protected `main`  | Accepted |
| [0011](0011-content-in-git-seeded-into-supabase.md) | Content as JSON in git, seeded into Supabase; review status in the files | Accepted |
| [0012](0012-explanations-attach-to-spans.md)       | Explanations attach to spans; Hafs numbering; pause marks aren't words | Accepted |
| [0013](0013-public-reading-structure-and-transliteration.md) | Reading structure is public; transliteration is reviewed per language | Accepted |
| [0014](0014-page-layout-preferences-and-caching.md) | Page layout slots, reading preferences in cookies, cached published content | Accepted |
| [0015](0015-explanation-items-and-verse-references.md) | Explanations are items with their own citations; related verses are references | Accepted |
| [0016](0016-tester-preview.md) | Tester preview: a service-role tester list, RLS policies, and an uncached draft path | Superseded by #35 |
| [0017](0017-vercel-hosting-and-release-order.md) | Hosting on Vercel; database first, then code | Accepted |
| [0018](0018-fixed-qa-as-stored-content.md) | Fixed Q&A is stored, reviewed content, not a mock AI answer | Accepted |
| [0019](0019-chat-as-the-home-page.md) | Chat as the home page in Sprint 2 | Superseded by 0033 |
| [0020](0020-stored-explanations-and-generated-chat-answers.md) | Explanations are stored and reviewed; chat answers are generated live with their sources | Accepted |
| [0021](0021-athars-search-and-shamela-links.md) | Athars as the search over tafsir books, with Shamela links built from its results | Accepted |
| [0022](0022-partial-surahs.md) | A surah can publish only some of its verses | Accepted |
| [0023](0023-modern-studies-as-a-source-type.md) | Modern studies as a kind of source | Accepted |
| [0024](0024-passage-finder-reads-the-athars-export.md) | A passage finder that reads the Athars export outside the repository | Accepted |
| [0025](0025-every-verse-shows-grouped-by-mushaf-page.md) | Every verse shows; verses without an explanation are grouped by mushaf page | Accepted |
| [0026](0026-surah-switcher-in-the-header.md) | Switching surah from the surah page header | Accepted |
| [0027](0027-seed-one-surah-per-request.md) | Seeding the content one surah per request | Accepted |
| [0028](0028-e2e-fixtures-seeded-once-per-run.md) | End-to-end fixtures seeded once per run | Accepted |
| [0029](0029-a-chosen-section-stays-current.md) | A chosen section stays current until the reader scrolls | Accepted |
| [0030](0030-ai-runs-inside-the-nextjs-app.md) | The question-answering code runs inside the Next.js app | Accepted |
| [0031](0031-how-typed-questions-are-answered-and-checked.md) | How readers' own questions are answered, checked, limited and logged | Accepted |
| [0032](0032-side-columns-fit-the-screen.md) | The side columns fit the screen, and every block can be asked about | Accepted |
| [0033](0033-one-chat-engine-two-targets-saved-per-reader.md) | One chat for readers' own questions: one engine, two places to ask, saved for each reader | Accepted |
| [0034](0034-recitation-from-everyayah.md) | Recitation streamed from EveryAyah: four murattal reciters, Husary by default | Accepted |

## Template

Copy this into `NNNN-short-name.md`, using the next free number.

```markdown
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD
- Issue: #N

## Context

What problem or constraint forced a decision.

## Decision

What we chose, stated plainly.

## Alternatives

What else we considered, and why we didn't choose it.

## Consequences

What follows, good and bad: what becomes easier, what becomes harder, what we now have to keep doing.
```
