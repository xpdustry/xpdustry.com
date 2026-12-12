import { holdTheClock } from "#tests/support/clock.ts";
import { respondWithPlayers } from "#tests/support/playPill.ts";
import { expect, test, type Page } from "#tests/support/test.ts";

const offsets = (page: Page) =>
  page.locator('[data-texture="backdrop"]').evaluate((backdrop) =>
    ["::before", "::after"].map((layer) => {
      const { transform } = getComputedStyle(backdrop, layer);
      return transform === "none" ? 0 : new DOMMatrix(transform).m42;
    })
  );

for (const width of [1440, 390]) {
  test.describe(`at ${width}px with motion`, () => {
    test.use({
      viewport: { width, height: 844 },
      hasTouch: width === 390,
      reducedMotion: "no-preference",
      paintsTextures: true
    });

    test("the page rests after the entrance, closing a menu and scrolling", async ({ page }) => {
      await page.goto("/blog");
      const banner = page.getByRole("banner");
      const language = banner.getByRole("button", { name: /^Language/ });
      await language.click();
      await expect(banner.getByRole("list", { name: "Language" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(":popover-open")).toHaveCount(0);

      // Firefox can repeatedly lay out hidden anchored panels with alternate positions.
      const fallbacks = await banner
        .locator("[popover]")
        .evaluateAll((panels) =>
          panels
            .map((panel) => getComputedStyle(panel).getPropertyValue("position-try-fallbacks"))
            .filter((value) => value && value !== "none")
        );
      expect(fallbacks).toEqual([]);

      await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
      await expect.poll(() => offsets(page)).toEqual([-50, -100]);
      await expect
        .poll(() => page.evaluate(() => document.getAnimations().length), {
          timeout: 15_000
        })
        .toBe(0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(() => offsets(page)).toEqual([0, 0]);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect.poll(() => offsets(page)).toEqual([-50, -100]);
    });
  });
}

test("a hidden homepage waits, then refreshes changed counts in one request", async ({ page }) => {
  await holdTheClock(page);
  await page.goto("/");
  await page.waitForFunction(() => "hydrated" in document.documentElement.dataset);
  await respondWithPlayers(page, 123);
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/_serverFn/")) calls.push(request.url());
  });
  const hide = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  await page.clock.fastForward(60_000);
  expect(calls).toHaveLength(0);
  await hide(false);
  await page.clock.runFor(10);
  await expect(page.locator("#servers")).toContainText("123 online");
  expect(calls).toHaveLength(1);
});
