import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import type { Plugin } from "vite";

const blog = fileURLToPath(new URL("../public/blog", import.meta.url));
const widths = [720, 1440];

// Small cards can decode a preview. The original stays available for larger displays.
export function blogImagesPlugin(): Plugin {
  const previews = new Map<string, Buffer>();
  return {
    name: "xpdustry:blog-images",
    apply: "build",
    async config() {
      const sets: Record<string, string> = {};
      for (const file of await readdir(blog)) {
        if (!file.endsWith(".webp")) continue;
        const image = sharp(join(blog, file));
        const { width } = await image.metadata();
        if (width <= Math.max(...widths)) continue;
        const sources = [];
        for (const size of widths) {
          const path = `blog/previews/${size}-${file}`;
          previews.set(path, await image.clone().resize(size).webp({ quality: 90 }).toBuffer());
          sources.push(`/${path} ${size}w`);
        }
        sources.push(`/blog/${file} ${width}w`);
        sets[`/blog/${file}`] = sources.join(", ");
      }
      return { define: { "import.meta.env.BLOG_IMAGE_SETS": JSON.stringify(sets) } };
    },
    buildStart() {
      if (this.environment.name !== "client") return;
      for (const [fileName, source] of previews) this.emitFile({ type: "asset", fileName, source });
    }
  };
}
