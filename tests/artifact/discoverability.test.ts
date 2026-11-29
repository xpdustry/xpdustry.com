import { expect, test } from "vitest";
import { SITE } from "#app/brand/site.ts";
import { servers } from "#app/status/servers.ts";
import { HOSTILE_VISITOR, get, head, html } from "#tests/support/served.ts";

const markdown = { accept: "text/markdown" };
const article = "/blog/nohorny-4-beta-8";

test("every sitemap page advertises a matching Markdown version", async () => {
  const sitemap = await html("/sitemap.xml");
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, url]) => new URL(url!).pathname
  );
  expect(paths.length).toBeGreaterThan(0);

  await Promise.all(
    paths.map(async (path) => {
      const page = await get(path);
      const links = page.headers.get("link");
      const mirror = /<([^>]+)>; rel="alternate"; type="text\/markdown"/.exec(links ?? "")?.[1];
      expect(mirror, path).toBeDefined();
      expect(links).toContain('</llms.txt>; rel="describedby"');
      expect(page.headers.get("vary")).toMatch(/\baccept\b(?!-)/i);
      await page.body?.cancel();

      const [direct, negotiated] = await Promise.all([get(mirror!), get(path, markdown)]);
      for (const response of [direct, negotiated]) {
        expect(response.status, path).toBe(200);
        expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
        expect(response.headers.get("set-cookie")).toBeNull();
      }
      expect(negotiated.headers.get("vary")).toMatch(/\baccept\b(?!-)/i);
      const body = await direct.text();
      expect(body).toMatch(/^# /m);
      expect(body).not.toMatch(/<\/?(?:script|svg|main)\b/i);
      expect(await negotiated.text()).toBe(body);
    })
  );
});

test("the index links to live resources and the full file contains their English content", async () => {
  const response = await get("/llms.txt", HOSTILE_VISITOR);
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  expect(response.headers.get("set-cookie")).toBeNull();
  const index = await response.text();
  expect(index).toMatch(/^# Xpdustry\n\n> /);
  const paths = [...index.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map(([, url]) => {
    const link = new URL(url!);
    expect(link.origin).toBe(SITE.origin);
    return link.pathname;
  });
  expect(paths).toContain(`${article}.md`);
  expect(paths).toContain("/llms-full.txt");
  for (const path of paths) expect((await head(path)).status, path).toBe(200);

  const full = await get("/llms-full.txt", HOSTILE_VISITOR);
  expect(full.status).toBe(200);
  expect(full.headers.get("content-language")).toBe("en");
  const body = await full.text();
  expect(body).toContain(`Source: ${SITE.origin}${article}`);
  expect(body).toContain((await html(`${article}.md`)).trim());
  expect(body).toContain("Chaotic Neutral");
});

test("Markdown keeps the page language, article links, and readable content", async () => {
  const response = await get(article, { ...HOSTILE_VISITOR, ...markdown });
  expect(response.headers.get("content-language")).toBe("en");
  const body = await response.text();
  expect(body).toMatch(/^# .*NoHorny 4.* Beta 8:/m);
  expect(body).toContain("> ");
  expect(body).toContain(`${SITE.origin}/blog/nohorny-discord-alert.webp`);

  const french = await get(`/fr${article}`, { ...HOSTILE_VISITOR, ...markdown });
  expect(french.headers.get("content-language")).toBe("fr");
  expect(await french.text()).toContain(`${SITE.origin}/fr/blog`);
});

test("home Markdown gives every server address and links each card once", async () => {
  const body = await html("/index.md");
  for (const { slug, hostname } of servers) if (slug !== "event") expect(body).toContain(hostname);
  expect(body).toMatch(/maintain \[GitHub\]/);
  const article = /\((https:\/\/[^)]+\/blog\/[^)]+)\)/.exec(body)![1]!;
  expect(body.split(`(${article})`)).toHaveLength(2);
});

test("Markdown at a canonical URL stays indexable and honours a charset in Accept", async () => {
  const response = await get("/blog", { accept: "text/markdown; charset=utf-8" });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
  expect(response.headers.get("x-robots-tag")).toBeNull();
  await response.body?.cancel();
  const mirror = await head("/blog.md");
  expect(mirror.headers.get("x-robots-tag")).toBe("noindex");
});

test("article bylines keep the author apart from the date", async () => {
  expect(await html(`${article}.md`)).toMatch(/phinner \d/);
});

test.for(["*/*", "text/markdown;q=0, */*", "text/html, text/markdown;q=0.5"])(
  "Accept: %s keeps HTML",
  async (accept) => {
    const response = await get("/", { accept });
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    await response.body?.cancel();
  }
);

test("Markdown requests preserve existing redirects and misses", async () => {
  expect((await get(`${article}/`, markdown)).status).toBe(308);
  const acceptsHtmlToo = { accept: "text/markdown, text/html;q=0.5" };
  expect((await get("/blog/no-such-post", acceptsHtmlToo)).status).toBe(404);
  expect((await get("/blog/no-such-post.md")).status).toBe(404);
  const response = await head(article, markdown);
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
  expect(await response.text()).toBe("");
});
