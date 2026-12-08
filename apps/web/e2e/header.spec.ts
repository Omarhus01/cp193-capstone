import { expect, test, type Locator, type Page } from "@playwright/test";
import en from "../messages/en.json";
import ko from "../messages/ko.json";

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the top bar collapses into a menu button", async ({ page }) => {
    await page.goto("/en");
    const banner = page.getByRole("banner");
    const menuButton = banner.getByRole("button", { name: en.header.menu });

    await expect(banner.getByRole("searchbox")).toBeHidden();
    await expect(banner.getByRole("button", { name: en.header.searchComingSoon })).toBeDisabled();
    await expect(banner.getByRole("link", { name: en.header.surah })).toBeHidden();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await menuButton.click();
    const closeButton = banner.getByRole("button", { name: en.header.closeMenu });
    await expect(closeButton).toHaveAttribute("aria-expanded", "true");
    await expect(banner.getByRole("link", { name: en.header.surah })).toBeVisible();
    await expect(banner.getByRole("link", { name: en.header.languages.ko })).toBeVisible();
    await expect(banner.getByRole("link", { name: en.auth.login })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(banner.getByRole("link", { name: en.header.surah })).toBeHidden();
    await expect(menuButton).toBeFocused();
  });

  test("following a link in the menu closes it", async ({ page }) => {
    await page.goto("/en");
    const banner = page.getByRole("banner");

    await banner.getByRole("button", { name: en.header.menu }).click();
    await banner.getByRole("link", { name: en.header.languages.ko }).click();

    await expect(page).toHaveURL(/\/ko$/);
    await expect(banner.getByRole("button", { name: ko.header.menu })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});

// Testers saw the top bar run past a phone's edge with the text size turned up (issue 68). The
// page's text is enlarged here as in the surah page's phone checks; widths go from the smallest
// phone to a laptop.
test.describe("with large text", () => {
  /** Fails if anything sticks out past the window's sides, so the page would scroll sideways. */
  async function expectInsideWindow(page: Page, element: Locator) {
    const box = (await element.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(box.x, await element.evaluate((e) => e.outerHTML.slice(0, 80))).toBeGreaterThanOrEqual(
      0,
    );
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }

  async function expectVisibleInsideWindow(page: Page, scope: Locator) {
    for (const control of await scope.locator("a, button, input").all()) {
      if (await control.isVisible()) {
        await expectInsideWindow(page, control);
      }
    }
  }

  for (const [locale, messages] of [
    ["en", en],
    ["ko", ko],
  ] as const) {
    test(`the top bar fits the screen in ${locale}`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const banner = page.getByRole("banner");
      // The log-in links stream in after the page's shell.
      await expect(
        banner.getByRole("link", { name: messages.auth.login, exact: true }).first(),
      ).toBeAttached();

      for (const textSize of ["150%", "200%"]) {
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size;
        }, textSize);
        for (const width of [320, 360, 390, 768, 1024, 1280]) {
          await test.step(`${width} pixels wide, text at ${textSize}`, async () => {
            await page.setViewportSize({ width, height: 800 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
            await expectInsideWindow(
              page,
              banner.getByRole("link", { name: messages.header.logo }),
            );
            await expectVisibleInsideWindow(page, banner);

            // Where the controls are folded into the menu, the menu opens inside the screen too.
            const menuButton = banner.getByRole("button", { name: messages.header.menu });
            if (await menuButton.isVisible()) {
              await menuButton.click();
              const login = banner.getByRole("link", { name: messages.auth.login, exact: true });
              await expect(login).toBeVisible();
              await expectVisibleInsideWindow(page, banner);
              await page.keyboard.press("Escape");
              await expect(login).toBeHidden();
            }
          });
        }
      }
    });
  }
});

test("every page credits Tanzil for the Quran text", async ({ page }) => {
  for (const [path, messages] of [
    ["/en", en],
    ["/ko/login", ko],
  ] as const) {
    await page.goto(path);
    const credit = page.getByRole("contentinfo").getByRole("link", {
      name: "Tanzil Project (tanzil.net)",
    });
    await expect(credit).toHaveAttribute("href", "https://tanzil.net");
    await expect(page.getByRole("contentinfo")).toContainText(
      messages.footer.quranText.split("<link>")[0],
    );
  }
});
