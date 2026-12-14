#!/usr/bin/env node
/**
 * build-data.js
 *
 * Builds data/dex-box-planner/dex/<game>.json for every game in scripts/dex-box-planner/games.js: each
 * species in the game's regional Pokédexes, in Living Dex order, with its PC
 * box and slot. Also writes data/dex-box-planner/games.json, the index the page loads first.
 *
 *   Living Dex order: the first Pokédex in its own order, then species from
 *   each later Pokédex that aren't already in, in that dex's order.
 *   Boxes end at the game's last box and start at slot 1 of the latest box
 *   that fits them all, so only the last box is partial.
 *
 * Flags (version exclusive, one-time, unobtainable) are derived from PokeAPI
 * encounter data where it exists (scripts/lib/derive.js), then overridden by
 * the hand-maintained data/dex-box-planner/flags/<game>.json.
 *
 * Usage: node scripts/dex-box-planner/build-data.js [--game <id>] [--checklist]   (or: yarn data:dex-box-planner)
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAMES, DEFAULT_GAME } from "./games.js";
import { ROOT, cachedJson, pool, idFromUrl } from "./lib/pokeapi.js";
import { loadWorld, deriveFlags } from "./lib/derive.js";
import { assignBoxes, validate, summaryLine, printChecklist } from "./check-data.js";

const OUT_DIR = path.join(ROOT, "data", "dex-box-planner", "dex");
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"];

const args = process.argv.slice(2);
const only = args.includes("--game") ? args[args.indexOf("--game") + 1] : null;
const games = GAMES.filter((g) => !only || g.id === only);
if (!games.length) throw new Error(`Unknown game ${only}; one of: ${GAMES.map((g) => g.id).join(", ")}`);

await mkdir(OUT_DIR, { recursive: true });

console.log("  Loading PokeAPI species, encounters and evolution chains (cached in data/dex-box-planner/raw/)…");
const world = await loadWorld();

// English names and debut generation for every species.
const names = new Map();
const generations = new Map();
await pool([...world.keys()], 10, async (id) => {
  const species = await cachedJson(`pokemon-species/${id}`);
  const en = species.names.find((n) => n.language.name === "en");
  if (!en) throw new Error(`No English name for species ${id}`);
  names.set(id, en.name);
  generations.set(id, ROMAN.indexOf(species.generation.name.replace("generation-", "")) + 1);
});

const index = [];
console.log("\n  Checks passed");
for (const game of games) {
  // Regional number per dex, and Living Dex order deduped by species (not form).
  const dexNos = new Map();
  const order = [];
  for (const dex of game.dexes) {
    const { pokemon_entries } = await cachedJson(`pokedex/${dex.id}`);
    const sorted = [...pokemon_entries].sort((a, b) => a.entry_number - b.entry_number);
    for (const e of sorted) {
      const id = idFromUrl(e.pokemon_species.url);
      if (!dexNos.has(id)) {
        dexNos.set(id, {});
        order.push({ id, primaryDex: dex.id });
      }
      dexNos.get(id)[dex.id] ??= e.entry_number;
    }
  }

  const flags = JSON.parse(await readFile(path.join(ROOT, "data", "dex-box-planner", "flags", `${game.id}.json`), "utf8"));
  const derived = game.derive ? deriveFlags(game, order.map((o) => o.id), world) : {};
  if (flags.derivedUnobtainable === false) for (const f of Object.values(derived)) f.unobtainable = false;

  const entries = assignBoxes(
    order.map(({ id, primaryDex }) => {
      const d = derived[id] ?? {};
      const o = flags.species?.[id] ?? {};
      const pick = (k, fallback) => (k in o ? o[k] : (d[k] ?? fallback));
      const e = {
        nationalNo: id,
        name: names.get(id),
        generation: generations.get(id),
        dexNos: dexNos.get(id),
        primaryDex,
        box: null,
        slot: null,
        versionExclusive: pick("versionExclusive", null),
        oneTime: pick("oneTime", false),
        unobtainable: pick("unobtainable", false),
        debut: !!game.debut && id >= game.debut[0] && id <= game.debut[1],
      };
      const note = o.note ?? null;
      if (note) e.note = note;
      if (o.verify) e.verify = o.verify;
      if (e.versionExclusive || e.oneTime || e.unobtainable || note) {
        e.flagSource = Object.keys(o).length ? (game.derive ? "override" : "curated") : "derived";
        e.source = o.source ?? [`https://pokeapi.co/api/v2/pokemon/${id}/encounters`];
      }
      return e;
    }),
    game.boxes,
  );

  const out = {
    generated: new Date().toISOString(),
    game: game.id,
    source: `PokeAPI /pokedex/{${game.dexes.map((d) => d.id).join(",")}} + /pokemon-species${game.derive ? " + /pokemon/{id}/encounters" : ""}; flags/${game.id}.json`,
    expectedTotal: order.length,
    entries,
  };

  // Fails loudly (throws) on any problem, before anything is written.
  validate(game, out, flags);
  await writeFile(path.join(OUT_DIR, `${game.id}.json`), JSON.stringify(out) + "\n");
  console.log(`  ${summaryLine(game, out)}`);
  if (args.includes("--checklist")) printChecklist(game, out);

  const { derive, breeding, versions, ...meta } = game;
  index.push({
    ...meta,
    versions: versions.map(({ pokeapi, ...v }) => v),
    total: entries.length,
    firstBox: entries[0].box,
    debutCount: entries.filter((e) => e.debut).length,
  });
}

if (!only) {
  await writeFile(path.join(ROOT, "data", "dex-box-planner", "games.json"), JSON.stringify({ default: DEFAULT_GAME, games: index }, null, 1) + "\n");
  console.log(`\n  Wrote data/dex-box-planner/games.json and data/dex-box-planner/dex/*.json (${index.length} games)`);
} else {
  console.log(`\n  Wrote data/dex-box-planner/dex/${only}.json (data/dex-box-planner/games.json not rewritten for a single game)`);
}
