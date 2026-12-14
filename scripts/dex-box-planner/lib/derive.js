/**
 * Derive version-exclusive, one-time and unobtainable flags for a game from
 * PokeAPI encounter data, following evolutions and breeding.
 *
 * A species counts as obtainable in a version if it, or anything it evolves
 * from, has an in-game encounter there; or, in games with breeding, if any
 * member of its evolution family does and the family can breed.
 * It counts as repeatable if one of those routes can be done again (wild
 * grass, fishing, raids, breeding…), as opposed to gifts, static encounters,
 * roamers and in-game trades, which happen once per save.
 *
 * These are a starting point: data/dex-box-planner/flags/<game>.json overrides them.
 */

import { cachedJson, pool, idFromUrl } from "./pokeapi.js";

/** Methods that are not part of the game itself (bonus discs, other games). */
const NOT_IN_GAME = new Set([
  "colosseum-bonus-disc-jpn", "colosseum-bonus-disc-us", "pokemon-channel-pal",
  "pokemon-ranger", "pokespot", "snag", "snag-rematch",
]);

/** Methods that give one Pokémon per save. */
const ONCE = new Set([
  "gift", "gift-egg", "static", "npc-trade", "roaming-grass", "roaming-water",
  "pokeflute", "devon-scope", "wailmer-pail", "squirt-bottle",
]);

const TOTAL_SPECIES = 1025;

/** Load what derivation needs for every species: varieties' encounters and evolution chains. */
export async function loadWorld() {
  const species = new Map();
  const ids = Array.from({ length: TOTAL_SPECIES }, (_, i) => i + 1);
  await pool(ids, 10, async (id) => {
    const s = await cachedJson(`pokemon-species/${id}`);
    const encounters = [];
    for (const variety of s.varieties) {
      const pid = idFromUrl(variety.pokemon.url);
      // Megas and Gigantamax forms are never encountered; skip their requests.
      if (/-(mega|gmax|totem)/.test(variety.pokemon.name)) continue;
      encounters.push(...(await cachedJson(`pokemon/${pid}/encounters`)));
    }
    species.set(id, {
      id,
      chain: idFromUrl(s.evolution_chain.url),
      parent: s.evolves_from_species ? idFromUrl(s.evolves_from_species.url) : null,
      noEggs: s.egg_groups.some((g) => g.name === "no-eggs"),
      legendary: s.is_legendary || s.is_mythical,
      // version name → Set of methods
      methods: methodsByVersion(encounters),
    });
  });
  // Family = everything in the same evolution chain.
  const families = new Map();
  for (const s of species.values()) families.set(s.chain, [...(families.get(s.chain) ?? []), s.id]);
  for (const s of species.values()) s.family = families.get(s.chain);
  return species;
}

function methodsByVersion(encounters) {
  const out = {};
  for (const area of encounters) {
    for (const vd of area.version_details) {
      for (const d of vd.encounter_details) {
        if (NOT_IN_GAME.has(d.method.name)) continue;
        (out[vd.version.name] ??= new Set()).add(d.method.name);
      }
    }
  }
  return out;
}

function ancestors(species, id) {
  const out = [];
  for (let s = species.get(id); s; s = s.parent ? species.get(s.parent) : null) out.push(s);
  return out;
}

/** {obtainable, repeatable} for one species in one version (a list of PokeAPI version names). */
function access(species, id, pokeapiVersions, canBreed) {
  const methods = (s) => pokeapiVersions.flatMap((v) => [...(s.methods[v] ?? [])]);
  const isRepeatable = (s, m) => !ONCE.has(m) && !(m === "dynamax-adventure" && s.legendary);
  const direct = (s) => methods(s).length > 0;
  const repeat = (s) => methods(s).some((m) => isRepeatable(s, m));

  const line = ancestors(species, id);
  const family = species.get(id).family.map((f) => species.get(f));
  const breedable = canBreed && family.some((s) => !s.noEggs);

  const obtainable = line.some(direct) || (breedable && family.some(direct));
  const repeatable = line.some(repeat) || (breedable && family.some(direct));
  return { obtainable, repeatable };
}

/**
 * Flags for every species number in `ids`, keyed by national number:
 * { versionExclusive, oneTime, unobtainable } with a derived note.
 */
export function deriveFlags(game, ids, species) {
  const canBreed = game.breeding !== false && game.gen >= 2;
  const out = {};
  for (const id of ids) {
    const per = game.versions.map((v) => ({ v, ...access(species, id, v.pokeapi, canBreed) }));
    const inVersions = per.filter((p) => p.obtainable);
    const f = { versionExclusive: null, oneTime: false, unobtainable: false };
    if (!inVersions.length) f.unobtainable = true;
    else {
      if (per.length > 1 && inVersions.length === 1) f.versionExclusive = inVersions[0].v.id;
      if (inVersions.every((p) => !p.repeatable)) f.oneTime = true;
    }
    out[id] = f;
  }
  return out;
}
