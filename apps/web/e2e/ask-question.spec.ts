import { expect, test, type Page } from "@playwright/test";
import en from "../messages/en.json";
import ko from "../messages/ko.json";
import { FIXTURE_PASSAGE_URL } from "./fixtures/content";
import {
  assertLocalTestServer,
  createTestUser,
  deleteTestUser,
  LOCAL_SUPABASE_SKIP_REASON,
  localSupabaseEnabled,
  questionReports,
  type TestUser,
} from "./local-supabase";

// The ask box on the surah page (ADR 0031, 0033), with Athars and OpenRouter replaced by
// e2e/mock-ai-server.mjs: its answers are placeholders that quote the fixture verse 1:1 (made-up
// letters) and cite the first and the last passage the model was given: on the fixture section of
// 1:1–2, a passage its approved explanation cites and one of a recorded search. The logged-in tests need the local
// Supabase with the fixture content (e2e/global-setup.ts), which also empties the question log.
// They share the site-wide limit on questions, so they run one at a time.
test.describe.configure({ mode: "serial" });

/** Logs in on the login page, which then opens `path`. */
async function openLoggedIn(page: Page, user: TestUser, path: string) {
  await page.goto(`/en/login?next=${encodeURIComponent(path)}`);
  await page.getByLabel(en.auth.email).fill(user.email);
  await page.getByLabel(en.auth.password).fill(user.password);
  await page.getByRole("main").getByRole("button", { name: en.auth.login }).click();
  await expect(page).toHaveURL(path, { timeout: 15_000 });
}

/** Asks in the right-hand panel and waits for the question's turn of the conversation. */
async function askInPanel(page: Page, question: string, messages = en) {
  const panel = page.getByRole("complementary");
  await panel.getByLabel(messages.qa.askLabel).fill(question);
  await panel.getByRole("button", { name: messages.qa.ask.submit, exact: true }).click();
  const answer = panel
    .getByRole("region", { name: messages.qa.ask.answerLabel })
    .filter({ has: page.getByText(question, { exact: true }) });
  await expect(answer).toBeVisible({ timeout: 20_000 });
  return answer;
}

test.describe("a logged-in reader", () => {
  // A new reader for each test, so one test's questions don't count toward the next one's limit.
  let user: TestUser;

  test.beforeAll(async () => {
    test.skip(!localSupabaseEnabled, LOCAL_SUPABASE_SKIP_REASON);
    await assertLocalTestServer(test.info().project.use.baseURL);
  });

  test.beforeEach(async () => {
    user = await createTestUser();
  });

  test.afterEach(async () => {
    if (localSupabaseEnabled && user) {
      await deleteTestUser(user);
    }
  });

  test("gets an answer with its Quran quote, source chips and credit", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const panel = page.getByRole("complementary");
    await expect(panel.getByText(en.qa.ask.about.replace("{range}", "1:1–2"))).toBeVisible();

    const answer = await askInPanel(page, "What do these verses say?");
    await expect(answer.getByText(en.qa.ask.generated)).toBeVisible();
    await expect(answer.getByText("[Placeholder answer]")).toBeVisible();
    // The quote is shown as the verse's own text, in Arabic.
    const quote = answer.locator('[lang="ar"]');
    await expect(quote).toHaveText("ابت ثجح");
    await expect(quote).toHaveAttribute("dir", "rtl");
    // A chip per cited passage: first one the section's approved explanation cites, shown as on
    // the surah page, then one from the search, opening the book on Shamela.
    const chips = answer.getByRole("link", { name: /^Source \d/ });
    await expect(chips).toHaveCount(2);
    await expect(chips.first()).toHaveAttribute("href", FIXTURE_PASSAGE_URL);
    await expect(chips.nth(1)).toHaveAttribute("href", /^https:\/\/shamela\.ws\/book\/\d+\/\d+$/);
    await expect(chips.nth(1)).toHaveAttribute("target", "_blank");

    await expect(panel.getByRole("link", { name: "Athars" })).toHaveAttribute(
      "href",
      "https://athars.ai",
    );
    await expect(panel.getByText("built by Ali")).toBeVisible();
    await expect(panel.getByText(en.qa.ask.privacy)).toBeVisible();
  });

  test("is told politely when the sources don't support an answer", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const declined = await askInPanel(page, "Please [decline] this one");
    await expect(declined.getByText(en.qa.ask.declined)).toBeVisible();
    await expect(declined.getByRole("link", { name: /^Source/ })).toHaveCount(0);

    // A quote that doesn't match the verse never reaches the reader.
    const mismatch = await askInPanel(page, "A quote that does not [mismatch] match");
    await expect(mismatch.getByText(en.qa.ask.declined)).toBeVisible();
    await expect(mismatch.locator('[lang="ar"]')).toHaveCount(0);
  });

  test("reports a problem with an answer, saved with that answer for the team", async ({
    page,
  }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const answer = await askInPanel(page, "What do these verses say?");
    await answer.getByRole("button", { name: en.qa.ask.report.button }).click();
    await expect(answer.getByText(en.qa.ask.report.who)).toBeVisible();
    await answer.getByLabel(en.qa.ask.report.label).fill("[Placeholder report]");
    await answer.getByRole("button", { name: en.qa.ask.report.submit }).click();
    await expect(answer.getByRole("status")).toHaveText(en.qa.ask.report.saved);
    expect(await questionReports(user)).toEqual(["[Placeholder report]"]);
  });

  // Verses with no explanation yet are answered from the search alone (ADR 0032).
  test("gets an answer about verses with no explanation yet", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/2");
    await page
      .getByRole("navigation", { name: en.surah.readingSections })
      .getByRole("link", { name: /^Page 4 · 2:3/ })
      .click();
    const panel = page.getByRole("complementary");
    await expect(panel.getByText(en.qa.unexplained)).toBeVisible();
    await expect(panel.getByText(en.qa.ask.about.replace("{range}", "2:3"))).toBeVisible();

    const answer = await askInPanel(page, "What do these verses say?");
    await expect(answer.getByText(en.qa.ask.youAsked.replace("{range}", "2:3"))).toBeVisible();
    await expect(answer.getByText(en.qa.ask.generated)).toBeVisible();
    await expect(answer.getByText("[Placeholder answer]")).toBeVisible();
    // No approved explanation, so both chips come from the search and open the book on Shamela.
    const chips = answer.getByRole("link", { name: /^Source \d/ });
    await expect(chips).toHaveCount(2);
    for (const chip of await chips.all()) {
      await expect(chip).toHaveAttribute("href", /^https:\/\/shamela\.ws\/book\/\d+\/\d+$/);
    }
  });

  test("is sent to log in when the session ended before reporting, and nothing is saved", async ({
    page,
  }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const answer = await askInPanel(page, "What do these verses say?");
    await answer.getByRole("button", { name: en.qa.ask.report.button }).click();
    await answer.getByLabel(en.qa.ask.report.label).fill("[Placeholder report]");
    await page.context().clearCookies();
    await answer.getByRole("button", { name: en.qa.ask.report.submit }).click();
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fsurah%2F1$/);
    expect(await questionReports(user)).toEqual([]);
  });

  test("is sent to log in when the session ended before asking", async ({ page }) => {
    await openLoggedIn(page, user, "/ko/surah/1");
    await page.context().clearCookies();
    const panel = page.getByRole("complementary");
    await panel.getByLabel(ko.qa.askLabel).fill("이 구절은 무엇을 말하나요?");
    await panel.getByRole("button", { name: ko.qa.ask.submit, exact: true }).click();
    await expect(page).toHaveURL(/\/ko\/login\?next=%2Fko%2Fsurah%2F1$/);
  });

  test("on a Korean page, asks in Korean and sees Korean messages", async ({ page }) => {
    await openLoggedIn(page, user, "/ko/surah/1");
    const panel = page.getByRole("complementary");
    await expect(panel.getByText(ko.qa.ask.privacy)).toBeVisible();
    const answer = await askInPanel(page, "이 구절은 무엇을 말하나요?", ko);
    await expect(answer.getByText(ko.qa.ask.generated)).toBeVisible();
    await expect(answer.getByRole("link", { name: /^출처 \d/ })).toHaveCount(2);
    await expect(answer.getByRole("button", { name: ko.qa.ask.report.button })).toBeVisible();
  });
});

test.describe("a reader who asks too often", () => {
  let user: TestUser;

  test.beforeAll(async () => {
    test.skip(!localSupabaseEnabled, LOCAL_SUPABASE_SKIP_REASON);
    await assertLocalTestServer(test.info().project.use.baseURL);
    user = await createTestUser({ testsLimits: true });
  });

  test.afterAll(async () => {
    if (localSupabaseEnabled && user) {
      await deleteTestUser(user);
    }
  });

  test("is asked to try again shortly after three questions in a minute", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    for (const n of [1, 2, 3]) {
      const answer = await askInPanel(page, `Question number ${n}?`);
      await expect(answer.getByText(en.qa.ask.generated)).toBeVisible();
    }
    // A limited question gets no turn: the reader is told to try again.
    const panel = page.getByRole("complementary");
    await panel.getByLabel(en.qa.askLabel).fill("Question number 4?");
    await panel.getByRole("button", { name: en.qa.ask.submit, exact: true }).click();
    await expect(panel.getByRole("alert")).toHaveText(en.qa.ask.limited, { timeout: 20_000 });
    await expect(panel.getByText("Question number 4?", { exact: true })).toHaveCount(0);
  });
});

test("a logged-out reader sees no ask box: the surah page asks them to log in", async ({
  page,
}) => {
  await page.goto("/en/surah/1");
  await expect(page).toHaveURL(/\/en\/login/);
  await expect(page.getByLabel(en.qa.askLabel)).toHaveCount(0);
});
