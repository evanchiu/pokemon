#!/usr/bin/env node
/**
 * Draws the link-preview images (Open Graph, 1200×630) in public/og/:
 *
 *   og/site.png      the home page, the article pages and anything else
 *   og/<tool>.png    one per tool in src/tools.js, with its name and blurb
 *
 * Each is an HTML page in the site's style, screenshotted by headless Chrome.
 * The PNGs are committed, so run this by hand after adding or renaming a tool:
 *
 *   yarn preview-images          (CHROME=/path/to/chrome to use another browser)
 *
 * Needs Google Chrome, and the network for the site's fonts.
 */
import { mkdir, writeFile, rm, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tools } from "../src/tools.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "public", "og");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const W = 1200;
const H = 630;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Video Game History" → ["VIDEO GAME", "HISTORY"]: the last word goes orange on its own line, as in the site's heroes. */
function splitTitle(name) {
  const words = name.toUpperCase().split(" ");
  return words.length === 1 ? [words[0], ""] : [words.slice(0, -1).join(" "), words.at(-1)];
}

const STARS = `url("data:image/svg+xml,%3Csvg width='170' height='130' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='23' cy='31' r='1.4' fill='%23fff' fill-opacity='.7'/%3E%3Ccircle cx='121' cy='88' r='1' fill='%23fff' fill-opacity='.5'/%3E%3Ccircle cx='84' cy='12' r='.8' fill='%23ffe2b8' fill-opacity='.6'/%3E%3C/svg%3E") repeat,
  url("data:image/svg+xml,%3Csvg width='230' height='190' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='61' cy='142' r='1.7' fill='%23fff' fill-opacity='.8'/%3E%3Ccircle cx='190' cy='47' r='.9' fill='%23e0d6f2' fill-opacity='.6'/%3E%3C/svg%3E") repeat`;

function page({ title, subtitle, accent = ["#f59e3c", "#e05c5c"], chips = [] }) {
  const [line1, line2] = title;
  // Smaller type for longer lines, so each line fits beside the Poké Ball.
  const longest = Math.max(line1.length, line2.length);
  const size = longest <= 9 ? 150 : longest <= 15 ? 128 : 104;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;600&display=block" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
  body {
    position: relative;
    font-family: 'DM Sans', sans-serif;
    color: #ece6f4;
    background: ${STARS},
      radial-gradient(ellipse 70% 70% at 30% -10%, #3d1f66 0%, transparent 70%),
      radial-gradient(ellipse 50% 50% at 90% 110%, #2a1650 0%, transparent 60%),
      radial-gradient(ellipse 40% 50% at 10% 110%, rgba(245,158,60,0.12) 0%, transparent 60%),
      #130b1f;
  }
  .brand { position: absolute; top: 56px; left: 72px; display: flex; align-items: center; gap: 16px; font-size: 30px; font-weight: 600; color: #fff; }
  .brand span { color: #c4b6de; font-weight: 400; }
  .ball { width: 40px; height: 40px; border-radius: 50%; border: 3px solid #fff; background: #fff; position: relative; overflow: hidden; }
  .ball::before { content: ''; position: absolute; inset: 0 0 50% 0; background: #e05c5c; }
  .ball::after { content: ''; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 12px; height: 12px; border-radius: 50%; background: #fff; border: 2.5px solid #222; }
  .ball i { position: absolute; top: calc(50% - 1.5px); left: 0; right: 0; height: 3px; background: #222; }
  .big-ball { position: absolute; right: -150px; top: 95px; width: 520px; height: 520px; opacity: 0.08; border-width: 14px; }
  .big-ball::after { width: 130px; height: 130px; border-width: 14px; }
  .big-ball i { height: 14px; top: calc(50% - 7px); }
  h1 { position: absolute; left: 72px; top: 150px; right: 260px; font-family: 'Bebas Neue', sans-serif; font-weight: 400; font-size: ${size}px; line-height: 0.92; letter-spacing: 0.03em; color: #fff; text-shadow: 0 0 60px rgba(245,158,60,0.25); }
  h1 span { display: block; color: #f59e3c; }
  p { position: absolute; left: 74px; right: 200px; bottom: 96px; font-size: 32px; line-height: 1.3; color: #c4b6de; }
  .chips { position: absolute; left: 72px; right: 72px; bottom: 80px; display: flex; flex-wrap: wrap; gap: 12px; }
  .chips span { font-size: 22px; font-weight: 600; padding: 8px 18px; border-radius: 999px; border: 2px solid #3a2858; background: #1b1130; color: #ece6f4; }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 16px; background: linear-gradient(90deg, ${accent[0]}, ${accent[1]}); }
</style></head><body>
  <div class="ball big-ball"><i></i></div>
  <div class="brand"><div class="ball"><i></i></div><div>pokemon<span>.evanchiu.com</span></div></div>
  <h1>${esc(line1)}${line2 ? `<span>${esc(line2)}</span>` : ""}</h1>
  ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
  ${chips.length ? `<div class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}
  <div class="bar"></div>
</body></html>`;
}

const run = promisify(execFile);

async function shoot(html, out, tmp) {
  const file = path.join(tmp, `${path.basename(out, ".png")}.html`);
  await writeFile(file, html);
  await run(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    `--window-size=${W},${H}`, "--virtual-time-budget=10000", `--screenshot=${out}`, `file://${file}`,
  ]);
  if (!(await stat(out)).size) throw new Error(`empty screenshot: ${out}`);
  console.log(`  wrote ${path.relative(ROOT, out)}`);
}

await mkdir(OUT_DIR, { recursive: true });
const tmp = path.join(os.tmpdir(), `og-${process.pid}`);
await mkdir(tmp, { recursive: true });
try {
  await shoot(page({
    title: ["POKÉMON", "TOOLS & ARTICLES"],
    chips: tools.map((t) => t.name),
  }), path.join(OUT_DIR, "site.png"), tmp);
  for (const tool of tools) {
    await shoot(page({ title: splitTitle(tool.name), subtitle: tool.blurb, accent: tool.accent }), path.join(OUT_DIR, `${tool.id}.png`), tmp);
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
}
