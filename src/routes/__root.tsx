import {
  HeadContent,
  Scripts,
  createRootRoute,
  rootRouteId,
  useMatch,
  useRouter
} from "@tanstack/react-router";
import { getLocale, getTranslationsSnapshot, GTProvider, T } from "gt-tanstack-start";
import { useEffect, type ReactNode } from "react";
import { Background } from "#app/shell/Background";
import { ENTER } from "#app/shell/enter";
import { Footer } from "#app/shell/Footer";
import { Header } from "#app/shell/Header";
import { PAINTER_WORKER_URL } from "#app/shell/painter";
import { REVEAL } from "#app/shell/reveal";
import { RouteAnnouncer } from "#app/shell/RouteAnnouncer";
import { Scrollbar } from "#app/shell/Scrollbar";
import { shellData } from "#app/shell/shellData";
import { SlowNavigation } from "#app/shell/SlowNavigation";
import { getLiveData } from "#app/status/live.functions";
import { CROWN } from "#app/textures/page";
import { preloadFonts } from "#app/ui/styles/fontPreloads";
import { media } from "#app/ui/styles/media";
import "@fontsource/momo-trust-display/400.css";
import "@fontsource-variable/momo-trust-sans/wght.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "#app/ui/styles/cyrillic.css";
import "#app/ui/styles/global.css";

export const Route = createRootRoute({
  loader: async () => {
    const locale = getLocale();
    const [live, translations] = await Promise.all([
      getLiveData(),
      getTranslationsSnapshot(locale)
    ]);
    return { live, locale, translations };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: CROWN.settings.color }
    ],
    links: [
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" }
    ]
  }),
  shellComponent: Document
});

const UNSTYLED_CANVAS = `:where(html){background:${CROWN.settings.color}}`;
const CROSSFADE_LOADS = `@media ${media.motion}{@view-transition{navigation:auto}}`;

const ARTICLE_FONTS = { display: "high", text: "high", mono: "low" } as const;
const PAGE_FONTS = { display: "high", mono: "low", text: "low" } as const;

function useNavigationMotion() {
  const router = useRouter();
  useEffect(() => {
    document.documentElement.dataset.hydrated = "";
    // On a fast load hydration can finish before the first paint.
    return router.subscribe("onBeforeNavigate", ({ pathChanged }) => {
      if (pathChanged) document.documentElement.dataset.navigated = "";
    });
  }, [router]);
}

function SkipLink() {
  return (
    <a className="skip-link" href="#main">
      <T>Skip to content</T>
    </a>
  );
}

function Document({ children }: { children: ReactNode }) {
  useNavigationMotion();
  const { locale, translations, players } = shellData(
    useMatch({ from: rootRouteId, select: (match) => match.loaderData })
  );
  const reading = useMatch({ from: "/blog/$slug", shouldThrow: false }) !== undefined;
  preloadFonts(reading ? ARTICLE_FONTS : PAGE_FONTS, locale);

  return (
    <html lang={locale} data-painter={PAINTER_WORKER_URL} suppressHydrationWarning>
      <head>
        <style>{UNSTYLED_CANVAS + CROSSFADE_LOADS}</style>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: REVEAL }} />
        <script dangerouslySetInnerHTML={{ __html: ENTER }} />
      </head>
      <body>
        <Scrollbar />
        <GTProvider locale={locale} translations={translations}>
          <SkipLink />
          <Background />
          <div className="wrap">
            <Header players={players} />
            {children}
          </div>
          <Footer />
        </GTProvider>
        <RouteAnnouncer />
        <SlowNavigation />
        <Scripts />
      </body>
    </html>
  );
}
