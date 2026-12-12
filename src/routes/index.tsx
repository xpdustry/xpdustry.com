import { createFileRoute, deepEqual, getRouteApi, rootRouteId } from "@tanstack/react-router";
import { getLocale, getMessages } from "gt-tanstack-start";
import { useEffect, useMemo, useState } from "react";
import { SITE } from "#app/brand/site";
import { Cover } from "#app/landing/Cover";
import { Gamemodes } from "#app/landing/Gamemodes";
import { News } from "#app/landing/News";
import { Projects } from "#app/landing/Projects";
import { Team } from "#app/landing/Team";
import { seo, siteCard } from "#app/seo/meta";
import { homeStructuredData } from "#app/seo/structuredData";
import { getHomeStatus } from "#app/status/live.functions";
import { getTeam } from "#app/status/team.functions";

const REFRESH_MS = 30_000;

const root = getRouteApi(rootRouteId);

export const Route = createFileRoute("/")({
  head: async () => {
    const m = await getMessages();
    const locale = getLocale();
    return seo({
      locale,
      title: m(SITE.title),
      withoutSiteName: true,
      description: m(SITE.description),
      path: "/",
      image: siteCard(m),
      jsonLd: homeStructuredData(locale)
    });
  },
  loader: async () => ({ team: await getTeam() }),
  component: Home
});

function useHomeStatus() {
  const { live } = root.useLoaderData();
  const { team } = Route.useLoaderData();
  const initial = useMemo(() => ({ live, team }), [live, team]);
  const [update, setUpdate] = useState<{ initial: typeof initial; latest: typeof initial }>();

  useEffect(() => {
    let current = initial;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    let due: number | undefined = Date.now() + REFRESH_MS;
    const schedule = () => {
      clearTimeout(timer);
      if (due === undefined || document.hidden || signal.aborted) return;
      timer = setTimeout(() => void refresh(), Math.max(0, due - Date.now()));
    };
    const refresh = async () => {
      due = undefined;
      try {
        const next = await getHomeStatus({ signal });
        if (!signal.aborted && !deepEqual(current, next)) {
          current = next;
          setUpdate({ initial, latest: next });
        }
      } catch {
        // Keep the last snapshot on a failed poll.
      }
      due = Date.now() + REFRESH_MS;
      schedule();
    };
    document.addEventListener("visibilitychange", schedule, { signal });
    schedule();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [initial]);
  // A navigation can replace the loaders' snapshot while a poll is in flight.
  return update?.initial === initial ? update.latest : initial;
}

function Home() {
  const { live, team } = useHomeStatus();

  return (
    <main id="main">
      <Cover live={live} />
      <Projects releases={live.releases} />
      <Gamemodes snapshot={live.servers} />
      <News />
      <Team team={team} />
    </main>
  );
}
