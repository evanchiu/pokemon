#!/usr/bin/env node
/**
 * check-data.js
 *
 * Box layout and sanity checks for data/dex-box-planner/dex/<game>.json. build-data.js uses
 * these before writing; run this file directly to re-check the built JSON and
 * print the flag summary.
 *
 * Usage: node scripts/dex-box-planner/check-data.js [--checklist] [--game <id>]   (or: yarn verify:dex-box-planner)
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GAMES } from "./games.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Game-specific spot checks: where particular species must land. */
const SPOT_CHECKS = {
  "scarlet-violet": {
    total: 664,
    boxes: [10, 32],
    first: { no: 906, name: "Sprigatito", dex: "paldea", dexNo: 1, box: 10, slot: 1 },
    last: { no: 1025, name: "Pecharunt", dex: "blueberry", dexNo: 243, box: 32, slot: 4 },
  },
  "red-blue": {
    total: 151,
    boxes: [5, 12],
    first: { no: 1, name: "Bulbasaur", box: 5, slot: 1 },
    last: { no: 151, name: "Mew", box: 12, slot: 11 },
  },
  "sword-shield": { first: { no: 810, name: "Grookey", dex: "galar", dexNo: 1 } },
};

/**
 * Place entries into the latest boxes that hold them all, ending at the
 * game's last box: start at slot 1 of the first box, so only the last box is
 * partial.
 */
export function assignBoxes(entries, boxes) {
  const { count, perBox } = boxes;
  const firstBox = count - Math.ceil(entries.length / perBox) + 1;
  if (firstBox < 1) throw new Error(`${entries.length} species don't fit in ${count} boxes of ${perBox}`);
  return entries.map((e, i) => ({ ...e, box: firstBox + Math.floor(i / perBox), slot: (i % perBox) + 1 }));
}

/** Throws on the first group of problems found. */
export function validate(game, data, flags) {
  const errors = [];
  const fail = (msg) => errors.push(msg);
  const { entries } = data;
  const spot = SPOT_CHECKS[game.id] ?? {};
  const versionIds = game.versions.map((v) => v.id);

  const total = spot.total ?? data.expectedTotal;
  if (entries.length !== total) fail(`Expected exactly ${total} species, got ${entries.length}`);

  const byNo = new Map();
  for (const e of entries) {
    if (byNo.has(e.nationalNo)) fail(`Duplicate national number #${e.nationalNo} (${e.name})`);
    byNo.set(e.nationalNo, e);
    if (!e.name) fail(`#${e.nationalNo} has no name`);
    if (!(e.generation >= 1 && e.generation <= 9)) fail(`#${e.nationalNo} has generation ${e.generation}`);
    if (e.dexNos[e.primaryDex] == null) fail(`#${e.nationalNo} has no number in its primary dex ${e.primaryDex}`);
    if (e.versionExclusive && !versionIds.includes(e.versionExclusive)) fail(`#${e.nationalNo} is exclusive to unknown version ${e.versionExclusive}`);
    if (e.unobtainable && e.oneTime) fail(`#${e.nationalNo} (${e.name}) is both unobtainable and one-time`);
  }

  const slots = new Set();
  for (const e of entries) {
    const key = `${e.box}/${e.slot}`;
    if (slots.has(key)) fail(`Box ${e.box} slot ${e.slot} used twice`);
    slots.add(key);
    if (!(e.slot >= 1 && e.slot <= game.boxes.perBox)) fail(`#${e.nationalNo} has slot ${e.slot}`);
  }
  const boxes = entries.map((e) => e.box);
  const [minBox, maxBox] = [Math.min(...boxes), Math.max(...boxes)];
  if (maxBox !== game.boxes.count) fail(`Last box is ${maxBox}, expected ${game.boxes.count}`);
  if (entries[0]?.slot !== 1) fail("First species is not in slot 1");
  if (spot.boxes && (minBox !== spot.boxes[0] || maxBox !== spot.boxes[1])) {
    fail(`Boxes span ${minBox}–${maxBox}, expected ${spot.boxes.join("–")}`);
  }
  if (entries[0]?.primaryDex !== game.dexes[0].id) fail(`First species is not from ${game.dexes[0].id}`);

  const expect = (want, e) => {
    if (!e) return fail(`Spot check #${want.no}: missing`);
    const got = { no: e.nationalNo, name: e.name, dex: e.primaryDex, dexNo: e.dexNos[e.primaryDex], box: e.box, slot: e.slot };
    for (const [k, v] of Object.entries(want)) {
      if (got[k] !== v) fail(`Spot check #${want.no}: ${k} is ${got[k]}, expected ${v}`);
    }
  };
  if (spot.first) expect(spot.first, entries[0]);
  if (spot.last) expect(spot.last, entries.at(-1));

  // Every flag must point at a species in the dex, with a matching name and a source.
  for (const [no, f] of Object.entries(flags.species ?? {})) {
    const e = byNo.get(Number(no));
    if (!e) { fail(`flags/${game.id}.json: #${no} (${f.name}) is not in this game's Pokédex`); continue; }
    if (f.name && f.name !== e.name) fail(`flags/${game.id}.json: #${no} is named "${f.name}", PokeAPI says "${e.name}"`);
    if (f.versionExclusive != null && !versionIds.includes(f.versionExclusive)) {
      fail(`flags/${game.id}.json: #${no} versionExclusive must be one of ${versionIds.join(", ")} or null`);
    }
    if (!f.source?.length) fail(`flags/${game.id}.json: #${no} (${f.name}) has no source URL`);
  }

  if (errors.length) {
    throw new Error(`${game.id} check failed:\n  - ${errors.join("\n  - ")}`);
  }
}

const pad = (n) => String(n).padStart(4, "0");

/** One summary line per game. */
export function summaryLine(game, data) {
  const { entries } = data;
  const count = (fn) => entries.filter(fn).length;
  const boxes = entries.map((e) => e.box);
  const ex = game.versions.length > 1 ? game.versions.map((v) => `${v.short} ${count((e) => e.versionExclusive === v.id)}`).join("/") : "—";
  const first = entries[0], last = entries.at(-1);
  return [
    game.id.padEnd(32),
    `${String(entries.length).padStart(3)} spp`,
    `box ${String(Math.min(...boxes)).padStart(2)}–${String(Math.max(...boxes)).padStart(2)}`,
    `excl ${ex.padEnd(13)}`,
    `1× ${String(count((e) => e.oneTime)).padStart(2)}`,
    `⇄ ${String(count((e) => e.unobtainable)).padStart(2)}`,
    `new ${String(count((e) => e.debut)).padStart(3)}`,
    `${first.name} ${first.box}/${first.slot} … ${last.name} ${last.box}/${last.slot}`,
  ].join("  ");
}

export function printChecklist(game, data) {
  const flagged = data.entries.filter((e) => e.versionExclusive || e.oneTime || e.unobtainable || e.note);
  const short = Object.fromEntries(game.versions.map((v) => [v.id, v.short]));
  console.log(`\n  ${game.name}: ${flagged.length} flagged species (Living Dex order)`);
  for (const e of flagged) {
    const badges = [short[e.versionExclusive], e.oneTime && "1×", e.unobtainable && "⇄"].filter(Boolean).join(" ");
    const where = `Box ${String(e.box).padStart(2)}/${String(e.slot).padStart(2)}`;
    console.log(`  [ ] #${pad(e.nationalNo)} ${e.name.padEnd(13)} ${badges.padEnd(6)} ${where}  (${e.flagSource})${e.note ? `  ${e.note}` : ""}`);
    if (e.verify) console.log(`        VERIFY: ${e.verify}`);
    for (const url of e.source ?? []) console.log(`        ${url}`);
  }
}

// Run directly: node scripts/dex-box-planner/check-data.js [--checklist] [--game <id>]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const only = args.includes("--game") ? args[args.indexOf("--game") + 1] : null;
  const games = GAMES.filter((g) => !only || g.id === only);
  if (!games.length) throw new Error(`Unknown game ${only}; one of: ${GAMES.map((g) => g.id).join(", ")}`);
  console.log("\n  Checks passed");
  for (const game of games) {
    const data = JSON.parse(await readFile(path.join(ROOT, "data", "dex-box-planner", "dex", `${game.id}.json`), "utf8"));
    const flags = JSON.parse(await readFile(path.join(ROOT, "data", "dex-box-planner", "flags", `${game.id}.json`), "utf8"));
    validate(game, data, flags);
    console.log(`  ${summaryLine(game, data)}`);
    if (args.includes("--checklist")) printChecklist(game, data);
  }
}
