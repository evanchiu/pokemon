/**
 * Articles: Markdown files in content/articles/, rendered to HTML at build
 * time so no Markdown parser ships to the browser.
 *
 *   import { articles } from "virtual:articles";
 *
 * gives every article's frontmatter (newest first) plus a `load()` that
 * imports its HTML as a separate chunk. A file's name is its URL slug:
 * content/articles/hello-world.md is served at /articles/hello-world.
 *
 * Frontmatter is simple `key: value` lines between `---` fences:
 *
 *   ---
 *   title: Hello world
 *   date: 2026-12-13
 *   summary: One line for the article list.
 *   draft: true        # shown by `yarn dev`, left out of `yarn build`
 *   ---
 *
 * Without a title, the first `# Heading` is used (and removed from the body).
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";

const VIRTUAL_ID = "virtual:articles";
const RESOLVED_ID = "\0" + VIRTUAL_ID;

function parseFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { attributes: {}, body: source };
  const attributes = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*(?:#.*)?$/);
    if (!kv) continue;
    let value = kv[2].replace(/^(["'])(.*)\1$/, "$2");
    if (value === "true") value = true;
    else if (value === "false") value = false;
    attributes[kv[1]] = value;
  }
  return { attributes, body: source.slice(match[0].length) };
}

function parseArticle(file) {
  const { attributes, body } = parseFrontmatter(readFileSync(file, "utf8"));
  let markdown = body;
  let title = attributes.title;
  if (!title) {
    const h1 = markdown.match(/^#\s+(.+)$/m);
    if (h1) {
      title = h1[1].trim();
      markdown = markdown.replace(h1[0], "");
    }
  }
  const slug = path.basename(file, ".md");
  return {
    meta: { ...attributes, slug, title: title ?? slug, date: attributes.date ? String(attributes.date) : null },
    html: marked.parse(markdown),
  };
}

/** Every article in `dir` as { file, meta, html }, newest first; drafts only if asked. */
export function readArticles(dir, { includeDrafts = false } = {}) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => ({ file: path.join(dir, f), ...parseArticle(path.join(dir, f)) }))
    .filter((a) => includeDrafts || !a.meta.draft)
    .sort((a, b) => String(b.meta.date ?? "").localeCompare(String(a.meta.date ?? "")));
}

export default function articlesPlugin({ dir = "content/articles" } = {}) {
  let root;
  let includeDrafts = false;
  const articlesDir = () => path.resolve(root, dir);

  return {
    name: "articles",
    configResolved(config) {
      root = config.root;
      includeDrafts = config.command === "serve";
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      const entries = readArticles(articlesDir(), { includeDrafts });
      for (const a of entries) this.addWatchFile(a.file);
      const items = entries.map(
        (a) => `{ ...${JSON.stringify(a.meta)}, load: () => import(${JSON.stringify(a.file)}) }`,
      );
      return `export const articles = [\n${items.join(",\n")}\n];\n`;
    },
    transform(_code, id) {
      if (!id.endsWith(".md") || !path.resolve(id).startsWith(articlesDir())) return;
      const { meta, html } = parseArticle(id);
      return { code: `export const meta = ${JSON.stringify(meta)};\nexport default ${JSON.stringify(html)};\n`, map: null };
    },
    configureServer(server) {
      // New, renamed or edited articles change the index: rebuild it and reload.
      const refresh = (file) => {
        if (!file.endsWith(".md") || !path.resolve(file).startsWith(articlesDir())) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.add(articlesDir());
      server.watcher.on("add", refresh);
      server.watcher.on("unlink", refresh);
      server.watcher.on("change", refresh);
    },
  };
}
