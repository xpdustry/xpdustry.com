import type { Element, ElementContent, Parents } from "hast";
import { fromHtml } from "hast-util-from-html";
import { defaultHandlers, toMdast } from "hast-util-to-mdast";
import type { Nodes } from "mdast";
import { gfmStrikethroughToMarkdown } from "mdast-util-gfm-strikethrough";
import { gfmTableToMarkdown } from "mdast-util-gfm-table";
import { toMarkdown } from "mdast-util-to-markdown";

const OMIT = new Set([
  "canvas",
  "dialog",
  "input",
  "noscript",
  "output",
  "script",
  "select",
  "style",
  "svg",
  "template",
  "textarea",
  "wbr"
]);

function findMain(node: Parents): Element | undefined {
  for (const child of node.children) {
    if (child.type !== "element") continue;
    if (child.tagName === "main" && child.properties.id === "main") return child;
    const nested = findMain(child);
    if (nested) return nested;
  }
}

function cleanContent(node: Element, prose = false): void {
  const children = node.children.filter((child) => {
    if (child.type !== "element") return child.type !== "comment";
    if (isDecoration(child)) return false;
    if (child.tagName === "div" && child.properties.role === "note") child.tagName = "blockquote";
    cleanContent(child, prose || child.tagName === "article" || child.tagName === "p");
    // Icon-only links keep their accessible name; other emptied wrappers are dropped.
    const label = child.properties.ariaLabel;
    if (child.tagName === "a" && typeof label === "string" && !hasContent(child)) {
      child.children = [{ type: "text", value: label }];
    }
    return hasContent(child);
  });

  // Outside prose, adjacent pieces of a card often rely on CSS for visual separation.
  node.children = prose
    ? children
    : children.flatMap((child, index) =>
        child.type === "element" && children[index - 1]?.type === "element"
          ? [{ type: "text", value: " " }, child]
          : [child]
      );
}

const CONTENT_WHEN_EMPTY = new Set(["br", "hr", "img", "td", "th"]);

function hasContent(node: ElementContent): boolean {
  if (node.type === "text") return node.value.trim() !== "";
  if (node.type !== "element") return false;
  return CONTENT_WHEN_EMPTY.has(node.tagName) || node.children.some(hasContent);
}

function isDecoration({ tagName, properties }: Element): boolean {
  if (OMIT.has(tagName) || properties.ariaHidden === "true" || properties.hidden) return true;
  if (tagName === "button") return !properties.popoverTarget;
  return tagName === "img" && properties.alt === "";
}

function unlink<T extends Nodes>(node: T, url: string): T {
  if (!("children" in node)) return node;
  const children = node.children.flatMap((child: Nodes) =>
    child.type === "link" && child.url === url ? child.children : [unlink(child, url)]
  );
  return { ...node, children };
}

export function htmlToMarkdown(html: string, canonical: URL): string | undefined {
  const main = findMain(fromHtml(html));
  if (!main) return;
  cleanContent(main);

  const base: Element = {
    type: "element",
    tagName: "base",
    properties: { href: canonical.href },
    children: []
  };
  const markdown = toMdast(
    { type: "root", children: [base, main] },
    {
      document: true,
      handlers: {
        a(state, node) {
          const link = defaultHandlers.a(state, node);
          const blocks = state.toFlow([link]);
          if (blocks.length < 2) return link;
          // A whole-card link spans several blocks: link its heading once, not every piece.
          const kept = blocks.find(({ type }) => type === "heading") ?? blocks[0];
          return blocks.map((block) => (block === kept ? block : unlink(block, link.url)));
        }
      }
    }
  );
  return toMarkdown(markdown, {
    bullet: "-",
    extensions: [gfmStrikethroughToMarkdown(), gfmTableToMarkdown()]
  });
}
