import { defineConfig } from "vite";
import { copyFile, access } from "node:fs/promises";
import path from "node:path";
import { fetchAssets, GAMES_DATA, DEX_DIR } from "./scripts/fetch-assets.js";
import articles from "./scripts/vite-plugin-articles.js";
import linkPreviews from "./scripts/vite-plugin-link-previews.js";

/**
 * Downloads the images the tools use before dev/build starts, and again
 * whenever src/tools/video-game-history/data.js or a Dex Box Planner game file is saved while the dev server
 * is running, then reloads the page so new images show up.
 */
function fetchAssetsPlugin() {
  const log = (msg) => console.log(`[assets]${msg}`);
  let running = null;
  const run = () => (running ??= fetchAssets({ log }).finally(() => (running = null)));

  return {
    name: "fetch-assets",
    async buildStart() {
      await run();
    },
    configureServer(server) {
      server.watcher.on("change", async (file) => {
        const f = path.resolve(file);
        if (f !== GAMES_DATA && path.dirname(f) !== DEX_DIR) return;
        const { fetched } = await run();
        if (fetched) server.ws.send({ type: "full-reload" });
      });
    },
  };
}

/**
 * Routes are real paths (/dex-box-planner/x-y, /articles/foo), so a static host has
 * to answer unknown paths with the app. Netlify does that with the rewrite in
 * netlify.toml; other hosts (GitHub Pages, Cloudflare Pages, S3 + CloudFront
 * as the error document) serve 404.html, so the build writes one.
 */
function spaFallbackPlugin() {
  let outDir;
  return {
    name: "spa-fallback",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle(error) {
      const index = path.join(outDir, "index.html");
      if (error || !(await access(index).then(() => true, () => false))) return; // the build failed
      await copyFile(index, path.join(outDir, "404.html"));
    },
  };
}

export default defineConfig({
  // Absolute asset paths: pages live at nested URLs such as /articles/foo.
  base: "/",
  plugins: [fetchAssetsPlugin(), articles(), spaFallbackPlugin(), linkPreviews()],
});
