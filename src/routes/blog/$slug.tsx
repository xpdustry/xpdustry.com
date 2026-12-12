import { createFileRoute, notFound } from "@tanstack/react-router";
import { getLocale, getMessages, useGT, useMessages, useLocale } from "gt-tanstack-start";
import { authorProfile, authors } from "#app/blog/content/authors";
import { nearbyPosts, postsBySlug, translated } from "#app/blog/content/registry";
import { PostAside } from "#app/blog/PostAside";
import { PostBody } from "#app/blog/PostBody";
import { PostCover } from "#app/blog/PostCover";
import { PostTile } from "#app/blog/PostTile";
import { BLOG_TAGLINE } from "#app/blog/titles";
import { postTitle } from "#app/blog/titles";
import { postCard, seo } from "#app/seo/meta";
import { postStructuredData } from "#app/seo/structuredData";
import { getTeam } from "#app/status/team.functions";
import { Newspaper } from "#app/ui/icons";
import { Tray } from "#app/ui/Tray";
import * as styles from "#app/blog/PostPage.css";
import * as card from "#app/ui/Card.css";

export const Route = createFileRoute("/blog/$slug")({
  // A new article gets its own entrance and starts with its author's profile closed.
  remountDeps: ({ params }) => params.slug,
  loader: async ({ params }) => {
    const post = postsBySlug.get(params.slug);
    if (!post) throw notFound();
    const [document, team] = await Promise.all([
      translated(post, getLocale()).load(),
      getTeam().catch(() => [])
    ]);
    return { document, author: authorProfile(post.frontmatter.author, team) };
  },
  head: async ({ params }) => {
    const original = postsBySlug.get(params.slug);
    if (!original) return {};
    const locale = getLocale();
    const post = translated(original, locale);
    const { description, publishedAt, updatedAt, author } = post.frontmatter;
    const title = postTitle(post.frontmatter);
    return seo({
      locale,
      title,
      description,
      path: `/blog/${post.slug}`,
      type: "article",
      image: postCard(post.slug, title),
      publishedAt,
      updatedAt,
      authorProfileUrl: authors[author].github,
      jsonLd: postStructuredData(post, locale, await getMessages())
    });
  },
  component: PostPage
});

function PostPage() {
  const { slug } = Route.useParams();
  const { document, author } = Route.useLoaderData();
  const locale = useLocale();
  const post = translated(postsBySlug.get(slug)!, locale);
  const nearby = nearbyPosts(slug).map((other) => translated(other, locale));
  const gt = useGT();
  const m = useMessages();

  return (
    <main id="main">
      <div className={styles.post}>
        <article className={styles.article}>
          <PostCover post={post} author={author} className={`${styles.cover} reveal`} />
          <div className={`${card.card} ${styles.body} reveal`}>
            <PostBody document={document} />
          </div>
        </article>
        <PostAside post={post} className={`${styles.aside} reveal`} />
      </div>
      {nearby.length > 0 && (
        <Tray
          id="more"
          icon={Newspaper}
          title={gt("More posts")}
          subtitle={m(BLOG_TAGLINE)}
          action={{ to: "/blog", label: gt("All posts") }}
        >
          <div className={styles.more}>
            {nearby.map((other) => (
              <PostTile key={other.slug} post={other} variant="small" className={styles.tile} />
            ))}
          </div>
        </Tray>
      )}
    </main>
  );
}
