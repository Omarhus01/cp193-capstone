import { expect, test, type Page } from "@playwright/test";
import en from "../messages/en.json";
import ko from "../messages/ko.json";
import {
  assertLocalTestServer,
  createTestUser,
  deleteTestUser,
  LOCAL_SUPABASE_SKIP_REASON,
  localSupabaseEnabled,
  type TestUser,
} from "./local-supabase";

// The Listen buttons on the surah page (ADR 0034), on the fixture Al-Fatiha in the local Supabase
// (e2e/global-setup.ts). Every request to EveryAyah is answered here with silence made in the test,
// so the run never reaches the network and no audio file is kept in the repository.

let user: TestUser;

test.beforeAll(async () => {
  test.skip(!localSupabaseEnabled, LOCAL_SUPABASE_SKIP_REASON);
  // The test logs in through the app: its server must use the same local Supabase.
  await assertLocalTestServer(test.info().project.use.baseURL);
  user = await createTestUser();
});

test.afterAll(async () => {
  if (localSupabaseEnabled && user) {
    await deleteTestUser(user);
  }
});

/** Logs in on the login page, which then opens `path`. */
async function openLoggedIn(page: Page, path: string) {
  await page.goto(`/en/login?next=${encodeURIComponent(path)}`);
  await page.getByLabel(en.auth.email).fill(user.email);
  await page.getByLabel(en.auth.password).fill(user.password);
  await page.getByRole("main").getByRole("button", { name: en.auth.login }).click();
  await expect(page).toHaveURL(path, { timeout: 15_000 });
}

/** A silent mono WAV file of the given length (8 kHz, 8-bit). */
function silence(seconds: number): Buffer {
  const rate = 8000;
  const samples = Math.round(rate * seconds);
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); // format chunk size
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // one channel
  wav.writeUInt32LE(rate, 24); // samples per second
  wav.writeUInt32LE(rate, 28); // bytes per second
  wav.writeUInt16LE(1, 32); // bytes per sample
  wav.writeUInt16LE(8, 34); // bits per sample
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

const EVERYAYAH = "https://everyayah.com/data";
const HUSARY = `${EVERYAYAH}/Husary_128kbps`;
const ALAFASY = `${EVERYAYAH}/Alafasy_128kbps`;

/**
 * Answers every EveryAyah request and records its address. Verse 1:1 is short, so it ends by
 * itself; the others are long enough to press Pause while they play.
 */
async function fakeEveryAyah(page: Page) {
  const requested: string[] = [];
  const short = silence(0.3);
  const long = silence(20);
  await page.route(`${EVERYAYAH}/**`, (route) => {
    const url = route.request().url();
    requested.push(url);
    return route.fulfill({
      status: 200,
      contentType: "audio/wav",
      body: url.endsWith("/001001.mp3") ? short : long,
    });
  });
  return requested;
}

const withLabel = (message: string) => message.replace("{label}", "1:1–2");

test("Listen recites a section verse by verse, pauses, and uses the chosen reciter", async ({
  page,
}) => {
  const requested = await fakeEveryAyah(page);
  await openLoggedIn(page, "/en/surah/1");
  const section = page.getByRole("region", { name: "1:1–2" });
  const listen = section.getByRole("button", { name: withLabel(en.surah.listenTo) });
  const pause = section.getByRole("button", { name: withLabel(en.surah.pauseSection) });
  const audio = page.locator("audio");
  const credit = (name: string) =>
    en.surah.recitationCredit.replace("{name}", name).replace(/<\/?source>/g, "");

  await expect(page.getByLabel(en.surah.reciter)).toHaveValue("husary");
  await expect(page.getByText(credit(en.surah.reciters.husary))).toBeVisible();

  // Listen plays the section's first verse, then the next one when it ends.
  await listen.click();
  await expect.poll(() => requested).toContain(`${HUSARY}/001001.mp3`);
  await expect.poll(() => requested).toContain(`${HUSARY}/001002.mp3`);
  await expect(pause).toHaveText(en.surah.pause);
  await expect(section.locator("[data-reciting]")).toHaveAttribute("id", "verse-1-2");

  // Pause pauses; Listen resumes the same verse, without starting another file.
  await pause.click();
  await expect(listen).toHaveText(en.surah.listen);
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await expect(section.locator("[data-reciting]")).toHaveAttribute("id", "verse-1-2");
  const before = requested.length;
  await listen.click();
  await expect(pause).toBeVisible();
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  expect(requested.slice(before).every((url) => url === `${HUSARY}/001002.mp3`)).toBe(true);

  // Picking another reciter stops the recitation.
  await page.getByLabel(en.surah.reciter).selectOption("alafasy");
  await expect(listen).toBeVisible();
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await expect(section.locator("[data-reciting]")).toHaveCount(0);
  await expect(page.getByText(credit(en.surah.reciters.alafasy))).toBeVisible();

  // The choice survives a reload, and Listen then plays that reciter's file.
  await page.reload();
  await expect(page.getByLabel(en.surah.reciter)).toHaveValue("alafasy");
  requested.length = 0;
  await listen.click();
  await expect.poll(() => requested).toContain(`${ALAFASY}/001001.mp3`);
  expect(requested.some((url) => url.startsWith(HUSARY))).toBe(false);

  // It survives the language switch too, with the Korean names.
  await page.goto("/ko/surah/1");
  const picker = page.getByLabel(ko.surah.reciter);
  await expect(picker).toHaveValue("alafasy");
  await expect(picker.locator("option:checked")).toHaveText(ko.surah.reciters.alafasy);
  await expect(
    page.getByRole("button", { name: ko.surah.listenTo.replace("{label}", "1:1–2") }),
  ).toHaveText(ko.surah.listen);
});

test("a file that can't load shows a message and resets the button", async ({ page }) => {
  await page.route(`${EVERYAYAH}/**`, (route) => route.fulfill({ status: 404, body: "" }));
  await openLoggedIn(page, "/en/surah/1");
  const section = page.getByRole("region", { name: "1:1–2" });
  const listen = section.getByRole("button", { name: withLabel(en.surah.listenTo) });

  await listen.click();
  await expect(section.getByRole("alert")).toHaveText(en.surah.audioError);
  await expect(listen).toHaveText(en.surah.listen);
});
