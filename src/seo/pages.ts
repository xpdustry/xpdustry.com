import { posts } from "#app/blog/content/registry";
import { BLOG_DESCRIPTION, BLOG_TITLE, postTitle } from "#app/blog/titles";
import { SITE } from "#app/brand/site";

export const pages = [
  { path: "/", title: SITE.name, description: SITE.description, lastmod: undefined },
  {
    path: "/blog",
    title: BLOG_TITLE,
    description: BLOG_DESCRIPTION,
    lastmod: posts[0]?.frontmatter.publishedAt
  },
  ...posts.map(({ slug, frontmatter }) => ({
    path: `/blog/${slug}`,
    title: postTitle(frontmatter),
    description: frontmatter.description,
    lastmod: frontmatter.updatedAt ?? frontmatter.publishedAt
  }))
];

export function markdownPath(path: string): string {
  return path === "/" ? "/index.md" : `${path}.md`;
}
