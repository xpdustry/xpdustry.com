import { createFileRoute } from "@tanstack/react-router";
import { getLocale, getMessages, T, useGT, useMessages, useLocale } from "gt-tanstack-start";
import { posts, translated } from "#app/blog/content/registry";
import { LeadPost } from "#app/blog/LeadPost";
import { PostTile } from "#app/blog/PostTile";
import { BLOG_DESCRIPTION, BLOG_TITLE_FULL } from "#app/blog/titles";
import { blogCard, seo } from "#app/seo/meta";
import { DiscordCard } from "#app/status/DiscordCard";
import { PATCHES } from "#app/textures/cards";
import { Patches } from "#app/textures/Patches";
import * as styles from "#app/blog/BlogIndex.css";
import * as card from "#app/ui/Card.css";
import { grid } from "#app/ui/styles/layout.css";

export const Route = createFileRoute("/blog/")({
  head: async () => {
    const m = await getMessages();
    return seo({
      locale: getLocale(),
      title: m(BLOG_TITLE_FULL),
      withoutSiteName: true,
      description: m(BLOG_DESCRIPTION),
      path: "/blog",
      image: blogCard(m)
    });
  },
  component: BlogIndex
});

function BlogIndex() {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const [latest, ...earlier] = posts.map((post) => translated(post, locale));
  return (
    <main id="main" className={grid}>
      <section className={`${card.card} ${styles.intro} reveal`}>
        <Patches patches={PATCHES.blogIntro} />
        <h1>
          <T>Blog</T>
        </h1>
        <p>{m(BLOG_DESCRIPTION)}</p>
      </section>
      <DiscordCard title={gt("Questions about an article?")} className={`${styles.ask} reveal`}>
        {gt("Join our Discord.")}
      </DiscordCard>
      {latest ? (
        <LeadPost post={latest} className={`${styles.wide} reveal`} />
      ) : (
        <p className={styles.empty}>
          <T>Nothing published yet.</T>
        </p>
      )}
      {earlier.map((post) => (
        <PostTile
          key={post.slug}
          post={post}
          variant="listing"
          heading="h2"
          className={`${styles.tile} reveal`}
        />
      ))}
    </main>
  );
}
