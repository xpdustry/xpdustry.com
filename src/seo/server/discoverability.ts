import Negotiator from "negotiator";
import { SITE } from "#app/brand/site";
import { withLocale } from "#app/i18n/localePath";
import { DEFAULT_LOCALE, LOCALES, localeInfo } from "#app/i18n/locales";
import { markdownPath, pages } from "#app/seo/pages";
import { htmlToMarkdown } from "./markdown";

const HTML = "text/html";
const MARKDOWN = "text/markdown";
const INDEX = "/llms.txt";
const FULL = "/llms-full.txt";
const PLAIN = "text/plain";

const variants = LOCALES.flatMap((locale) =>
  pages.map(({ path }) => ({
    path: withLocale(path, locale),
    markdown: withLocale(markdownPath(path), locale),
    locale
  }))
);
const englishPages = variants.filter(({ locale }) => locale === DEFAULT_LOCALE);
const byPath = new Map(variants.map((page) => [page.path, page]));
const byMarkdown = new Map(variants.map((page) => [page.markdown, page]));

const absolute = (path: string) => `${SITE.origin}${path}`;
const intro = [`# ${SITE.name}`, `> ${SITE.description}`];
const index =
  [
    ...intro,
    "## Pages",
    pages
      .map(
        ({ path, title, description }) =>
          `- [${title.replaceAll("[", "\\[").replaceAll("]", "\\]")}](${absolute(markdownPath(path))}): ${description}`
      )
      .join("\n"),
    "## Other languages",
    LOCALES.filter((locale) => locale !== DEFAULT_LOCALE)
      .map(
        (locale) =>
          `- [${localeInfo(locale).name}](${absolute(withLocale(markdownPath("/"), locale))})`
      )
      .join("\n"),
    "## Full download",
    `- [All pages in English](${absolute(FULL)})`
  ].join("\n\n") + "\n";

// Offer what we send, charset included, so `text/markdown; charset=utf-8` matches too.
const OFFERS = [`${HTML}; charset=utf-8`, `${MARKDOWN}; charset=utf-8`];

function prefersMarkdown(request: Request): boolean {
  const accept = request.headers.get("accept");
  if (!accept?.toLowerCase().includes(MARKDOWN)) return false;
  return new Negotiator({ headers: { accept } }).mediaType(OFFERS) === OFFERS[1];
}

type SitePage = (typeof variants)[number];
type Render = (request: Request) => Response | Promise<Response>;

async function renderMarkdown(page: SitePage, request: Request, render: Render, shared = false) {
  const response = await render(
    new Request(new URL(page.path, request.url), {
      headers: {
        accept: HTML,
        "accept-language": page.locale
      },
      // A shared render must outlive the visitor who happened to start it.
      signal: shared ? null : request.signal
    })
  );
  if (!response.ok || !response.headers.get("content-type")?.startsWith(HTML)) {
    await response.body?.cancel();
    return;
  }
  return htmlToMarkdown(await response.text(), new URL(absolute(page.path)));
}

function textResponse(
  request: Request,
  body: string | null,
  type: string,
  locale: string,
  negotiated = false
): Response {
  const headers = new Headers({
    "content-type": `${type}; charset=utf-8`,
    "content-language": locale,
    "cache-control": negotiated ? "private, no-cache" : "public, max-age=300"
  });
  // Canonical URLs stay indexable; only the copies made for machines are kept out.
  if (negotiated) headers.set("vary", "accept");
  else headers.set("x-robots-tag", "noindex");
  return new Response(request.method === "HEAD" ? null : body, { headers });
}

function unavailable(): Response {
  return new Response(null, { status: 503, headers: { "cache-control": "no-store" } });
}

const FULL_TTL_MS = 5 * 60_000;
let lastFull: { text: string; until: number } | undefined;
let refreshingFull: Promise<string | undefined> | undefined;

// Rendering every page is too much to repeat for each crawler hit: one refresh at a time,
// and a failed one keeps serving the last good bundle.
function currentFull(request: Request, render: Render): Promise<string | undefined> {
  if (lastFull && lastFull.until > Date.now()) return Promise.resolve(lastFull.text);
  refreshingFull ??= renderFull(request, render)
    .catch(() => undefined)
    .then((text) => {
      if (text) lastFull = { text, until: Date.now() + FULL_TTL_MS };
      return lastFull?.text;
    })
    .finally(() => (refreshingFull = undefined));
  return refreshingFull;
}

async function renderFull(request: Request, render: Render): Promise<string | undefined> {
  const texts = await Promise.all(
    englishPages.map(async (page) => {
      const body = await renderMarkdown(page, request, render, true);
      if (body) return `Source: ${absolute(page.path)}\n\n${body.trimEnd()}`;
    })
  );
  if (texts.some((body) => !body)) return;
  return [...intro, ...texts].join("\n\n---\n\n") + "\n";
}

async function fullDownload(request: Request, render: Render) {
  if (request.method === "HEAD") return textResponse(request, null, PLAIN, DEFAULT_LOCALE);
  const full = await currentFull(request, render);
  return full ? textResponse(request, full, PLAIN, DEFAULT_LOCALE) : unavailable();
}

export async function discoverability(request: Request, path: string, render: Render) {
  if (request.method !== "GET" && request.method !== "HEAD") return;
  if (path === INDEX) return textResponse(request, index, PLAIN, DEFAULT_LOCALE);
  if (path === FULL) return await fullDownload(request, render);

  const mirror = byMarkdown.get(path);
  const page = mirror ?? (prefersMarkdown(request) ? byPath.get(path) : undefined);
  if (!page) return;
  const body = request.method === "HEAD" ? null : await renderMarkdown(page, request, render);
  if (body === undefined) return unavailable();
  return textResponse(request, body, MARKDOWN, page.locale, !mirror);
}

export const hasMarkdown = (path: string) => byPath.has(path);

// Whatever a catalogued URL answers (a page, a locale redirect) depends on Accept.
export function advertiseMarkdown(path: string, response: Response, headers: Headers): void {
  const page = byPath.get(path);
  if (!page) return;
  headers.append("vary", "accept");
  if (!response.ok || !headers.get("content-type")?.startsWith(HTML)) return;
  headers.append(
    "link",
    `<${page.markdown}>; rel="alternate"; type="${MARKDOWN}", <${INDEX}>; rel="describedby"`
  );
}
