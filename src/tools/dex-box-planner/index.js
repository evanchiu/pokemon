/**
 * Dex Box Planner (from local-dex): a Living Dex box planner for every mainline game.
 * Game data is built by scripts/dex-box-planner/build-data.js; sprites are
 * downloaded into /img/sprites/ by scripts/fetch-assets.js.
 *
 * The game and filters live in the path:
 *
 *   /dex-box-planner/x-y                                every Pokédex, no filters
 *   /dex-box-planner/x-y/dex/kalos-central,kalos-coastal  only these Pokédexes
 *   /dex-box-planner/x-y/only/exclusive,one-time,unobtainable/new
 *   /dex-box-planner                                    the last game and filters used
 */
import "./dex-box-planner.css";
import index from "../../../data/dex-box-planner/games.json";

// Each game's dex is its own chunk, loaded when the game is picked.
const loaders = import.meta.glob("../../../data/dex-box-planner/dex/*.json", { import: "default" });
const loadDex = (id) => loaders[`../../../data/dex-box-planner/dex/${id}.json`]();

const MARKUP = `
<header class="hero">
  <div class="hero-inner">
    <div class="pokeball-icon" aria-hidden="true"><div class="pokeball-band"></div></div>
    <h1>DEX BOX<br><span>PLANNER</span></h1>
    <p class="subtitle" id="subtitle"></p>
    <dl class="stats" id="stats"></dl>
  </div>
</header>

<nav class="toolbar" aria-label="Game, search and jump to box">
  <div class="game-picker">
    <label for="game">Game</label>
    <select id="game"></select>
  </div>
  <div class="search">
    <label for="search" class="visually-hidden">Search by name or number</label>
    <input id="search" type="search" placeholder="Search name or number…" autocomplete="off" spellcheck="false">
    <span class="search-status" id="search-status" aria-live="polite"></span>
  </div>
  <div class="box-nav" id="box-nav"></div>
</nav>

<main>
  <section class="panel">
    <div class="panel-col">
      <div class="col-label">Filter</div>
      <div id="filters"></div>
    </div>
    <div class="panel-col legend">
      <div class="col-label">Legend</div>
      <ul id="legend"></ul>
    </div>
  </section>
  <div class="boxes" id="boxes"></div>
</main>`;

const GAMES = new Map(index.games.map((g) => [g.id, g]));
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
const FILTER_KEY = "dex-box-planner:filters";
const GAME_KEY = "dex-box-planner:game";
const ONLY = ["exclusive", "oneTime", "unobtainable"];

const natNo = (n) => String(n).padStart(4, "0");
const regNo = (n) => String(n).padStart(3, "0");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let root = null; // the mounted tool element
let router = null; // router context: { navigate, replaceUrl, ... }
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const listJoin = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} & ${items.at(-1)}`);

// ── State ────────────────────────────────────────────────────────────────────

const state = {
  game: null, // entry from games.json
  entries: [],
  byNo: new Map(),
  regions: new Set(), // dex ids shown
  only: new Set(), // exclusive | oneTime | unobtainable
  newOnly: false, // only species that debuted in this game
};

function savedGame() {
  const saved = localStorage.getItem(GAME_KEY);
  return GAMES.has(saved) ? saved : index.default;
}

/** Filters persist across games, except the Pokédex chips, which belong to one game. */
function savedFilters(game) {
  try {
    const s = JSON.parse(localStorage.getItem(FILTER_KEY)) ?? {};
    const dexIds = game.dexes.map((d) => d.id);
    const regions = s.game === game.id ? (s.regions ?? []).filter((r) => dexIds.includes(r)) : dexIds;
    return {
      regions: new Set(regions.length ? regions : dexIds),
      only: new Set((s.only ?? []).filter((o) => ONLY.includes(o))),
      newOnly: !!s.newOnly,
    };
  } catch {
    return { regions: new Set(game.dexes.map((d) => d.id)), only: new Set(), newOnly: false };
  }
}

function saveFilters() {
  localStorage.setItem(FILTER_KEY, JSON.stringify({
    game: state.game.id, regions: [...state.regions], only: [...state.only], newOnly: state.newOnly,
  }));
}

// ── URL ⇄ state ──────────────────────────────────────────────────────────────

const ONLY_SLUGS = { exclusive: "exclusive", oneTime: "one-time", unobtainable: "unobtainable" };
const ONLY_FROM_SLUG = Object.fromEntries(Object.entries(ONLY_SLUGS).map(([k, v]) => [v, k]));

/** A subpath as { game, regions, only, newOnly }; a bare /dex-box-planner brings back the last ones used. */
function fromPath(subpath) {
  const [gameId, ...rest] = subpath.split("/").filter(Boolean).map((p) => decodeURIComponent(p).toLowerCase());
  if (!gameId) {
    const game = GAMES.get(savedGame());
    return { game, ...savedFilters(game) };
  }
  const game = GAMES.get(gameId) ?? GAMES.get(index.default);
  const dexIds = game.dexes.map((d) => d.id);
  const f = { game, regions: new Set(dexIds), only: new Set(), newOnly: false };
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "new") f.newOnly = true;
    else if (rest[i] === "dex" && i + 1 < rest.length) f.regions = new Set(rest[++i].split(",").filter((r) => dexIds.includes(r)));
    else if (rest[i] === "only" && i + 1 < rest.length) f.only = new Set(rest[++i].split(",").map((o) => ONLY_FROM_SLUG[o]).filter(Boolean));
  }
  return f;
}

function pathFor({ game, regions, only, newOnly }) {
  const parts = ["/dex-box-planner", game.id];
  if (regions.size < game.dexes.length) parts.push("dex", game.dexes.filter((d) => regions.has(d.id)).map((d) => d.id).join(",") || "none");
  if (only.size) parts.push("only", ONLY.filter((o) => only.has(o)).map((o) => ONLY_SLUGS[o]).join(","));
  if (newOnly) parts.push("new");
  return parts.join("/");
}

/** Go to the URL for a change to the game or filters; the router then calls show(). */
function go(change) {
  router.navigate(pathFor({ game: state.game, regions: state.regions, only: state.only, newOnly: state.newOnly, ...change }), { scroll: false });
}

// ── Game helpers ─────────────────────────────────────────────────────────────

const dexIndex = (id) => state.game.dexes.findIndex((d) => d.id === id);
const dexOf = (id) => state.game.dexes.find((d) => d.id === id);
const versionIndex = (id) => state.game.versions.findIndex((v) => v.id === id);
const boxName = (no) => state.game.boxes.single ?? `${state.game.boxes.label ?? "Box"} ${no}`;
const has = (fn) => state.entries.some(fn);

function versionFlag(v, i, extra = "") {
  return `<span class="flag flag-tr v-${i}${v.short.length > 1 ? " wide" : ""}${extra}">${esc(v.short)}</span>`;
}
const ONE_TIME_FLAG = `<span class="flag flag-tl flag-once">1×</span>`;
const TRADE_FLAG = `<span class="flag flag-tl flag-trade">⇄</span>`;

// ── Rendering ────────────────────────────────────────────────────────────────

function renderPicker() {
  const byGen = new Map();
  for (const g of index.games) byGen.set(g.gen, [...(byGen.get(g.gen) ?? []), g]);
  $("#game").innerHTML = [...byGen]
    .map(([gen, games]) => `<optgroup label="Generation ${ROMAN[gen]}">${games
      .map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}</optgroup>`)
    .join("");
}

function renderChrome() {
  const g = state.game;
  document.title = `${g.name} · Dex Box Planner · pokemon.evanchiu.com`;
  $("#game").value = g.id;
  $("#subtitle").textContent = `${g.name} · ${listJoin(g.dexes.map((d) => d.label))}`;

  g.versions.forEach((v, i) => { root.style.setProperty(`--v${i}`, v.color); root.style.setProperty(`--v${i}-ink`, v.ink); });
  $("#boxes").style.setProperty("--cols", g.boxes.cols);
  $("#boxes").classList.toggle("single", !!g.boxes.single);

  const first = state.entries[0];
  const firstDex = dexOf(first.primaryDex);
  $("#search").placeholder = `Search name, #${first.nationalNo}, ${g.dexes.map((d) => `${d.letter}1`).join(", ")}…`;

  // Filters: only the controls that do something in this game.
  const groups = [];
  if (g.dexes.length > 1) {
    groups.push(`<div class="control-group" role="group" aria-label="Pokédex">
      <span class="control-name">Pokédex</span>
      ${g.dexes.map((d, i) => `<button type="button" class="chip" data-region="${d.id}"><span class="dex-letter d-${i}">${esc(d.letter)}</span>${esc(d.label)}</button>`).join("")}
    </div>`);
  }
  const only = [];
  if (g.versions.length > 1 && has((e) => e.versionExclusive)) {
    only.push(`<button type="button" class="chip" data-only="exclusive">${g.versions.map((v, i) => versionFlag(v, i)).join("")}Exclusives</button>`);
  }
  if (has((e) => e.oneTime)) only.push(`<button type="button" class="chip" data-only="oneTime">${ONE_TIME_FLAG}One-time</button>`);
  if (has((e) => e.unobtainable)) only.push(`<button type="button" class="chip" data-only="unobtainable">${TRADE_FLAG}Not in game</button>`);
  if (only.length) {
    groups.push(`<div class="control-group" role="group" aria-label="Only show"><span class="control-name">Only</span>${only.join("")}</div>`);
  }
  if (g.debutCount) {
    groups.push(`<div class="control-group" role="group" aria-label="Debut">
      <span class="control-name">Debut</span>
      <button type="button" class="chip" data-new><span class="gen-badge">${ROMAN[g.gen]}</span>New in ${esc(g.name)}</button>
    </div>`);
  }
  $("#filters").innerHTML = groups.join("") || `<p class="control-name">No filters for this game</p>`;

  // Legend
  const dexLetters = g.dexes.map((d, i) => `<span class="dex-letter d-${i}">${esc(d.letter)}</span> ${esc(d.label)}`);
  const items = [
    `<li><span class="legend-nums"><span>#${natNo(first.nationalNo)}</span><span><span class="dex-letter d-0">${esc(firstDex.letter)}</span> ${regNo(first.dexNos[first.primaryDex])}</span></span><span class="legend-text">National number, then the number in ${g.dexes.length > 1 ? `its primary Pokédex: ${listJoin(dexLetters)}. Hover for the others.` : `the ${dexLetters[0]} Pokédex.`}</span></li>`,
  ];
  if (g.versions.length > 1 && has((e) => e.versionExclusive)) {
    items.push(`<li>${g.versions.map((v, i) => versionFlag(v, i)).join("")}<span class="legend-text">${g.versions.map((v) => `${esc(v.name)}-only`).join(" or ")}</span></li>`);
  }
  if (has((e) => e.oneTime)) items.push(`<li>${ONE_TIME_FLAG}<span class="legend-text">One-time encounter or gift; can't be bred or caught again</span></li>`);
  if (has((e) => e.unobtainable)) items.push(`<li>${TRADE_FLAG}<span class="legend-text">Not obtainable in this game: trade it in, or event only</span></li>`);
  $("#legend").innerHTML = items.join("");
}

function tooltip(e) {
  const g = state.game;
  const nums = g.dexes.map((d) => `${d.label} ${e.dexNos[d.id] != null ? `#${regNo(e.dexNos[d.id])}` : "—"}`).join(" · ");
  const lines = [`${e.name} #${natNo(e.nationalNo)}`, nums, `${boxName(e.box)}, slot ${e.slot}`];
  if (e.versionExclusive) lines.push(`${g.versions[versionIndex(e.versionExclusive)].name}-only`);
  if (e.oneTime) lines.push("One-time: can't be bred or caught again");
  if (e.unobtainable) lines.push(e.note ? "Not obtainable in this game" : "Not obtainable in this game: trade it in from another game");
  if (e.note) lines.push(e.note);
  if (e.verify) lines.push("Not yet confirmed from a source");
  return lines.join("\n");
}

function slotHtml(e) {
  const d = dexOf(e.primaryDex);
  const tip = tooltip(e);
  const vi = versionIndex(e.versionExclusive);
  return `<div class="slot d-${dexIndex(e.primaryDex)}" role="listitem" id="dex-${e.nationalNo}" data-no="${e.nationalNo}" title="${esc(tip)}" aria-label="${esc(tip.replaceAll("\n", ". "))}">
    ${vi >= 0 ? versionFlag(state.game.versions[vi], vi).replace('class="flag', 'aria-hidden="true" class="flag') : ""}
    ${e.oneTime ? ONE_TIME_FLAG.replace('class="flag', 'aria-hidden="true" class="flag') : ""}
    ${e.unobtainable ? TRADE_FLAG.replace('class="flag', 'aria-hidden="true" class="flag') : ""}
    <div class="sprite">
      <img src="/img/sprites/${e.nationalNo}.png" alt="" loading="lazy" width="96" height="96">
    </div>
    <div class="slot-name">${esc(e.name)}</div>
    <div class="slot-nums"><span class="nat">#${natNo(e.nationalNo)}</span><span class="reg"><abbr class="dex-letter" title="${esc(d.label)}">${esc(d.letter)}</abbr> ${regNo(e.dexNos[e.primaryDex])}</span></div>
  </div>`;
}

function renderBoxes() {
  const g = state.game;
  const boxes = new Map();
  for (const e of state.entries) {
    if (!boxes.has(e.box)) boxes.set(e.box, []);
    boxes.get(e.box).push(e);
  }
  $("#boxes").innerHTML = [...boxes]
    .map(([no, entries]) => {
      const range = `#${natNo(entries[0].nationalNo)} ${entries[0].name} – ${entries.at(-1).name}`;
      return `<section class="box" id="box-${no}" aria-labelledby="box-${no}-title">
        <div class="box-header">
          <h2 class="box-title" id="box-${no}-title">${esc(boxName(no))}</h2>
          <span class="box-meta">${entries.length}/${g.boxes.perBox} &middot; ${esc(range)}</span>
        </div>
        <div class="box-grid" role="list">${entries.map(slotHtml).join("")}</div>
      </section>`;
    })
    .join("");
  $("#box-nav").innerHTML = g.boxes.single ? "" : [...boxes.keys()].map((no) => `<a href="#box-${no}">${no}</a>`).join("");

  const count = (fn) => state.entries.filter(fn).length;
  const byDex = g.dexes.length > 1 ? ` (${g.dexes.map((d) => `${count((e) => e.primaryDex === d.id)} ${d.label}`).join(" + ")})` : "";
  const boxNos = [...boxes.keys()];
  const unit = (g.boxes.label ?? "box").toLowerCase();
  $("#stats").innerHTML = (g.boxes.single
    ? [[state.entries.length, `species${byDex}`], [g.boxes.perBox.toLocaleString(), "Pokémon Box capacity"]]
    : [
      [state.entries.length, `species${byDex}`],
      [boxes.size, `${unit}es`.replace("pasturees", "pastures")],
      [`${boxNos[0]}–${boxNos.at(-1)}`, `${unit} range`],
    ]).map(([v, k]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

  for (const img of $$(".sprite img")) {
    img.addEventListener("load", () => alignToBottom(img), { once: true });
    img.addEventListener("error", () => img.replaceWith(Object.assign(document.createElement("span"), { className: "fallback", textContent: "?" })), { once: true });
  }
}

/**
 * Sprites are all 96×96 canvases with the creature drawn at different heights.
 * Find the lowest visible pixel row and shift the image down so every creature
 * stands on the bottom of its slot.
 */
const canvas = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const offsets = new Map(); // sprite URL → translateY, so switching games doesn't redo the work
function alignToBottom(img) {
  const key = img.getAttribute("src");
  if (!offsets.has(key)) {
    let shift = null;
    try {
      const { naturalWidth: w, naturalHeight: h } = img;
      canvas.width = w; canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0);
      const alpha = ctx.getImageData(0, 0, w, h).data;
      let bottom = h - 1;
      rows: for (; bottom >= 0; bottom--) {
        for (let x = 0; x < w; x++) if (alpha[(bottom * w + x) * 4 + 3] > 16) break rows;
      }
      if (bottom >= 0) shift = `translateY(${((h - 1 - bottom) / h) * 100}%)`;
    } catch {
      // Cross-origin or file:// pages can't read pixels; leave the sprite where it is.
    }
    offsets.set(key, shift);
  }
  if (offsets.get(key)) img.style.transform = offsets.get(key);
  img.classList.add("ready");
}

// ── Filters ──────────────────────────────────────────────────────────────────

function matchesFilters(e) {
  if (!state.regions.has(e.primaryDex)) return false;
  if (state.newOnly && state.game.debutCount && !e.debut) return false; // games that debuted none ignore it
  const only = [...state.only].filter((o) => $(`[data-only="${o}"]`)); // ignore filters this game hides
  if (!only.length) return true;
  return (
    (only.includes("exclusive") && !!e.versionExclusive) ||
    (only.includes("oneTime") && e.oneTime) ||
    (only.includes("unobtainable") && e.unobtainable)
  );
}

function applyFilters() {
  for (const b of $$("[data-region]")) b.setAttribute("aria-pressed", state.regions.has(b.dataset.region));
  for (const b of $$("[data-only]")) b.setAttribute("aria-pressed", state.only.has(b.dataset.only));
  $("[data-new]")?.setAttribute("aria-pressed", state.newOnly);
  let shown = 0;
  for (const el of $$(".slot[data-no]")) {
    const ok = matchesFilters(state.byNo.get(Number(el.dataset.no)));
    el.classList.toggle("dim", !ok);
    shown += ok;
  }
  const filtering = state.regions.size < state.game.dexes.length
    || $$("[data-only][aria-pressed=true]").length
    || (state.newOnly && state.game.debutCount);
  $("#search-status").dataset.filter = filtering ? `${shown} shown` : "";
  updateStatus();
}

// ── Search ───────────────────────────────────────────────────────────────────

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const search = { hits: [], index: 0 };

function findHits(q) {
  const raw = q.trim().toLowerCase();
  if (!raw) return [];
  const { entries, game } = state;
  // Regional number: a Pokédex letter and a number, e.g. "P1", "k 045", "Co12"
  const reg = raw.match(/^([a-z]{1,2})\s*#?\s*(\d+)$/);
  const dex = reg && game.dexes.find((d) => d.letter.toLowerCase() === reg[1]);
  if (dex) return entries.filter((e) => e.dexNos[dex.id] === Number(reg[2]));
  // National number: "906", "#0906"
  const nat = raw.match(/^#?\s*(\d+)$/);
  if (nat) return entries.filter((e) => e.nationalNo === Number(nat[1]));
  // Name: exact matches first, then prefix, then substring.
  const n = norm(raw);
  if (!n) return [];
  const rank = (e) => {
    const name = norm(e.name);
    return name === n ? 0 : name.startsWith(n) ? 1 : name.includes(n) ? 2 : 3;
  };
  return entries
    .map((e) => [rank(e), e])
    .filter(([r]) => r < 3)
    .sort((a, b) => a[0] - b[0])
    .map(([, e]) => e);
}

function runSearch({ scroll = true } = {}) {
  for (const el of $$(".slot.hit")) el.classList.remove("hit", "current");
  search.hits = findHits($("#search").value);
  search.index = 0;
  for (const e of search.hits) root.querySelector(`#dex-${e.nationalNo}`)?.classList.add("hit");
  focusHit({ scroll });
}

function focusHit({ scroll = true } = {}) {
  for (const el of $$(".slot.current")) el.classList.remove("current");
  const e = search.hits[search.index];
  updateStatus();
  if (!e) return;
  const el = root.querySelector(`#dex-${e.nationalNo}`);
  el.classList.add("current");
  if (scroll) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
}

function updateStatus() {
  const status = $("#search-status");
  const q = $("#search").value.trim();
  const { hits, index } = search;
  let text = "";
  if (q) {
    const e = hits[index];
    text = hits.length
      ? `${hits.length > 1 ? `${index + 1}/${hits.length} · ` : ""}${boxName(e.box)}, slot ${e.slot}`
      : `Not in ${state.game.name}`;
  }
  status.textContent = [text, status.dataset.filter].filter(Boolean).join(" · ");
}

// ── Showing a game ───────────────────────────────────────────────────────────

let loading = 0;
let searchTimer;
/** Show the game and filters in a subpath. Called on mount and on every URL change. */
async function show(subpath) {
  const token = ++loading;
  const { game, ...filters } = fromPath(subpath);
  const canonical = pathFor({ game, ...filters });
  if (canonical !== location.pathname) router.replaceUrl(canonical + location.hash);

  if (state.game === game && $(".slot")) {
    // Same game: only the filters changed.
    Object.assign(state, filters);
    saveFilters();
    applyFilters();
    return;
  }

  const dex = await loadDex(game.id);
  if (token !== loading || !root?.isConnected) return; // a later pick won, or the tool was closed

  Object.assign(state, { game, entries: dex.entries, byNo: new Map(dex.entries.map((e) => [e.nationalNo, e])) }, filters);
  localStorage.setItem(GAME_KEY, game.id);
  saveFilters();

  renderChrome();
  renderBoxes();
  bindFilterChips();
  applyFilters();
  if ($("#search").value.trim()) runSearch({ scroll: false });
}

// ── Events ───────────────────────────────────────────────────────────────────

const toggled = (set, value) => {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
};
function bindFilterChips() {
  for (const b of $$("[data-region]")) {
    b.addEventListener("click", () => go({ regions: toggled(state.regions, b.dataset.region) }));
  }
  for (const b of $$("[data-only]")) {
    b.addEventListener("click", () => go({ only: toggled(state.only, b.dataset.only) }));
  }
  $("[data-new]")?.addEventListener("click", () => go({ newOnly: !state.newOnly }));
}

export function mount(el, context) {
  root = el;
  router = context;
  root.innerHTML = MARKUP;
  search.hits = [];
  search.index = 0;

  // A new game keeps the Only and Debut filters, and shows all of its Pokédexes.
  $("#game").addEventListener("change", (ev) => {
    const game = GAMES.get(ev.target.value);
    go({ game, regions: new Set(game.dexes.map((d) => d.id)) });
  });

  $("#search").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 150);
  });
  $("#search").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || !search.hits.length) return;
    ev.preventDefault();
    const step = ev.shiftKey ? -1 : 1;
    search.index = (search.index + step + search.hits.length) % search.hits.length;
    focusHit();
  });

  renderPicker();
  state.game = null; // draw the boxes afresh
  show(context.subpath);

  return {
    update(subpath, nextContext) {
      router = nextContext;
      show(subpath);
    },
    unmount() {
      clearTimeout(searchTimer);
      loading++; // drop any game still loading
      root = null;
    },
  };
}
