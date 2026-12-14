/**
 * TCG Browse (from poke.roxtar.co): browse Pokémon TCG cards by regulation
 * mark, set, evolution line, type and trainer kind.
 *
 * Every filter lives in the path, as name/value pairs and bare flags, so a
 * view can be shared and Back undoes a change:
 *
 *   /tcg-browse/reg/h-and-later/set/sv10/pokemon/pikachu+/type/lightning/ex/sort/dex
 *   /tcg-browse/all            no filters at all, sorted by card number
 *   /tcg-browse                the last filters used, or regulation mark H and
 *                              later in the newest set
 *
 * Card data lives in public/data/tcg/ (see src/shared/tcg.js).
 */
import "./tcg-browse.css";
import { esc } from "../../shared/util.js";
import { DATA, tcg, loadCore, loadCardSet, loadAllSets, setIdOf, cardHtml } from "../../shared/tcg.js";

const BASE = "/tcg-browse";

const MARKUP = `
<div class="cv-bar">
  <h1 class="cv-title">TCG Browse</h1>
  <p class="cv-count" id="count">—</p>
  <span class="cv-spacer"></span>
  <button id="filterToggle" class="icon-btn" aria-label="Filters and sort" aria-expanded="false" aria-controls="filterPanel">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
      <line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>
      <circle cx="9" cy="6" r="2.5" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2.5" fill="currentColor" stroke="none"/><circle cx="11" cy="18" r="2.5" fill="currentColor" stroke="none"/>
    </svg>
    <span class="filter-label">Filters</span>
  </button>
</div>

<div id="filterPanel" class="filter-panel" hidden>
  <div class="filter-row">
    <label>Regulation mark
      <select id="regulationMark">
        <option value="">Any</option>
        <option value="G and later">G and later</option>
        <option value="H and later">H and later</option>
        <option value="I and later">I and later</option>
        <option value="J and later">J and later</option>
      </select>
    </label>
    <label>Set
      <select id="set"><option value="">Any</option></select>
    </label>
  </div>
  <div class="filter-row">
    <label>Pokémon
      <select id="baseName"><option value="">Any</option></select>
    </label>
    <label>Type
      <select id="type"><option value="">Any</option></select>
    </label>
    <label class="checkbox"><input type="checkbox" id="isEx" /> ex</label>
    <label class="checkbox"><input type="checkbox" id="isTera" /> Tera</label>
    <label class="checkbox"><input type="checkbox" id="isMega" /> Mega</label>
  </div>
  <div class="filter-row">
    <label>Special
      <select id="special">
        <option value="">Any</option>
        <option value="trainer">trainer</option>
        <option value="supporter">supporter</option>
        <option value="stadium">stadium</option>
        <option value="item">item</option>
        <option value="pokemon_tool">pokemon tool</option>
        <option value="special_energy">special energy</option>
      </select>
    </label>
    <label>Sort by
      <select id="sort">
        <option value="number">Card number</option>
        <option value="dex">National Dex number</option>
      </select>
    </label>
  </div>
</div>
<div class="tcg-grid" id="cardGrid"></div>`;

let root = null;
let router = null;
const $ = (id) => root.querySelector(`#${id}`);

// ── Card data (kept for the whole visit) ──────────────────────────────────────

const data = { indexes: null, ready: null };
// The last filters used, so opening /tcg-browse from the switcher brings them back.
let savedFilters = null;
let filtersOpen = false;

function loadData() {
  return (data.ready ??= (async () => {
    const getJson = async (path, fallback) => {
      const res = await fetch(`${DATA}/${path}`);
      return res.ok ? res.json() : fallback;
    };
    await loadCore();
    const [regulationMark, baseName, type, set, isEx, isTera, isMega, isSpecialEnergy, allTrainers, trainer] =
      await Promise.all([
        getJson("indexes/regulationMark.json", {}),
        getJson("indexes/baseName.json", {}),
        getJson("indexes/type.json", {}),
        getJson("indexes/set.json", {}),
        getJson("indexes/isEx.json", []),
        getJson("indexes/isTera.json", []),
        getJson("indexes/isMega.json", []),
        getJson("indexes/isSpecialEnergy.json", []),
        getJson("indexes/allTrainers.json", []),
        getJson("indexes/trainer.json", {}),
      ]);
    data.indexes = { regulationMark, baseName, type, set, isEx, isTera, isMega, isSpecialEnergy, allTrainers, trainer };
    await loadCardSet(tcg.manifest.mostRecentSetId || tcg.manifest.setIds?.[0]);
  })().catch((err) => {
    data.ready = null; // let a later visit retry
    throw err;
  }));
}

let remainingStarted = false;
function loadRemainingSets() {
  if (remainingStarted || !tcg.manifest?.setIds) return;
  remainingStarted = true;
  loadAllSets().then(() => root && renderCards());
}

// ── Filters ──────────────────────────────────────────────────────────────────

function intersect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const out = new Set();
  for (const id of a) if (b.has(id)) out.add(id);
  return out;
}

function applyIndexFilter(ids, indexMap, key) {
  if (!key) return ids;
  if (indexMap && indexMap[key]) return intersect(ids, new Set(indexMap[key]));
  return new Set();
}

const listFilter = (ids, list) => (list && list.length ? intersect(ids, new Set(list)) : new Set());

function getFilteredIds(f) {
  const { indexes } = data;
  const { cardsById } = tcg;
  let ids = new Set(Object.keys(cardsById));
  ids = applyIndexFilter(ids, indexes.regulationMark, f.regulationMark);
  ids = applyIndexFilter(ids, indexes.set, f.set);

  if (f.special) {
    if (!f.regulationMark) ids = applyIndexFilter(ids, indexes.regulationMark, "G and later");
    if (f.special === "trainer") ids = listFilter(ids, indexes.allTrainers);
    else if (f.special === "supporter") ids = applyIndexFilter(ids, indexes.trainer, "Supporter");
    else if (f.special === "stadium") ids = applyIndexFilter(ids, indexes.trainer, "Stadium");
    else if (f.special === "item") ids = applyIndexFilter(ids, indexes.trainer, "Item");
    else if (f.special === "pokemon_tool") ids = applyIndexFilter(ids, indexes.trainer, "Pokémon Tool");
    else if (f.special === "special_energy") ids = listFilter(ids, indexes.isSpecialEnergy);
  } else {
    ids = applyIndexFilter(ids, indexes.baseName, f.baseName);
    ids = applyIndexFilter(ids, indexes.type, f.type);
    if (f.isEx) ids = listFilter(ids, indexes.isEx);
    if (f.isTera) ids = listFilter(ids, indexes.isTera);
    if (f.isMega) ids = listFilter(ids, indexes.isMega);
  }
  return ids;
}

const byName = (a, b) => (a.name || "").localeCompare(b.name || "");
const SORTS = {
  // National Dex number; trainers and energy (no number) after, by name.
  dex(a, b) {
    if (a.nationalPokedexNumber != null && b.nationalPokedexNumber != null) return a.nationalPokedexNumber - b.nationalPokedexNumber || byName(a, b);
    if (a.nationalPokedexNumber != null) return -1;
    if (b.nationalPokedexNumber != null) return 1;
    return byName(a, b);
  },
  // Card number within its set, newest set first ("TG01" and "123a" sort sensibly).
  number(a, b) {
    const order = tcg.setOrder;
    return (order.get(setIdOf(a.id)) ?? 1e9) - (order.get(setIdOf(b.id)) ?? 1e9)
      || (a.number || "").localeCompare(b.number || "", undefined, { numeric: true });
  },
};

function renderCards() {
  if (!data.indexes || !current) return;
  const ids = getFilteredIds(current);
  $("count").textContent = `${ids.size.toLocaleString()} card${ids.size !== 1 ? "s" : ""}`;

  const cards = [...ids].map((id) => tcg.cardsById[id]).filter(Boolean);
  cards.sort(SORTS[current.sort] ?? SORTS.number);
  $("cardGrid").innerHTML = cards.map((c) => cardHtml(c)).join("");
}

function populateOptions() {
  const { indexes } = data;
  const { manifest, sets } = tcg;
  $("set").innerHTML = `<option value="">Any</option>` + (manifest.setIds || []).map((id) => {
    const info = sets[id];
    const label = info ? (info.releaseDisplay ? `${info.name} (${info.releaseDisplay})` : info.name) : id;
    return `<option value="${esc(id)}">${esc(label)}</option>`;
  }).join("");

  // "Name+" (the whole evolution line) sorts right after "Name".
  const baseNames = Object.keys(indexes.baseName || {}).filter((k) => k !== "N/A").sort((a, b) => {
    if (a === `${b}+`) return 1;
    if (b === `${a}+`) return -1;
    return a.localeCompare(b);
  });
  $("baseName").innerHTML = `<option value="">Any</option>` +
    baseNames.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");

  $("type").innerHTML = `<option value="">Any</option>` +
    Object.keys(indexes.type || {}).sort().map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
}

// ── Filters ⇄ URL ────────────────────────────────────────────────────────────

const SELECTS = { reg: "regulationMark", set: "set", pokemon: "baseName", type: "type", special: "special", sort: "sort" };
const FLAGS = { ex: "isEx", tera: "isTera", mega: "isMega" };
const EMPTY = { regulationMark: "", set: "", baseName: "", type: "", special: "", sort: "number", isEx: false, isTera: false, isMega: false };

/** A value as a path segment: "H and later" → "h-and-later", "Farfetch'd+" → "farfetchd+", "Nidoran♀" → "nidoran-f". */
const slug = (value) => value
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/♂/g, "-m").replace(/♀/g, "-f")
  .toLowerCase().replace(/[.'’:]/g, "").replace(/[^a-z0-9+]+/g, "-").replace(/^-+|-+$/g, "");

/** The select option whose value slugs to `s`, or "" if there is none. */
function optionFor(selectId, s) {
  for (const o of $(selectId).options) if (o.value && slug(o.value) === s) return o.value;
  return "";
}

function filtersFromPath(subpath) {
  const parts = subpath.split("/").filter(Boolean).map((p) => decodeURIComponent(p).toLowerCase());
  if (!parts.length) return savedFilters ?? defaultFilters();
  const f = { ...EMPTY };
  for (let i = 0; i < parts.length; i++) {
    if (FLAGS[parts[i]]) f[FLAGS[parts[i]]] = true;
    else if (SELECTS[parts[i]] && i + 1 < parts.length) {
      const id = SELECTS[parts[i]];
      f[id] = optionFor(id, parts[++i]) || EMPTY[id];
    }
    // anything else ("all", or a typo) is ignored
  }
  return normalize(f);
}

/** Special (trainers, energy) and the Pokémon filters exclude each other; Special wins. */
function normalize(f) {
  return f.special ? { ...f, baseName: "", type: "", isEx: false, isTera: false, isMega: false } : f;
}

function pathFor(f) {
  const value = (key, id) => (f[id] && f[id] !== EMPTY[id] ? [key, slug(f[id])] : []);
  const flag = (key, id) => (f[id] ? [key] : []);
  const parts = [
    ...value("reg", "regulationMark"), ...value("set", "set"),
    ...value("pokemon", "baseName"), ...value("type", "type"),
    ...flag("ex", "isEx"), ...flag("tera", "isTera"), ...flag("mega", "isMega"),
    ...value("special", "special"), ...value("sort", "sort"),
  ];
  return `${BASE}/${parts.join("/") || "all"}`;
}

function defaultFilters() {
  return {
    ...EMPTY,
    set: tcg.manifest.mostRecentSetId || "",
    regulationMark: "H and later",
  };
}

function readFilters() {
  return Object.fromEntries(Object.keys(EMPTY).map((id) => [id, $(id).type === "checkbox" ? $(id).checked : $(id).value]));
}
function writeFilters(f) {
  for (const id of Object.keys(EMPTY)) {
    if ($(id).type === "checkbox") $(id).checked = !!f[id];
    else $(id).value = f[id] ?? "";
  }
}

let current = null; // the filters on screen
let pendingPath = ""; // the subpath to show once the data has loaded

/** Show the filters in a subpath. Called on mount, and by the router on every URL change. */
function show(subpath) {
  pendingPath = subpath;
  if (!data.indexes) return; // loadData() calls back once ready
  const f = filtersFromPath(subpath);
  current = savedFilters = f;
  writeFilters(f);
  const canonical = pathFor(f);
  if (canonical !== location.pathname) router.replaceUrl(canonical);
  renderCards();
  if (f.set) loadCardSet(f.set).then(() => root && current === f && renderCards());
}

/** A control changed: clear whatever it excludes, then go to the new URL. */
function onChange(e) {
  const id = e.target.id;
  const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  let f = readFilters();
  if (id === "special" && value) f = normalize(f);
  else if (["baseName", "type", "isEx", "isTera", "isMega"].includes(id) && value) f.special = "";
  router.navigate(pathFor(f), { scroll: false });
}

// ── Mount ────────────────────────────────────────────────────────────────────

export function mount(el, ctx) {
  root = el;
  router = ctx;
  root.innerHTML = MARKUP;

  const panel = $("filterPanel");
  const toggle = $("filterToggle");
  const setOpen = (open) => {
    filtersOpen = open;
    panel.hidden = !open;
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
  };
  setOpen(filtersOpen);
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  panel.addEventListener("change", onChange);

  pendingPath = ctx.subpath;
  loadData().then(() => {
    if (!root) return;
    populateOptions();
    show(pendingPath);
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 100));
    idle(loadRemainingSets, { timeout: 2000 });
  }).catch((err) => {
    if (!root) return;
    $("count").textContent = `Load error: ${err.message}`;
    $("cardGrid").innerHTML = `<p class="load-error">Card data is missing. Run <code>yarn data:tcg</code> to generate <code>public/data/tcg/</code>.</p>`;
  });

  return {
    update: (subpath, nextCtx) => {
      router = nextCtx;
      show(subpath);
    },
    unmount() {
      root = null;
      current = null;
    },
  };
}
