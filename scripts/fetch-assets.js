#!/usr/bin/env node
/**
 * fetch-assets.js
 *
 * Downloads the images the tools use into public/img/ (gitignored), which Vite
 * serves in dev and copies into dist/ on build:
 *
 *   img/boxart/<name>     Video Game History box art, from the Bulbagarden Archives.
 *                         Each file needs an entry in BOXART_ARCHIVE_NAMES.
 *   img/artwork/<n>.png   Video Game History official artwork, from PokeAPI's sprites repo.
 *   img/sprites/<n>.png   96px sprites for Dex Box Planner and Decklist, from PokeAPI's sprites repo.
 *   img/sprites/forms.json  "<dex>-<form>" → PokeAPI id, for the Mega and Primal
 *                         Pokémon in the TCG card data (their sprites are <id>.png).
 *
 * What to download is read from the sources themselves: the img/... paths in
 * src/tools/video-game-history/data.js, every species in data/dex-box-planner/dex/*.json,
 * and every Mega or Primal card in public/data/tcg/cards/*.json.
 * Already-downloaded files are skipped, so re-running is cheap.
 *
 * Usage: node scripts/fetch-assets.js   (or: yarn assets)
 */

import { mkdir, readdir, readFile, stat, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { formKey } from "../src/shared/forms.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const GAMES_DATA = path.join(ROOT, "src", "tools", "video-game-history", "data.js");
export const DEX_DIR = path.join(ROOT, "data", "dex-box-planner", "dex");
const IMG_DIR = path.join(ROOT, "public", "img");
const BOXART_DIR = path.join(IMG_DIR, "boxart");
const ARTWORK_DIR = path.join(IMG_DIR, "artwork");
const SPRITES_DIR = path.join(IMG_DIR, "sprites");
const FORMS_FILE = path.join(SPRITES_DIR, "forms.json");
const TCG_CARDS_DIR = path.join(ROOT, "public", "data", "tcg", "cards");
const POKEAPI = "https://pokeapi.co/api/v2";

const BULBA_API = "https://archives.bulbagarden.net/w/api.php";
const SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
const ARTWORK = `${SPRITES}/other/official-artwork`;
const USER_AGENT = "Mozilla/5.0 (compatible; build-dist/1.0)";
const CONCURRENCY = 8;

// Local box art filename -> filename on the Bulbagarden Archives
export const BOXART_ARCHIVE_NAMES = {
  "red.png": "Red_EN_boxart.png",
  "blue.png": "Blue_EN_boxart.png",
  "yellow.png": "Yellow_EN_boxart.png",
  "firered.png": "FireRed_EN_boxart.png",
  "leafgreen.png": "LeafGreen_EN_boxart.png",
  "letsgopikachu.png": "Lets_Go_Pikachu_EN_boxart.png",
  "letsgoeevee.png": "Lets_Go_Eevee_EN_boxart.png",
  "gold.png": "Gold_EN_boxart.png",
  "silver.png": "Silver_EN_boxart.png",
  "crystal.png": "Crystal_EN_boxart.png",
  "heartgold.jpg": "HeartGold_EN_boxart.jpg",
  "soulsilver.jpg": "SoulSilver_EN_boxart.jpg",
  "ruby.png": "Ruby_EN_boxart.png",
  "sapphire.png": "Sapphire_EN_boxart.png",
  "emerald.jpg": "Emerald_EN_boxart.jpg",
  "omegaruby.png": "Omega_Ruby_EN_boxart.png",
  "alphasapphire.png": "Alpha_Sapphire_EN_boxart.png",
  "diamond.jpg": "Diamond_EN_boxart.jpg",
  "pearl.jpg": "Pearl_EN_boxart.jpg",
  "platinum.png": "Platinum_EN_boxart.png",
  "brilliantdiamond.png": "Brilliant_Diamond_EN_boxart.png",
  "shiningpearl.png": "Shining_Pearl_EN_boxart.png",
  "legendsarceus.png": "Legends_Arceus_EN_boxart.png",
  "black.png": "Black_EN_boxart.png",
  "white.png": "White_EN_boxart.png",
  "black2.png": "Black_2_EN_boxart.png",
  "white2.png": "White_2_EN_boxart.png",
  "x.png": "X_EN_boxart.png",
  "y.png": "Y_EN_boxart.png",
  "legendsza.png": "Legends_Z-A_EN_boxart.png",
  "sun.png": "Sun_EN_boxart.png",
  "moon.png": "Moon_EN_boxart.png",
  "ultrasun.png": "Ultra_Sun_EN_boxart.png",
  "ultramoon.png": "Ultra_Moon_EN_boxart.png",
  "sword.png": "Sword_EN_boxart.png",
  "shield.png": "Shield_EN_boxart.png",
  "scarlet.png": "Scarlet_EN_boxart.png",
  "violet.png": "Violet_EN_boxart.png",
};

// ── Helpers ──────────────────────────────────────────────────────────────────

async function fetchWithRetry(url, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return res;
    } catch (err) {
      if (attempt >= attempts) throw err;
    }
  }
}

async function exists(file) {
  try {
    return (await stat(file)).size > 0;
  } catch {
    return false;
  }
}

/** Run fn over items with at most `limit` in flight. */
async function pool(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

/** The box art and Pokémon artwork Video Game History shows. */
async function gamesAssets() {
  // A fresh import each time, so the dev server sees edits to data.js.
  const { GAMES, REGIONS } = await import(`${pathToFileURL(GAMES_DATA).href}?t=${Date.now()}`);
  const artwork = REGIONS.flatMap((r) => [...r.starters, ...r.legendaries, ...r.mythical].map(([no]) => no));
  return {
    boxart: [...new Set(GAMES.map((g) => g.box))],
    artwork: [...new Set(artwork)].sort((a, b) => a - b),
  };
}

/** Every national number in any Dex Box Planner game. */
async function localDexSpecies() {
  const ids = new Set();
  for (const file of (await readdir(DEX_DIR)).filter((f) => f.endsWith(".json"))) {
    const { entries } = JSON.parse(await readFile(path.join(DEX_DIR, file), "utf8"));
    for (const e of entries) ids.add(e.nationalNo);
  }
  return [...ids].sort((a, b) => a - b);
}

/**
 * The PokeAPI ids of the Mega and Primal forms on TCG cards. Keys come from
 * the card names (src/shared/forms.js); each species' forms are looked up on
 * PokeAPI once and kept in forms.json, which Decklist reads.
 */
async function cardFormSprites(log) {
  const keys = new Set();
  for (const file of (await readdir(TCG_CARDS_DIR).catch(() => [])).filter((f) => f.endsWith(".json"))) {
    for (const card of JSON.parse(await readFile(path.join(TCG_CARDS_DIR, file), "utf8"))) {
      const key = formKey(card.name, card.nationalPokedexNumber);
      if (key) keys.add(key);
    }
  }
  let forms = {};
  try {
    forms = JSON.parse(await readFile(FORMS_FILE, "utf8"));
  } catch {
    // first run
  }
  const missing = [...keys].filter((k) => !forms[k]);
  const species = [...new Set(missing.map((k) => k.split("-")[0]))];
  await pool(species, CONCURRENCY, async (dex) => {
    try {
      const { varieties } = await (await fetchWithRetry(`${POKEAPI}/pokemon-species/${dex}`)).json();
      const named = varieties.map((v) => ({ name: v.pokemon.name, id: +v.pokemon.url.match(/\/(\d+)\/?$/)[1] }));
      for (const key of missing.filter((k) => k.startsWith(`${dex}-`))) {
        const form = key.slice(dex.length + 1);
        // "M Charizard-EX" doesn't say X or Y: take the first Mega.
        const match = named.find((v) => v.name.endsWith(`-${form}`)) ?? (form === "mega" ? named.find((v) => v.name.includes("-mega")) : null);
        if (match) forms[key] = match.id;
      }
    } catch (err) {
      log(`  [FAIL]  PokeAPI species ${dex}: ${err.message}`);
    }
  });
  await mkdir(SPRITES_DIR, { recursive: true });
  const sorted = Object.fromEntries(Object.entries(forms).sort(([a], [b]) => parseInt(a) - parseInt(b) || a.localeCompare(b)));
  await writeFile(FORMS_FILE, `${JSON.stringify(sorted, null, 1)}\n`);
  const unknown = [...keys].filter((k) => !forms[k]);
  if (unknown.length) log(`  [note]  No PokeAPI form for ${unknown.join(", ")}; Decklist shows the regular sprite.`);
  return [...new Set(Object.values(forms))];
}

/** Local box art filename -> direct download URL, via the MediaWiki API. */
async function resolveBoxartUrls(locals) {
  const canonicalToLocal = new Map(
    locals.map((l) => [`File:${BOXART_ARCHIVE_NAMES[l].replaceAll("_", " ")}`, l]),
  );
  const result = new Map();
  const titles = [...canonicalToLocal.keys()];
  for (let i = 0; i < titles.length; i += 50) {
    const params = new URLSearchParams({
      action: "query",
      titles: titles.slice(i, i + 50).join("|"),
      prop: "imageinfo",
      iiprop: "url",
      format: "json",
    });
    const data = await (await fetchWithRetry(`${BULBA_API}?${params}`)).json();
    for (const page of Object.values(data.query?.pages ?? {})) {
      const local = canonicalToLocal.get(page.title);
      const url = page.imageinfo?.[0]?.url;
      if (local && url) result.set(local, url);
    }
  }
  return result;
}

// ── Main ─────────────────────────────────────────────────────────────────────

/**
 * Download any images that aren't in public/img yet.
 * Returns { fetched, failed }.
 */
export async function fetchAssets({ log = console.log } = {}) {
  const { boxart, artwork } = await gamesAssets();
  const sprites = [...new Set([...(await localDexSpecies()), ...(await cardFormSprites(log))])];
  for (const dir of [BOXART_DIR, ARTWORK_DIR, SPRITES_DIR]) await mkdir(dir, { recursive: true });

  const jobs = []; // { name, dest, url }
  const failed = [];

  // Box art: only hit the Bulbagarden API for files we don't already have.
  const missingBoxart = [];
  for (const local of boxart) {
    if (!BOXART_ARCHIVE_NAMES[local]) {
      failed.push(`boxart/${local} (no entry in BOXART_ARCHIVE_NAMES)`);
    } else if (!(await exists(path.join(BOXART_DIR, local)))) {
      missingBoxart.push(local);
    }
  }
  if (missingBoxart.length) {
    let urls = new Map();
    try {
      urls = await resolveBoxartUrls(missingBoxart);
    } catch (err) {
      log(`  [FAIL]  Bulbagarden API: ${err.message}`);
    }
    for (const local of missingBoxart) {
      const url = urls.get(local);
      if (url) jobs.push({ name: `boxart/${local}`, dest: path.join(BOXART_DIR, local), url });
      else failed.push(`boxart/${local} (no URL resolved)`);
    }
  }

  for (const [ids, dir, base, kind] of [
    [artwork, ARTWORK_DIR, ARTWORK, "artwork"],
    [sprites, SPRITES_DIR, SPRITES, "sprites"],
  ]) {
    for (const id of ids) {
      const dest = path.join(dir, `${id}.png`);
      if (!(await exists(dest))) jobs.push({ name: `${kind}/${id}.png`, dest, url: `${base}/${id}.png` });
    }
  }

  let fetched = 0;
  await pool(jobs, CONCURRENCY, async ({ name, dest, url }) => {
    try {
      const res = await fetchWithRetry(url);
      await writeFile(dest, Buffer.from(await res.arrayBuffer()));
      fetched++;
      if (jobs.length <= 50 || fetched % 50 === 0) log(`  [get]   ${jobs.length <= 50 ? name : `${fetched}/${jobs.length}`}`);
    } catch (err) {
      await unlink(dest).catch(() => {});
      failed.push(`${name} (${err.message})`);
    }
  });

  for (const f of failed) log(`  [FAIL]  ${f}`);
  const total = boxart.length + artwork.length + sprites.length;
  log(`  Assets: ${total - failed.length}/${total} present, ${fetched} downloaded.`);
  return { fetched, failed };
}

// Run directly: node scripts/fetch-assets.js
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Missing images fall back to text on the page, so failures don't fail the build.
  await fetchAssets();
}
