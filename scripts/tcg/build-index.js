/**
 * Builds the TCG Cards tool's data from a clone of PokemonTCG/pokemon-tcg-data:
 * chunked card JSON and filter indexes in public/data/tcg/, which the page
 * fetches at runtime.
 *
 *   git clone https://github.com/PokemonTCG/pokemon-tcg-data data/tcg/pokemon-tcg-data
 *   yarn data:tcg            (or set POKEMON_TCG_DATA to a clone elsewhere)
 *
 * Writes manifest.json (mostRecentSetId, mostRecentRegulationMark, setIds),
 * sets.json, evolution.json, cards/<setId>.json and indexes/<name>.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const DATA_ROOT = process.env.POKEMON_TCG_DATA || path.join(ROOT, "data", "tcg", "pokemon-tcg-data");
const OUT_DIR = path.join(ROOT, "public", "data", "tcg");
const REGULATION_ORDER = ["G", "H", "I", "J"];
const POKEDEX = JSON.parse(fs.readFileSync(path.join(__dirname, "pokedex.json"), "utf8"));
const NAME_ALIASES = {
  "Nidoran F": "Nidoran♀",
  "Nidoran M": "Nidoran♂",
  "Nidoran (Female)": "Nidoran♀",
  "Nidoran (Male)": "Nidoran♂",
  "Nidoran(Female)": "Nidoran♀",
  "Nidoran(Male)": "Nidoran♂",
  "Mr Mime": "Mr. Mime",
};


function resolveToBaseName(name, baseNamesSet) {
  if (!name || typeof name !== "string") return null;
  const trimmed = name.trim();
  if (baseNamesSet.has(trimmed)) return trimmed;
  return NAME_ALIASES[trimmed] || null;
}

function getDataPath(...parts) {
  return path.join(DATA_ROOT, ...parts);
}

function getSetIds(setList) {
  if (Array.isArray(setList)) {
    return setList.map((s) => s.id).filter(Boolean);
  }
  if (setList && typeof setList === "object") {
    return Object.keys(setList);
  }
  return [];
}

function getBaseName(dexNumber, pokedex) {
  return pokedex[String(dexNumber)] || null;
}

function isPokemonOrTrainer(card) {
  return card.supertype === "Pokémon" || card.supertype === "Trainer" || card.supertype === "Energy";
}

function deriveFields(card, pokedex, baseNamesSet) {
  const regulationMark = card.regulationMark || null;
  const subtypes = card.subtypes || [];
  if (card.supertype === "Energy") {
    const isSpecialEnergy = subtypes.some((s) => s === "Special");
    return {
      regulationMark,
      baseNames: [],
      type: null,
      isEx: false,
      isTera: false,
      isMega: false,
      evolvesFrom: null,
      evolvesTo: [],
      trainerType: null,
      isSpecialEnergy,
    };
  }
  if (card.supertype === "Trainer") {
    const trainerType = subtypes[0] || "Other";
    return {
      regulationMark,
      baseNames: [],
      type: null,
      isEx: false,
      isTera: false,
      isMega: false,
      evolvesFrom: null,
      evolvesTo: [],
      trainerType,
      isSpecialEnergy: false,
    };
  }
  const dexNumbers = card.nationalPokedexNumbers || [];
  const baseNames = dexNumbers.map((num) => getBaseName(num, pokedex)).filter(Boolean);
  const type = card.types && card.types[0] ? card.types[0] : null;
  const isEx = subtypes.some((s) => s.toLowerCase() === "ex");
  const isTera = subtypes.some((s) => /tera/i.test(s));
  const isMega = subtypes.some((s) => s === "MEGA");
  const evolvesFrom = resolveToBaseName(card.evolvesFrom, baseNamesSet);
  const evolvesTo = Array.isArray(card.evolvesTo)
    ? card.evolvesTo.map((n) => resolveToBaseName(n, baseNamesSet)).filter(Boolean)
    : [];
  return { regulationMark, baseNames, type, isEx, isTera, isMega, evolvesFrom, evolvesTo, trainerType: null, isSpecialEnergy: false };
}

function buildEvolutionGraph(cards) {
  const neighbors = new Map();
  function addEdge(a, b) {
    if (!a || !b || a === b) return;
    if (!neighbors.has(a)) neighbors.set(a, new Set());
    if (!neighbors.has(b)) neighbors.set(b, new Set());
    neighbors.get(a).add(b);
    neighbors.get(b).add(a);
  }
  for (const card of cards) {
    const { baseNames, evolvesFrom, evolvesTo } = card._derived;
    // Only a card with one species says how that species evolves. A TAG TEAM
    // card such as Pikachu & Zekrom-GX lists its first Pokémon's evolutions
    // (Raichu), and linking every species on it would make Zekrom part of
    // Pikachu's line. The card still joins each partner's line through its
    // own species, so it's listed under Pikachu+ and Zekrom+ alike.
    const species = new Set(baseNames);
    if (species.size !== 1) continue;
    const [name] = species;
    if (evolvesFrom) addEdge(name, evolvesFrom);
    for (const to of evolvesTo) addEdge(name, to);
  }
  return neighbors;
}

function findEvolutionLines(evolutionGraph) {
  const lines = new Map();
  const visited = new Set();

  function bfs(start) {
    const component = new Set();
    const queue = [start];
    while (queue.length > 0) {
      const name = queue.shift();
      if (visited.has(name)) continue;
      visited.add(name);
      component.add(name);
      const adj = evolutionGraph.get(name);
      if (adj) {
        for (const n of adj) {
          if (!visited.has(n)) queue.push(n);
        }
      }
    }
    return Array.from(component).sort();
  }

  for (const name of evolutionGraph.keys()) {
    if (!visited.has(name)) {
      const lineArr = bfs(name);
      for (const n of lineArr) {
        lines.set(n, lineArr);
      }
    }
  }

  return lines;
}

function buildEvolutionDb(cards, evolutionLines) {
  const evolvesFrom = {};
  for (const card of cards) {
    const { baseNames, evolvesFrom: from } = card._derived;
    if (from) {
      for (const child of baseNames) {
        if (!evolvesFrom[child]) evolvesFrom[child] = [];
        if (!evolvesFrom[child].includes(from)) evolvesFrom[child].push(from);
      }
    }
  }
  const lines = {};
  for (const [name, line] of evolutionLines) {
    if (line.length > 1) lines[name] = line;
  }
  return { evolvesFrom, evolutionLines: lines };
}

function buildIndexes(cards, evolutionLines) {
  const indexes = {
    regulationMark: {},
    baseName: {},
    type: {},
    set: {},
    isEx: [],
    isTera: [],
    isMega: [],
    isSpecialEnergy: [],
    allTrainers: [],
    trainer: {},
  };

  for (const mark of REGULATION_ORDER) {
    indexes.regulationMark[mark] = [];
  }
  indexes.regulationMark["G and later"] = [];
  indexes.regulationMark["H and later"] = [];
  indexes.regulationMark["I and later"] = [];
  indexes.regulationMark["J and later"] = [];

  const baseNameToIds = new Map();
  for (const card of cards) {
    const id = card.id;
    const setId = id.lastIndexOf("-") > 0 ? id.substring(0, id.lastIndexOf("-")) : id;
    if (!indexes.set[setId]) indexes.set[setId] = [];
    indexes.set[setId].push(id);

    const { regulationMark, baseNames, type, isEx, isTera, isMega, isSpecialEnergy, trainerType } = card._derived;

    if (regulationMark && REGULATION_ORDER.includes(regulationMark)) {
      indexes.regulationMark[regulationMark].push(id);
      const idx = REGULATION_ORDER.indexOf(regulationMark);
      for (let i = 0; i <= idx; i++) {
        const label = REGULATION_ORDER[i] + " and later";
        indexes.regulationMark[label].push(id);
      }
    }

    for (const baseName of baseNames) {
      if (!baseNameToIds.has(baseName)) baseNameToIds.set(baseName, []);
      baseNameToIds.get(baseName).push(id);
    }

    if (type) {
      if (!indexes.type[type]) indexes.type[type] = [];
      indexes.type[type].push(id);
    }

    if (isEx) indexes.isEx.push(id);
    if (isTera) indexes.isTera.push(id);
    if (isMega) indexes.isMega.push(id);
    if (isSpecialEnergy) indexes.isSpecialEnergy.push(id);

    if (trainerType) {
      indexes.allTrainers.push(id);
      if (!indexes.trainer[trainerType]) indexes.trainer[trainerType] = [];
      indexes.trainer[trainerType].push(id);
    }
  }

  for (const [baseName, ids] of baseNameToIds) {
    indexes.baseName[baseName] = ids;
  }

  for (const [baseName, line] of evolutionLines) {
    if (line.length > 1) {
      const lineIds = new Set();
      for (const n of line) {
        const ids = baseNameToIds.get(n);
        if (ids) for (const id of ids) lineIds.add(id);
      }
      indexes.baseName[baseName + "+"] = Array.from(lineIds);
    }
  }

  return indexes;
}

function stripCard(card) {
  const dex = card.nationalPokedexNumbers && card.nationalPokedexNumbers[0];
  const number = card.number || null;
  const base = {
    id: card.id,
    name: card.name,
    images: card.images ? { large: card.images.large } : {},
    number,
  };
  if (card.supertype === "Trainer") {
    base.trainerType = card._derived.trainerType || null;
    base.regulationMark = card.regulationMark || null;
    return base;
  }
  if (card.supertype === "Energy") {
    base.regulationMark = card.regulationMark || null;
    return base;
  }
  base.regulationMark = card.regulationMark || null;
  base.nationalPokedexNumber = dex != null ? dex : null;
  return base;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatReleaseDisplay(releaseDate) {
  if (!releaseDate || typeof releaseDate !== "string") return null;
  const parts = releaseDate.split("/");
  if (parts.length >= 2) {
    const year = parts[0];
    const month = parseInt(parts[1], 10);
    if (month >= 1 && month <= 12) {
      return MONTH_NAMES[month - 1] + " " + year;
    }
  }
  return null;
}

function buildSetsDb(setList) {
  const sets = {};
  const list = Array.isArray(setList) ? setList : Object.values(setList);
  for (const s of list) {
    if (s && s.id) {
      const releaseDisplay = formatReleaseDisplay(s.releaseDate);
      sets[s.id] = {
        name: s.name || "",
        code: s.ptcgoCode || null,
        printedTotal: s.printedTotal || null,
        releaseDisplay: releaseDisplay || null,
      };
    }
  }
  return sets;
}

function main() {
  const setPath = getDataPath("sets", "en.json");
  if (!fs.existsSync(setPath)) {
    console.error("Set list not found at", setPath);
    console.error("Clone pokemon-tcg-data into data/tcg/pokemon-tcg-data or set POKEMON_TCG_DATA.");
    process.exit(1);
  }

  const setList = JSON.parse(fs.readFileSync(setPath, "utf8"));
  const setIds = getSetIds(setList);
  console.log("Found", setIds.length, "sets");

  const allCards = [];
  const cardsDir = getDataPath("cards", "en");
  for (const setId of setIds) {
    const cardPath = path.join(cardsDir, setId + ".json");
    if (!fs.existsSync(cardPath)) continue;
    try {
      const arr = JSON.parse(fs.readFileSync(cardPath, "utf8"));
      if (Array.isArray(arr)) {
        allCards.push(...arr);
      }
    } catch (err) {
      console.warn("Skip", setId, err.message);
    }
  }

  console.log("Loaded", allCards.length, "cards total");

  const baseNamesSet = new Set(Object.values(POKEDEX));
  const filteredCards = allCards.filter(isPokemonOrTrainer).map((card) => {
    card._derived = deriveFields(card, POKEDEX, baseNamesSet);
    return card;
  });

  const pokemonCards = filteredCards.filter((c) => c.supertype === "Pokémon");
  console.log("Pokemon cards:", pokemonCards.length, "Trainer cards:", filteredCards.length - pokemonCards.length);

  const evolutionGraph = buildEvolutionGraph(pokemonCards);
  const evolutionLines = findEvolutionLines(evolutionGraph);
  const evolutionDb = buildEvolutionDb(pokemonCards, evolutionLines);
  const indexes = buildIndexes(filteredCards, evolutionLines);
  const strippedCards = filteredCards.map(stripCard);
  const setsDb = buildSetsDb(setList);

  const list = Array.isArray(setList) ? setList : Object.values(setList);
  const setsWithDate = list.filter((s) => s && s.id && s.releaseDate).map((s) => ({ id: s.id, releaseDate: s.releaseDate }));
  setsWithDate.sort((a, b) => {
    const [yA, mA] = (a.releaseDate || "").split("/").map(Number);
    const [yB, mB] = (b.releaseDate || "").split("/").map(Number);
    return (yB - yA) * 12 + (mB - mA);
  });
  const allSetIds = Object.keys(indexes.set);
  const orderedSetIds = setsWithDate.map((s) => s.id);
  const rest = allSetIds.filter((id) => !orderedSetIds.includes(id)).sort();
  const mostRecentSetId = orderedSetIds[0] || rest[0];
  const manifest = {
    mostRecentSetId: mostRecentSetId || allSetIds[0],
    mostRecentRegulationMark: "J and later",
    setIds: [...orderedSetIds, ...rest],
  };

  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }
  const cardsOutDir = path.join(OUT_DIR, "cards");
  const indexesOutDir = path.join(OUT_DIR, "indexes");
  if (!fs.existsSync(cardsOutDir)) fs.mkdirSync(cardsOutDir, { recursive: true });
  if (!fs.existsSync(indexesOutDir)) fs.mkdirSync(indexesOutDir, { recursive: true });

  const cardsBySet = new Map();
  for (const c of strippedCards) {
    const setId = c.id.lastIndexOf("-") > 0 ? c.id.substring(0, c.id.lastIndexOf("-")) : c.id;
    if (!cardsBySet.has(setId)) cardsBySet.set(setId, []);
    cardsBySet.get(setId).push(c);
  }
  for (const [setId, arr] of cardsBySet) {
    fs.writeFileSync(path.join(cardsOutDir, setId + ".json"), JSON.stringify(arr, null, 0), "utf8");
  }

  fs.writeFileSync(path.join(indexesOutDir, "regulationMark.json"), JSON.stringify(indexes.regulationMark, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "baseName.json"), JSON.stringify(indexes.baseName, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "type.json"), JSON.stringify(indexes.type, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "set.json"), JSON.stringify(indexes.set, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "isEx.json"), JSON.stringify(indexes.isEx, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "isTera.json"), JSON.stringify(indexes.isTera, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "isMega.json"), JSON.stringify(indexes.isMega, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "isSpecialEnergy.json"), JSON.stringify(indexes.isSpecialEnergy, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "allTrainers.json"), JSON.stringify(indexes.allTrainers, null, 0), "utf8");
  fs.writeFileSync(path.join(indexesOutDir, "trainer.json"), JSON.stringify(indexes.trainer, null, 0), "utf8");

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 0), "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "sets.json"), JSON.stringify(setsDb, null, 0), "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "evolution.json"), JSON.stringify(evolutionDb, null, 0), "utf8");

  console.log("Wrote public/data/tcg/ (manifest, sets, evolution, cards/*.json, indexes/*.json)");
}

main();
