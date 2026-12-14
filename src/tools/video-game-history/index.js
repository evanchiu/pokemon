/**
 * Video Game History (from poke-regions): every mainline game, grouped three ways.
 *
 *   /video-game-history/region       by region, with each region's starters, legendaries
 *                       and mythicals (#kanto jumps to a region)
 *   /video-game-history/generation   by generation (#gen-3)
 *   /video-game-history/console      by console, including re-releases (#game-boy)
 *   /video-game-history              the last view used
 *
 * The games and regions are in data.js; images are downloaded by
 * scripts/fetch-assets.js.
 */
import "./video-game-history.css";
import { REGIONS, GAMES, CONSOLES } from "./data.js";
import { esc } from "../../shared/util.js";

const BASE = "/video-game-history";
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const REGION = new Map(REGIONS.map((r) => [r.id, r]));
const CONSOLE = new Map(CONSOLES.map((c) => [c.id, c]));

const monthYear = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const year = (ym) => Number(ym.slice(0, 4));
const yearRange = (entries) => {
  const years = entries.map((e) => year(e.released));
  const [lo, hi] = [Math.min(...years), Math.max(...years)];
  return lo === hi ? `${lo}` : `${lo}–${hi}`;
};
const listJoin = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} & ${items.at(-1)}`);
const byRelease = (a, b) => a.released.localeCompare(b.released); // stable, so ties keep data order

// ── Views: each turns the data into sections ─────────────────────────────────
// A section is { id, colors, kicker, name, sub, entries, pokemon? }, and an
// entry is { game, released, also? } (also: a release on another console).

const VIEWS = [
  {
    id: "region",
    label: "Region",
    subtitle: "By region · Kanto through Paldea",
    hide: "region",
    sections: () => REGIONS.map((r) => ({
      id: r.id,
      colors: r.id,
      kicker: `Generation ${ROMAN[r.gen]} · ${r.year}`,
      name: r.name,
      sub: r.inspiration,
      entries: GAMES.filter((g) => g.region === r.id).map((game) => ({ game, released: game.released })),
      pokemon: r,
    })),
  },
  {
    id: "generation",
    label: "Generation",
    subtitle: "By generation · I through IX",
    hide: "gen",
    sections: () => [...new Set(GAMES.map((g) => g.gen))].sort((a, b) => a - b).map((gen) => {
      const entries = GAMES.filter((g) => g.gen === gen).map((game) => ({ game, released: game.released })).sort(byRelease);
      return {
        id: `gen-${gen}`,
        colors: REGIONS.find((r) => r.gen === gen)?.id,
        kicker: yearRange(entries),
        name: `Generation ${ROMAN[gen]}`,
        sub: `Set in ${listJoin([...new Set(entries.map((e) => REGION.get(e.game.region).name))])}`,
        entries,
      };
    }),
  },
  {
    id: "console",
    label: "Console",
    subtitle: `By console · ${CONSOLES[0].name} through ${CONSOLES.at(-1).name}`,
    hide: "console",
    sections: () => CONSOLES.map((c, i) => {
      const entries = [
        ...GAMES.filter((g) => g.consoles.includes(c.id)).map((game) => ({ game, released: game.released })),
        ...GAMES.flatMap((game) => (game.also ?? []).filter((a) => a.console === c.id).map((also) => ({ game, released: also.released, also }))),
      ].sort(byRelease);
      return {
        id: c.id,
        colors: CONSOLE_COLORS[i],
        kicker: `Launched ${c.year}`,
        name: c.name,
        sub: entries.length ? `${entries.length} game${entries.length === 1 ? "" : "s"}, ${yearRange(entries)}` : "",
        entries,
      };
    }).filter((s) => s.entries.length),
  },
];
// Console sections borrow the header colors of the region from their era.
const CONSOLE_COLORS = ["kanto", "johto", "hoenn", "sinnoh", "kalos", "galar", "paldea"];
const DEFAULT_VIEW = VIEWS[0];

// ── Rendering ────────────────────────────────────────────────────────────────

function gameCard({ game, released, also }, hide, sectionId) {
  const badges = [];
  for (const id of game.consoles) {
    if (!(hide === "console" && id === sectionId)) badges.push(`<span class="system-badge">${esc(CONSOLE.get(id).short)}</span>`);
  }
  for (const a of game.also ?? []) {
    if (!(hide === "console" && a.console === sectionId)) {
      badges.push(`<span class="system-badge alt" title="${esc(a.note)}">${esc(CONSOLE.get(a.console).short)}</span>`);
    }
  }
  if (hide !== "gen") badges.push(`<span class="gen-badge">Gen ${ROMAN[game.gen]}</span>`);
  if (hide !== "region") badges.push(`<span class="region-badge">${esc(REGION.get(game.region).name)}</span>`);

  const meta = also
    ? `${monthYear(released)} · <span title="${esc(also.note)}">${also.released === game.released ? `${esc(CONSOLE.get(also.console).short)} Edition` : "Re-release"}</span>`
    : monthYear(released);
  return `<div class="game-card">
    <div class="game-box"><img src="/img/boxart/${esc(game.box)}" alt="${esc(game.title)}" loading="lazy"><div class="fallback" style="background:${game.color}22">${esc(game.title)}</div></div>
    <div class="game-info"><div class="game-title">${esc(game.title)}</div><div class="game-meta">${meta}</div><div class="badge-row">${badges.join("")}</div></div>
  </div>`;
}

const pokemonEntry = ([no, name, types]) => `
  <div class="pokemon-entry"><div class="sprite-wrap"><img src="/img/artwork/${no}.png" alt="${esc(name)}" loading="lazy"></div>
    <div class="poke-label"><span class="poke-name">${esc(name)}</span><span class="poke-num">#${String(no).padStart(4, "0")}</span></div>
    ${types ? `<div class="poke-type-row">${types.map((t) => `<span class="type-chip t-${t}">${t[0].toUpperCase() + t.slice(1)}</span>`).join("")}</div>` : ""}
  </div>`;

function pokemonColumn(r) {
  const group = (label, list, note = "") => (list.length
    ? `<div class="col-label">${label}</div><div class="pokemon-list">${list.map(pokemonEntry).join("")}</div>${note ? `<div class="col-note">${esc(note)}</div>` : ""}`
    : "");
  return `<div class="region-col pokemon-col">
    ${group("Starters", r.starters, r.starterNote)}
    ${group("Legendaries", r.legendaries)}
    ${group("Mythical", r.mythical)}
  </div>`;
}

function sectionHtml(s, i, view) {
  return `<section class="region ${s.colors ?? ""}" id="${s.id}">
    <div class="region-header">
      <div class="region-num">${String(i + 1).padStart(2, "0")}</div>
      <div class="region-title-block">
        <div class="region-gen">${esc(s.kicker)}</div>
        <div class="region-name">${esc(s.name.toUpperCase())}</div>
        ${s.sub ? `<div class="region-inspo">${esc(s.sub)}</div>` : ""}
      </div>
    </div>
    <div class="region-body${s.pokemon ? "" : " games-only"}">
      <div class="region-col">
        <div class="col-label">Games Released</div>
        <div class="games-grid">${s.entries.map((e) => gameCard(e, view.hide, s.id)).join("")}</div>
      </div>
      ${s.pokemon ? pokemonColumn(s.pokemon) : ""}
    </div>
  </section>`;
}

function render(el, view) {
  const sections = view.sections();
  el.innerHTML = `
  <header class="hero">
    <div class="hero-inner">
      <div class="pokeball-icon" aria-hidden="true"><div class="pokeball-band"></div></div>
      <h1>VIDEO GAME<br><span>HISTORY</span></h1>
      <p class="subtitle">${esc(view.subtitle)}</p>
    </div>
  </header>

  <nav class="history-nav" aria-label="Video Game History">
    <div class="view-switch" aria-label="Group games by">
      <span class="view-label">By</span>
      ${VIEWS.map((v) => `<a href="${BASE}/${v.id}"${v === view ? ' aria-current="page"' : ""}>${v.label}</a>`).join("")}
    </div>
    <div class="section-links">
      ${sections.map((s) => `<a href="#${s.id}">${esc(view.id === "generation" ? `Gen ${s.name.split(" ")[1]}` : view.id === "console" ? CONSOLE.get(s.id).short : s.name)}</a>`).join("")}
    </div>
  </nav>

  <main>${sections.map((s, i) => sectionHtml(s, i, view)).join("")}</main>`;

  for (const img of el.querySelectorAll(".game-box img")) {
    if (img.complete && img.naturalWidth === 0) img.closest(".game-box").classList.add("missing");
  }
}

// ── Mount ────────────────────────────────────────────────────────────────────

let lastView = DEFAULT_VIEW; // a bare /video-game-history opens the view used last

export function mount(el, ctx) {
  let router = ctx;
  const show = (subpath) => {
    const id = subpath.split("/")[0];
    const view = id ? VIEWS.find((v) => v.id === id) ?? DEFAULT_VIEW : lastView;
    lastView = view;
    const canonical = `${BASE}/${view.id}`;
    if (canonical !== location.pathname) router.replaceUrl(canonical + location.hash);
    render(el, view);
  };

  // Box art that can't be loaded shows the game's name instead.
  el.addEventListener("error", (e) => {
    if (e.target.tagName === "IMG") e.target.closest(".game-box")?.classList.add("missing");
  }, true);

  // Section links scroll smoothly to just below the sticky bars, adding a
  // history entry like a plain #link would (the router ignores hash-only changes).
  el.addEventListener("click", (e) => {
    const link = e.target.closest(".section-links a[href^='#']");
    if (!link) return;
    e.preventDefault();
    const target = document.getElementById(link.getAttribute("href").slice(1)); // ids like "3ds" aren't valid selectors
    if (!target) return;
    const offset = document.querySelector(".site-header").offsetHeight + el.querySelector(".history-nav").offsetHeight + 16;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: smooth ? "smooth" : "auto" });
    if (location.hash !== link.getAttribute("href")) history.pushState(null, "", link.getAttribute("href"));
  });

  show(ctx.subpath);
  return {
    update(subpath, nextCtx) {
      router = nextCtx;
      show(subpath);
    },
  };
}
