/**
 * Type Match (from poke-type-match): a helper for the party game where two
 * players each say a type, then race to name a Pokémon with exactly that
 * typing. Picking the same type twice means a pure single-type Pokémon.
 *
 * data/type-match/pokemon-data.json is built by scripts/type-match/build.js.
 *
 *   /type-match/fire/flying           the two picks ("any" for none yet)
 *   /type-match/fire/flying/results   with the list of matches open
 *   /type-match                       the last picks
 */
import "./type-match.css";
import data from "../../../data/type-match/pokemon-data.json";
import { TYPE_ORDER, typeStyle, typeIcon, ensureTypeIconSprite } from "../../shared/types.js";
import { esc } from "../../shared/util.js";

const MARKUP = `
<h1 class="visually-hidden">Type Match</h1>
<div class="app-shell">
  <section class="side side-left" data-side="left" aria-label="Player 1 type"></section>

  <div class="center-stage">
    <button class="match-button" type="button" disabled>
      <span class="match-count">–</span>
      <span class="match-label">Pick both types</span>
    </button>

    <div class="results-panel" hidden aria-live="polite">
      <header class="results-header">
        <h2 class="results-title"></h2>
        <button class="close-button" type="button" aria-label="Close results">✕</button>
      </header>
      <div class="results-body"></div>
    </div>
  </div>

  <section class="side side-right" data-side="right" aria-label="Player 2 type"></section>
</div>
<div class="results-backdrop" hidden></div>`;

// Pure single-type Pokémon get a bare-name key ("fire"); dual-types get a
// sorted, comma-joined key ("fire,flying"). Selecting the same type on both
// sides looks up the bare-name key, so it only matches Pokémon whose entire
// type set is that one type, never a dual-type that merely includes it.
const typeKeyFor = (types) => (types.length === 1 ? types[0] : types.slice().sort().join(","));
const POKEMON = data.pokemon.map((p) => ({ ...p, typeKey: typeKeyFor(p.types) }));

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

// Kept between visits, so switching tools and back keeps both picks.
const state = { left: null, right: null, resultsOpen: false };

const pick = (s) => (TYPE_ORDER.includes(s) ? s : null);
function fromPath(subpath) {
  const parts = subpath.split("/").filter(Boolean).map((p) => p.toLowerCase());
  if (!parts.length) return { ...state };
  const [left, right] = [pick(parts[0]), pick(parts[1])];
  return { left, right, resultsOpen: !!(left && right && parts[2] === "results") };
}
function pathFor({ left, right, resultsOpen }) {
  if (!left && !right) return "/type-match";
  return `/type-match/${left ?? "any"}/${right ?? "any"}${resultsOpen && left && right ? "/results" : ""}`;
}

export function mount(el, ctx) {
  let router = ctx;
  const go = (change) => router.navigate(pathFor({ ...state, ...change }), { scroll: false });
  ensureTypeIconSprite();
  el.innerHTML = MARKUP;
  const $ = (sel) => el.querySelector(sel);

  const getMatches = () => {
    if (!state.left || !state.right) return [];
    const targetKey = state.left === state.right ? state.left : [state.left, state.right].sort().join(",");
    return POKEMON.filter((p) => p.typeKey === targetKey);
  };

  const renderSides = () => {
    for (const side of ["left", "right"]) {
      $(`.side-${side}`).innerHTML =
        TYPE_ORDER.map((type) => {
          const selected = state[side] === type;
          return `<button type="button" class="type-button${selected ? " is-selected" : ""}" data-type="${type}" style="${typeStyle(type)}" aria-pressed="${selected}">
            ${typeIcon(type)}<span class="type-label">${capitalize(type)}</span></button>`;
        }).join("") +
        `<button type="button" class="random-button"><span class="random-icon" aria-hidden="true">🎲</span><span class="type-label">Random</span></button>`;
    }
  };

  const renderMatchButton = () => {
    const button = $(".match-button");
    const count = $(".match-count");
    const label = $(".match-label");
    if (!state.left || !state.right) {
      button.disabled = true;
      count.textContent = "–";
      label.textContent = "Pick both types";
      return;
    }
    const matches = getMatches();
    button.disabled = false;
    count.textContent = String(matches.length);
    label.textContent = matches.length === 1 ? "match" : "matches";
  };

  const pokemonCard = (p) => `
    <article class="pokemon-card">
      <img src="${esc(p.sprite)}" alt="" loading="lazy" />
      <div class="pokemon-info">
        <strong>${esc(p.name)}</strong>
        <div class="pokemon-types">${p.types.map((t) => `<span class="type-chip" style="${typeStyle(t)}" title="${capitalize(t)}">${typeIcon(t)}</span>`).join("")}</div>
      </div>
    </article>`;

  const syncResultsVisibility = () => {
    $(".results-panel").hidden = !state.resultsOpen;
    el.querySelector(".results-backdrop").hidden = !state.resultsOpen;
  };

  const renderResults = () => {
    if (!state.left || !state.right) return;
    const matches = getMatches();
    const [l, r] = [capitalize(state.left), capitalize(state.right)];
    $(".results-title").textContent = state.left === state.right ? `Pure ${l}` : `${l} + ${r}`;
    $(".results-body").innerHTML = matches.length
      ? `<div class="results-grid">${matches.map(pokemonCard).join("")}</div>`
      : `<p class="empty-state">No Pokémon match that combination.</p>`;
    syncResultsVisibility();
  };

  const openResults = () => state.left && state.right && go({ resultsOpen: true });
  const closeResults = () => go({ resultsOpen: false });
  // A new pick closes the results: they were for the old pairing.
  const select = (side, type) => go({ [side]: type, resultsOpen: false });

  /** Show the picks in a subpath. Called on mount and on every URL change. */
  const show = (subpath) => {
    Object.assign(state, fromPath(subpath));
    const canonical = pathFor(state);
    if (canonical !== location.pathname) router.replaceUrl(canonical);
    renderSides();
    renderMatchButton();
    if (state.resultsOpen) renderResults();
    else syncResultsVisibility();
  };

  el.addEventListener("click", (e) => {
    const sideEl = e.target.closest(".side");
    if (sideEl) {
      const side = sideEl.dataset.side;
      const typeButton = e.target.closest(".type-button");
      if (typeButton) select(side, typeButton.dataset.type);
      else if (e.target.closest(".random-button")) select(side, TYPE_ORDER[Math.floor(Math.random() * TYPE_ORDER.length)]);
      return;
    }
    if (e.target.closest(".match-button")) openResults();
    else if (e.target.closest(".close-button, .results-backdrop")) closeResults();
  });
  const onKey = (e) => {
    if (e.key === "Escape" && state.resultsOpen) closeResults();
  };
  document.addEventListener("keydown", onKey);

  show(ctx.subpath);

  return {
    update(subpath, nextCtx) {
      router = nextCtx;
      show(subpath);
    },
    unmount: () => document.removeEventListener("keydown", onKey),
  };
}
