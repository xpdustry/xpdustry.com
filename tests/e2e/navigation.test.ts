import { expect, test, type Page } from "#tests/support/test.ts";

declare global {
  interface Window {
    fades: number;
    captures: number;
    arrival?: { inATransition: boolean; stillMoving: number };
  }
}

function recordNavigation() {
  window.fades = 0;
  window.captures = 0;
  document.addEventListener("transitionrun", (event) => {
    if (
      !(event.target instanceof HTMLElement) ||
      event.target.id !== "main" ||
      event.propertyName !== "opacity"
    )
      return;
    window.fades++;
  });
  const start = Object.getOwnPropertyDescriptor(Document.prototype, "startViewTransition");
  if (start) {
    document.startViewTransition = new Proxy(start.value as Document["startViewTransition"], {
      apply(start, target, args) {
        window.captures++;
        return Reflect.apply(start, target, args);
      }
    });
  }
}

function recordArrival() {
  const started: Animation[] = [];
  const animate = Object.getOwnPropertyDescriptor(Element.prototype, "animate")!;
  Element.prototype.animate = new Proxy(animate.value as Element["animate"], {
    apply(original, element: Element, args: Parameters<Element["animate"]>) {
      const animation = Reflect.apply(original, element, args) as Animation;
      started.push(animation);
      return animation;
    }
  });
  const revealed = new Promise<boolean>((done) =>
    addEventListener("pagereveal", (event) => done(Boolean(event.viewTransition)))
  );
  const parsed = new Promise((done) => addEventListener("DOMContentLoaded", done));
  void Promise.all([revealed, parsed]).then(([inATransition]) =>
    requestAnimationFrame(() => {
      window.arrival = {
        inATransition,
        stillMoving: started.filter(({ playState }) => playState === "running").length
      };
    })
  );
}

const visit = async (page: Page, path: string) => {
  await page.addInitScript(recordNavigation);
  await page.goto(path);
  await page.waitForFunction(() => "hydrated" in document.documentElement.dataset);
};

const fades = (page: Page) => page.evaluate(() => window.fades);
const captures = (page: Page) => page.evaluate(() => window.captures);

// A busy frame can outlast the fade. Pause it when the new main mounts, before transitionrun.
const holdNextFade = (page: Page) =>
  page.locator("main").evaluate((previous) => {
    const observer = new MutationObserver(() => {
      const main = document.querySelector("main");
      if (!main || main === previous) return;
      observer.disconnect();
      for (const animation of main.getAnimations()) {
        if (animation instanceof CSSTransition && animation.transitionProperty === "opacity") {
          animation.pause();
        }
      }
    });
    observer.observe(previous.parentElement!, { childList: true });
  });

const mainAnimations = (page: Page) =>
  page
    .locator("main")
    .evaluate((main) => main.getAnimations().map((animation) => animation.playState));

test.describe("for a visitor who allows motion", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const { list, tiles } of [
    { list: "/", tiles: "#news" },
    { list: "/blog", tiles: "main" }
  ]) {
    test(`opening a post from ${list} fades in the new content and Back restores the list position`, async ({
      page
    }) => {
      await visit(page, list);
      const tile = page.locator(tiles).getByRole("link", { name: /Beta 7/ });
      await tile.scrollIntoViewIfNeeded();
      const listScroll = await page.evaluate(() => scrollY);
      expect(await fades(page)).toBe(0);
      await tile.click();
      await expect(page).toHaveURL(/\/blog\/nohorny-4-beta-7$/);
      await expect.poll(() => fades(page)).toBe(1);
      // This article’s heading uses display: contents, so main receives focus.
      await expect(page.getByRole("main")).toBeFocused();
      await page
        .getByRole("main")
        .getByRole("button", { name: /open profile$/ })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();

      await page.goBack();
      await expect.poll(() => fades(page)).toBe(2);
      await expect(page.locator(":popover-open")).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(listScroll);
      expect(await captures(page)).toBe(0);
    });
  }

  test("Back between articles restores the reading position and closes the profile", async ({
    page
  }) => {
    await visit(page, "/blog/nohorny-4-beta-7");
    const another = page.locator("#more").getByRole("link", { name: /Beta 8/ });
    await another.scrollIntoViewIfNeeded();
    const position = await page.evaluate(() => scrollY);
    expect(position).toBeGreaterThan(0);
    await another.click();
    await expect.poll(() => fades(page)).toBe(1);
    await expect(page).toHaveURL(/\/blog\/nohorny-4-beta-8$/);
    await page
      .getByRole("main")
      .getByRole("button", { name: /open profile$/ })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/blog\/nohorny-4-beta-7$/);
    await expect.poll(() => fades(page)).toBe(2);
    await expect(page.locator(":popover-open")).toHaveCount(0);
    await expect(page.getByRole("main")).toBeFocused();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(position);
    expect(await captures(page)).toBe(0);
  });

  test("the header stays usable while the new content fades in", async ({ page }) => {
    await visit(page, "/");
    await holdNextFade(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Blog" }).click();
    await expect.poll(() => mainAnimations(page)).toEqual(["paused"]);
    await expect(page.getByRole("banner").getByRole("button", { name: /Copy IP/ })).toBeVisible();
    await nav.getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#servers")).toBeVisible();
    expect(await captures(page)).toBe(0);
  });

  test("asking for less motion mid-fade stops it at once", async ({ page }) => {
    await visit(page, "/blog");
    await holdNextFade(page);
    await page
      .getByRole("main")
      .getByRole("link", { name: /Beta 7/ })
      .click();
    await expect.poll(() => mainAnimations(page)).toEqual(["paused"]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => mainAnimations(page)).toEqual([]);
    await expect(page.locator("main")).toHaveCSS("opacity", "1");
  });

  test("switching language crossfades into a page that arrives at rest", async ({
    page,
    browserName
  }) => {
    test.skip(browserName !== "chromium", "Cross-document transition check runs in Chromium");
    await page.addInitScript(recordArrival);
    await page.goto("/blog");
    await page.waitForFunction(() => "hydrated" in document.documentElement.dataset);
    await page.getByRole("button", { name: "Language: English" }).click();
    await page
      .getByRole("list", { name: "Language" })
      .getByRole("link", { name: "Français" })
      .click();

    await expect(page).toHaveURL(/\/fr\/blog$/);
    await expect
      .poll(() => page.evaluate(() => window.arrival))
      .toEqual({ inATransition: true, stillMoving: 0 });
  });

  test("a waiting navigation shows progress and leaves no popover open on arrival", async ({
    page
  }) => {
    let release!: () => void;
    const released = new Promise<void>((done) => (release = done));
    await page.route(/\/assets\/blog-[^/]*\.js$/, async (route) => {
      await released;
      await route.continue();
    });
    await visit(page, "/");
    const pendingBar = page.locator("[data-slow-navigation]");
    // Measure in the page so a busy test runner cannot miss the delay before the bar appears.
    const delay = await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Blog" })
      .evaluate((link: HTMLElement) => {
        const start = performance.now();
        return new Promise<number>((resolve) => {
          const observer = new MutationObserver(() => {
            if (!document.querySelector("[data-slow-navigation]")) return;
            observer.disconnect();
            resolve(performance.now() - start);
          });
          observer.observe(document.body, { childList: true, subtree: true });
          link.click();
        });
      });
    expect(delay, "a quick navigation shows no bar").toBeGreaterThanOrEqual(150);
    await expect(pendingBar).toBeVisible();
    await page.locator("#team button[popovertarget]").first().click();
    await expect(page.locator(":popover-open")).toBeVisible();
    release();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Blog");
    await expect(page.locator(":popover-open")).toHaveCount(0);
    await expect(pendingBar).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the menu is shut in the page it leaves and the page it leads to", async ({ page }) => {
      await visit(page, "/");
      const menu = page.getByRole("button", { name: "Menu" });
      const nav = page.getByRole("navigation", { name: "Main" });
      await menu.click();
      await nav.getByRole("link", { name: "Blog" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
      await expect(nav).toBeHidden();
      await menu.click();
      await expect(nav).toBeVisible();
      await nav.getByRole("link", { name: "Home" }).click();
      await expect(page.locator("#servers")).toBeVisible();
      await expect(page.locator(":popover-open")).toHaveCount(0);
      expect(await captures(page)).toBe(0);
    });
  });
});

test("for a visitor who wants less motion, pages swap without moving", async ({ page }) => {
  await visit(page, "/blog");
  const heading = page.getByRole("heading", { level: 1 });
  await page
    .getByRole("main")
    .getByRole("link", { name: /Beta 7/ })
    .click();
  await expect(heading).toContainText("Automatic bans");
  await page.goBack();
  await expect(heading).toHaveText("Blog");

  expect(await captures(page)).toBe(0);
  expect(await fades(page)).toBe(0);
});
