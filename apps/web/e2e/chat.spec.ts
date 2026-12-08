import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../messages/en.json";
import ko from "../messages/ko.json";
import {
  ageQuestionLog,
  assertLocalTestServer,
  createTestUser,
  deleteTestUser,
  LOCAL_SUPABASE_SKIP_REASON,
  localSupabaseEnabled,
  type TestUser,
} from "./local-supabase";

// One saved chat for readers' own questions (ADR 0033): the surah page's ask box and the Chat
// page, with Athars and OpenRouter replaced by e2e/mock-ai-server.mjs. Its placeholder answers
// say which verses they were given ("[verses: 1:1-2]") and how many earlier answers came with
// the question ("[history: 1]"); in Korean when the question is. The tests need the local Supabase
// with the fixture content (e2e/global-setup.ts). Each test has its own reader, and moves the
// question log out of the limits' windows first, so tests in parallel don't reach the site-wide
// limit.

const CONVERSATION_URL = /\/chat\/[0-9a-f-]{36}$/;

/** Logs in on the login page, which then opens `path`. */
async function openLoggedIn(page: Page, user: TestUser, path: string) {
  const locale = path.startsWith("/ko") ? "ko" : "en";
  const messages = locale === "ko" ? ko : en;
  await page.goto(`/${locale}/login?next=${encodeURIComponent(path)}`);
  await page.getByLabel(messages.auth.email).fill(user.email);
  await page.getByLabel(messages.auth.password).fill(user.password);
  await page.getByRole("main").getByRole("button", { name: messages.auth.login }).click();
  await expect(page).toHaveURL(path, { timeout: 15_000 });
}

/** Asks in `scope`'s box (labelled `label`) and waits for the question's turn to show. */
async function ask(scope: Locator, label: string, question: string, messages = en) {
  await scope.getByRole("textbox", { name: label, exact: true }).fill(question);
  await scope.getByRole("button", { name: messages.qa.ask.submit, exact: true }).click();
  const turn = turnOf(scope, question, messages);
  await expect(turn).toBeVisible({ timeout: 20_000 });
  return turn;
}

function turnOf(scope: Locator, question: string, messages = en) {
  return scope
    .getByRole("region", { name: messages.qa.ask.answerLabel })
    .filter({ has: scope.page().getByText(question, { exact: true }) });
}

const panelOf = (page: Page) => page.getByRole("complementary");
const sectionNav = (page: Page) => page.getByRole("navigation", { name: en.surah.readingSections });
const conversationList = (page: Page, messages = en) =>
  page.getByRole("navigation", { name: messages.chat.listLabel });

test.describe("a logged-in reader's conversations", () => {
  let user: TestUser;

  test.beforeAll(async () => {
    test.skip(!localSupabaseEnabled, LOCAL_SUPABASE_SKIP_REASON);
    await assertLocalTestServer(test.info().project.use.baseURL);
  });

  test.beforeEach(async () => {
    await ageQuestionLog();
    user = await createTestUser();
  });

  test.afterEach(async () => {
    if (localSupabaseEnabled && user) {
      await deleteTestUser(user);
    }
  });

  test("a Korean question on an English page gets a Korean answer", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const turn = await ask(panelOf(page), en.qa.askLabel, "이 구절은 무엇을 말하나요?");
    await expect(turn.locator('[lang="ko"]')).toContainText("[자리표시 답변]");
    // The buttons and labels stay in the page's language.
    await expect(turn.getByText(en.qa.ask.generated)).toBeVisible();
    await expect(turn.getByRole("button", { name: en.qa.ask.report.button })).toBeVisible();
  });

  test("a follow-up goes with the earlier turn, and the newest turn shows first", async ({
    page,
  }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const panel = panelOf(page);
    const first = await ask(panel, en.qa.askLabel, "What do these verses say?");
    await expect(first).toContainText("[history: 0]");
    const second = await ask(panel, en.qa.askLabel, "And what follows from that?");
    await expect(second).toContainText("[history: 1]");
    const turns = panel.getByRole("region", { name: en.qa.ask.answerLabel });
    await expect(turns).toHaveCount(2);
    await expect(turns.first()).toContainText("And what follows from that?");
  });

  test("an answer's link to another verse opens that verse", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const turn = await ask(panelOf(page), en.qa.askLabel, "Where else is this? [other-verse]");
    await turn.getByRole("link", { name: "2:3", exact: true }).click();
    await expect(page).toHaveURL(/\/en\/surah\/2#verse-2-3$/);
    await expect(page.locator("#verse-2-3")).toBeInViewport();
    await expect(sectionNav(page).getByRole("link", { name: /^Page 4 · 2:3/ })).toHaveAttribute(
      "aria-current",
      "location",
    );
  });

  test("a section conversation survives a section change and reopens in a new browser session", async ({
    page,
    browser,
  }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    const panel = panelOf(page);
    await ask(panel, en.qa.askLabel, "What do these verses say?");
    await sectionNav(page).getByRole("link", { name: /1:4–5/ }).click();
    await expect(panel.getByText(en.qa.readingNow.replace("{range}", "1:4–5"))).toBeVisible();
    await expect(turnOf(panel, "What do these verses say?")).toBeVisible();

    const later = await ask(panel, en.qa.askLabel, "And these two verses?");
    await expect(later.getByText(en.qa.ask.youAsked.replace("{range}", "1:4–5"))).toBeVisible();
    await expect(later).toContainText("[history: 1]");

    const other = await browser.newContext();
    try {
      const again = await other.newPage();
      await openLoggedIn(again, user, "/en/surah/1");
      const reopened = panelOf(again);
      await expect(turnOf(reopened, "What do these verses say?")).toBeVisible();
      await expect(turnOf(reopened, "And these two verses?")).toBeVisible();
    } finally {
      await other.close();
    }
  });

  test("continues a surah page conversation on the Chat page", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    await ask(panelOf(page), en.qa.askLabel, "What do these verses say?");
    await panelOf(page).getByRole("link", { name: en.qa.ask.continueInChat }).click();
    await expect(page).toHaveURL(CONVERSATION_URL);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("What do these verses say?");
    await expect(turnOf(main, "What do these verses say?")).toBeVisible();
    await expect(conversationList(page)).toContainText("[Fixture surah 1] 1:1–2");

    // Follow-ups here are still about the surah page's verses.
    const next = await ask(main, en.chat.askLabel, "Tell me more?");
    await expect(next).toContainText("[verses: 1:1-2]");
    await expect(next).toContainText("[history: 1]");
  });

  test("a general conversation on the Chat page is saved and reopened", async ({ page }) => {
    await openLoggedIn(page, user, "/en/chat");
    await expect(page.getByText(en.chat.empty)).toBeVisible();
    const main = page.getByRole("main");
    const turn = await ask(main, en.chat.askLabel, "What is patience in the Quran?");
    await expect(turn).toContainText("[verses: none");
    await expect(turn.getByText(en.qa.ask.youAskedGeneral)).toBeVisible();
    await expect(page).toHaveURL(CONVERSATION_URL);
    await expect(
      conversationList(page).getByRole("link", { name: "What is patience in the Quran?" }),
    ).toHaveAttribute("aria-current", "page");

    await page.reload();
    await expect(turnOf(page.getByRole("main"), "What is patience in the Quran?")).toBeVisible();

    await conversationList(page).getByRole("link", { name: en.chat.new }).click();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(
      en.chat.title,
    );
  });

  test("renames and deletes a conversation", async ({ page }) => {
    await openLoggedIn(page, user, "/en/chat");
    await ask(page.getByRole("main"), en.chat.askLabel, "What is mercy?");
    await expect(page).toHaveURL(CONVERSATION_URL);
    const list = conversationList(page);

    await list.getByRole("button", { name: `${en.chat.rename}: What is mercy?` }).click();
    await list.getByLabel(en.chat.renameLabel).fill("Mercy");
    await list.getByRole("button", { name: en.chat.save }).click();
    await expect(list.getByRole("link", { name: "Mercy", exact: true })).toBeVisible();
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("Mercy");

    await list.getByRole("button", { name: `${en.chat.delete}: Mercy` }).click();
    const confirm = list.getByRole("group", { name: en.chat.confirmDelete });
    await confirm.getByRole("button", { name: en.chat.confirm }).click();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await expect(page.getByText(en.chat.empty)).toBeVisible();
  });

  test("asks about a verse of another surah, named by number or found by the model", async ({
    page,
  }) => {
    await openLoggedIn(page, user, "/en/chat");
    const byNumber = await ask(page.getByRole("main"), en.chat.askLabel, "What does 2:3 say?");
    await expect(byNumber).toContainText("[verses: 2:3]");
    await expect(byNumber.getByText(en.qa.ask.youAsked.replace("{range}", "2:3"))).toBeVisible();

    await page.goto("/en/surah/1");
    const named = await ask(panelOf(page), en.qa.askLabel, "How does this compare? [named]");
    await expect(named).toContainText("[verses: 1:1-2, 2:3]");
  });

  test("the top bar links to the Chat page", async ({ page }) => {
    await openLoggedIn(page, user, "/en/surah/1");
    await page.getByRole("banner").getByRole("link", { name: en.header.chat }).click();
    await expect(page).toHaveURL(/\/en\/chat$/);
  });

  test("on the Korean Chat page, asks in Korean and sees Korean messages", async ({ page }) => {
    await openLoggedIn(page, user, "/ko/chat");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ko.chat.title);
    const turn = await ask(page.getByRole("main"), ko.chat.askLabel, "인내란 무엇인가요?", ko);
    await expect(turn.locator('[lang="ko"]')).toContainText("[자리표시 답변]");
    await expect(turn.getByText(ko.qa.ask.generated)).toBeVisible();
    await expect(
      conversationList(page, ko).getByRole("link", { name: "인내란 무엇인가요?" }),
    ).toBeVisible();
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test("the conversation shows under the section where the latest question was asked", async ({
      page,
    }) => {
      await openLoggedIn(page, user, "/en/surah/1");
      const later = page.getByRole("region", { name: "1:4–5" });
      await ask(later, en.qa.askLabel, "What about these verses?");
      await expect(
        page.getByRole("region", { name: "1:1–2" }).getByText("What about these verses?"),
      ).toHaveCount(0);
      await expect(later.getByRole("link", { name: en.qa.ask.continueInChat })).toBeVisible();
    });

    test("the Chat page keeps the list of conversations behind a button", async ({ page }) => {
      await openLoggedIn(page, user, "/en/chat");
      const list = conversationList(page);
      const toggle = list.getByRole("button", { name: en.chat.showList });
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(list.getByRole("link", { name: en.chat.new })).toBeHidden();
      await toggle.click();
      await expect(list.getByRole("link", { name: en.chat.new })).toBeVisible();
      await expect(list.getByText(en.chat.empty)).toBeVisible();
    });
  });
});

test.describe("a logged-out reader", () => {
  test("is sent to log in from the Chat page, in either language", async ({ page }) => {
    await page.goto("/en/chat");
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fchat$/);
    await page.goto("/ko/chat/0b9f4a52-3c1e-4d8f-9a7b-2e6c5d4f3a21");
    await expect(page).toHaveURL(
      /\/ko\/login\?next=%2Fko%2Fchat%2F0b9f4a52-3c1e-4d8f-9a7b-2e6c5d4f3a21$/,
    );
  });
});
