/**
 * The tools in the header's switcher, in menu order. To add one:
 *
 *   1. Make src/tools/<id>/index.js exporting
 *        mount(el, ctx) -> { update?(subpath, ctx), unmount?() } | void
 *      `el` is an empty <div class="tool tool-<id>">; scope the tool's CSS
 *      under .tool-<id> so it can't leak into the rest of the site.
 *      `ctx` is { subpath, navigate(url, opts), replaceUrl(url), setLayout(layout) }.
 *   2. Add an entry here.
 *
 * A tool owns its path and everything under it. Its state lives in the path
 * as positional segments (/dex-box-planner/x-y), not in ?query parameters, so every
 * view has its own URL. When the user changes something, call
 * ctx.navigate(url, { scroll: false }) to push a history entry; the router
 * then calls update(subpath), which is also what Back and Forward call. Use
 * ctx.replaceUrl only to rewrite a URL without adding an entry, such as
 * spelling out the defaults a bare /<tool> opened with.
 */
export const tools = [
  {
    id: "tcg-browse",
    path: "/tcg-browse",
    name: "TCG Browse",
    blurb: "Browse Pokémon TCG cards by regulation mark, set, evolution line, and type.",
    accent: ["#f0b030", "#f07050"],
    load: () => import("./tools/tcg-browse/index.js"),
    credits: `Card data from <a href="https://github.com/PokemonTCG/pokemon-tcg-data">Pokémon TCG Data</a>.`,
  },
  {
    id: "decklist",
    path: "/decklist",
    name: "Decklist",
    blurb: "View your decklist and print it as a checklist or a league-ready decklist.",
    accent: ["#50c878", "#3a9ad9"],
    load: () => import("./tools/decklist/index.js"),
    credits: `Card data from <a href="https://github.com/PokemonTCG/pokemon-tcg-data">Pokémon TCG Data</a>. Sprites from <a href="https://github.com/PokeAPI/sprites">PokeAPI/sprites</a>.`,
  },
  {
    id: "super-effective-types",
    path: "/super-effective-types",
    name: "Super Effective Types",
    blurb: "Review every super effective matchup in one screen.",
    accent: ["#a060e0", "#e05c9c"],
    layout: "full",
    load: () => import("./tools/super-effective-types/index.js"),
    credits: `Type icons from <a href="https://github.com/partywhale/pokemon-type-icons">partywhale/pokemon-type-icons</a> (MIT).`,
  },
  {
    id: "video-game-history",
    path: "/video-game-history",
    name: "Video Game History",
    blurb: "See every mainline video game by region, generation, or console.",
    accent: ["#e05c5c", "#f7c948"],
    load: () => import("./tools/video-game-history/index.js"),
    credits: `Box art via <a href="https://archives.bulbagarden.net">Bulbagarden Archives</a> &middot; Artwork via <a href="https://pokeapi.co">PokeAPI</a>.`,
  },
  {
    id: "type-match",
    path: "/type-match",
    name: "Type Match",
    blurb: "Choose two types, then guess and check which Pokémon fit that pairing.",
    accent: ["#e04060", "#4060d0"],
    layout: "full",
    load: () => import("./tools/type-match/index.js"),
    credits: `Pokémon data from <a href="https://pokeapi.co/">PokeAPI</a>. Type icons from <a href="https://github.com/partywhale/pokemon-type-icons">partywhale/pokemon-type-icons</a> (MIT).`,
  },
  {
    id: "dex-box-planner",
    path: "/dex-box-planner",
    name: "Dex Box Planner",
    blurb: "Plan a living dex for every mainline video game.",
    accent: ["#3a9ad9", "#50d0a0"],
    load: () => import("./tools/dex-box-planner/index.js"),
    credits: `Dex and encounter data from <a href="https://pokeapi.co/">PokeAPI</a>; exclusive, one-time and unobtainable flags checked against <a href="https://www.serebii.net/">Serebii</a>. Sprites from <a href="https://github.com/PokeAPI/sprites">PokeAPI/sprites</a>.`,
  },
];

/** The tool that owns a pathname, and the rest of the path after the tool's own. */
export function toolFor(pathname) {
  for (const tool of tools) {
    if (pathname === tool.path || pathname.startsWith(`${tool.path}/`)) {
      return { tool, subpath: pathname.slice(tool.path.length).replace(/^\/+|\/+$/g, "") };
    }
  }
  return null;
}
