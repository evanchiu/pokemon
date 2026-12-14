/**
 * Link previews for each tool and article. Link-preview bots (Messages, Slack,
 * social sites) don't run JavaScript, so they only see the HTML a URL serves.
 * After a build, this writes a copy of dist/index.html for every tool and
 * article, with its own <title>, description and Open Graph tags:
 *
 *   dist/tcg-browse.html          served for /tcg-browse and /tcg-browse/*
 *   dist/articles.html            served for /articles
 *   dist/articles/welcome.html    served for /articles/welcome
 *
 * and dist/_redirects, which tells Netlify to serve them. Netlify applies
 * _redirects before netlify.toml, whose catch-all still serves index.html
 * (the home page's tags) for everything else.
 *
 * The images are public/og/*.png, drawn by scripts/link-preview-images.js; a
 * tool without one gets og/site.png.
 */
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readArticles } from "./vite-plugin-articles.js";

const SITE = "pokemon.evanchiu.com";
const ORIGIN = `https://${SITE}`;
const BLOCK = /<!-- link-preview[^>]*-->[\s\S]*?<!-- \/link-preview -->/;

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** index.html with this page's title, description and preview tags. */
function withPreview(html, { url, title, description, image, imageAlt, type = "website" }) {
  const tags = [
    `<!-- link-preview -->`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(description)}">`,
    `<meta property="og:url" content="${ORIGIN}${url}">`,
    `<meta property="og:image" content="${ORIGIN}${image}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${attr(imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<!-- /link-preview -->`,
  ].join("\n");
  if (!BLOCK.test(html)) throw new Error("index.html is missing its <!-- link-preview --> block");
  return html
    .replace(BLOCK, tags)
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(`${title} · ${SITE}`)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(description)}">`);
}

export default function linkPreviewsPlugin({ articlesDir = "content/articles" } = {}) {
  let root;
  let outDir;
  return {
    name: "link-previews",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(root, config.build.outDir);
    },
    async closeBundle(error) {
      const indexFile = path.join(outDir, "index.html");
      if (error || !existsSync(indexFile)) return; // the build failed
      const index = await readFile(indexFile, "utf8");
      // Imported here rather than at the top: Vite bundles its config file and
      // would follow tools.js's lazy import()s into every tool's CSS.
      const { tools } = await import(pathToFileURL(path.join(root, "src", "tools.js")).href);
      const image = (name) => (existsSync(path.join(root, "public", "og", `${name}.png`)) ? `/og/${name}.png` : "/og/site.png");

      const pages = [
        ...tools.map((t) => ({
          url: t.path, title: t.name, description: t.blurb,
          image: image(t.id), imageAlt: `${t.name}: ${t.blurb}`, nested: true,
        })),
        {
          url: "/articles", title: "Articles", description: `Articles from ${SITE}.`,
          image: image("site"), imageAlt: `${SITE}: Pokémon tools and articles`,
        },
        ...readArticles(path.resolve(root, articlesDir)).map(({ meta }) => ({
          url: `/articles/${meta.slug}`, title: meta.title, description: meta.summary || `An article from ${SITE}.`,
          image: image("site"), imageAlt: `${SITE}: Pokémon tools and articles`, type: "article",
        })),
      ];

      const redirects = [];
      for (const page of pages) {
        const file = `${page.url}.html`;
        await mkdir(path.dirname(path.join(outDir, file)), { recursive: true });
        await writeFile(path.join(outDir, file), withPreview(index, page));
        redirects.push(`${page.url}  ${file}  200`);
        if (page.nested) redirects.push(`${page.url}/*  ${file}  200`);
      }
      await writeFile(path.join(outDir, "_redirects"), `# Written by scripts/vite-plugin-link-previews.js\n${redirects.join("\n")}\n`);
    },
  };
}
