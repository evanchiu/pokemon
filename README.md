# pokemon.evanchiu.com

Pokémon tools and articles in one frontend-only single-page app. A persistent
header has a tool switcher; each tool is loaded on demand.

Source: <https://github.com/evanchiu/pokemon> · Site: <https://pokemon.evanchiu.com>

| Path                     | Tool                  | Came from                       |
| ------------------------ | --------------------- | ------------------------------- |
| `/tcg-browse`            | TCG Browse            | `poke.roxtar.co`                |
| `/decklist`              | Decklist              | `poke.roxtar.co`                |
| `/super-effective-types` | Super Effective Types | `poke.roxtar.co`                |
| `/video-game-history`    | Video Game History    | `poke-regions`                  |
| `/type-match`            | Type Match            | `poke-type-match`               |
| `/dex-box-planner`       | Dex Box Planner       | `local-dex`                     |
| `/articles`              | Articles              | Markdown in `content/articles/` |

## URLs

Every view has its own URL, so it can be bookmarked or shared, and Back and
Forward step through changes. A tool's state is in the path as positional
segments, never in a `?query`:

```
/tcg-browse/reg/h-and-later/set/sv8/sort/dex       filters and sort
/tcg-browse/pokemon/pikachu+/ex                    Pikachu's whole line, ex only
/tcg-browse/all                                    no filters
/decklist/<code>                                   a decklist (compressed into the path)
/video-game-history/region                         games by region (or /generation, /console)
/video-game-history/region#johto                   in-page anchors stay as #hash
/type-match/fire/flying                            both picks ("any" for none)
/type-match/fire/flying/results                    with the matches open
/dex-box-planner/x-y                               a game
/dex-box-planner/x-y/dex/kalos-central/only/exclusive/new
```

All paths are kebab-case. A bare tool path (`/tcg-browse`, `/video-game-history`,
`/type-match`, `/dex-box-planner`) opens with the last state used, or the
defaults, and the URL is rewritten to spell them out. The player details on a
league decklist are kept in the browser (localStorage), never in the URL.

## Development

Requires Node 20.19+ or 22.12+ (Vite 8). Netlify uses Node 22.

```sh
yarn
yarn dev        # dev server with live reload
yarn build      # static site in dist/
yarn preview    # serve dist/ locally
```

Images are downloaded into `public/img/` (gitignored) when the dev server or a
build starts. To fetch them on their own, run `yarn assets`
(`scripts/fetch-assets.js`):

- `img/boxart/`: Video Game History box art, from the Bulbagarden Archives. A new file
  needs an entry in `BOXART_ARCHIVE_NAMES`.
- `img/artwork/`: Video Game History official artwork, from PokeAPI, for every
  Pokémon in `src/tools/video-game-history/data.js`.
- `img/sprites/`: Dex Box Planner and Decklist sprites, from PokeAPI, for every
  species in `data/dex-box-planner/dex/` and every Mega or Primal form in the TCG
  card data (`forms.json` maps those to PokeAPI ids).

## Deploying

`dist/` is plain static files. Routes are real paths (`/dex-box-planner/x-y`,
`/articles/welcome`), so the host must answer any path the build didn't
produce with `index.html`.

**Netlify** is set up by `netlify.toml`: it runs `yarn build` on Node 22,
publishes `dist/`, and rewrites `/*` to `/index.html` with a 200 status.
Netlify serves real files before applying that rule, so `/assets`, `/img` and
`/data` are unaffected. To connect the site:

1. In Netlify, **Add new site → Import an existing project**, and pick the
   `evanchiu/pokemon` GitHub repo. The build settings are read from
   `netlify.toml`; leave the fields in the UI as they are.
2. Under **Domain management**, add `pokemon.evanchiu.com`, then create the
   DNS record Netlify asks for (a `CNAME` to `<site-name>.netlify.app`).

Every build downloads the images into `public/img/` (about 70 MB, from the
Bulbagarden Archives and PokeAPI's GitHub). A failed download leaves a gap on
the page; it doesn't fail the build.

**Link previews.** Preview bots don't run JavaScript, so the build writes a copy
of `index.html` for each tool and article (`dist/decklist.html`,
`dist/articles/welcome.html`, ...) with its own title, description and Open
Graph image, plus `dist/_redirects` to serve each copy at its path and below
(`scripts/vite-plugin-link-previews.js`). Netlify applies `_redirects` before
the catch-all in `netlify.toml`. The images are `public/og/*.png`, committed;
redraw them with `yarn preview-images` (needs Google Chrome) after adding or
renaming a tool. A tool without an image gets `og/site.png`.

Other hosts: the build also writes `dist/404.html` as a copy of `index.html`,
which covers GitHub Pages, Cloudflare Pages and S3 + CloudFront (as the error
document).

## Layout

```
index.html               page shell: header, #view, footer
src/main.js              router, header and tool switcher
src/tools.js             tool registry (switcher order, names, credits)
src/pages.js             home, article list, article, not found
src/styles/site.css      palette (from poke-regions), header, pages, article prose
src/shared/              code shared by tools: type icons, TCG card data and tiles,
                         Mega/Primal sprite forms, helpers
src/tools/<id>/          one folder per tool: index.js + CSS scoped to .tool-<id>
content/articles/*.md    articles
data/                    build-time data the tools bundle
public/data/tcg/         TCG Browse and Decklist card data, fetched at runtime
netlify.toml             Netlify build settings and the SPA rewrite
public/og/                link-preview images (yarn preview-images)
scripts/                 asset fetcher, articles and link-preview Vite plugins,
                         preview image generator, per-tool data builders
```

## Adding a tool

1. Create `src/tools/<id>/index.js` exporting `mount(el, ctx)`. `el` is an
   empty `<div class="tool tool-<id>">`. Return
   `{ update(subpath), unmount() }` (both optional).
2. Scope the tool's CSS under `.tool-<id>` (nesting works) and use the site
   variables (`--bg`, `--surface`, `--card`, `--border`, `--accent`, `--text`,
   `--muted`). Sticky bars go at `top: var(--site-header-h)`.
3. Add an entry to `src/tools.js`. It appears in the switcher and on the home
   page, and gets its own link preview.
4. Run `yarn preview-images` to draw its preview image.

`ctx` gives you `subpath` (the part of the URL after the tool's path),
`navigate(url, { replace, scroll })`, `replaceUrl(url)` and
`setLayout("full" | null)`. Layout `"full"` hides the footer for tools that
fill the screen.

Keep the tool's state in the path (see [URLs](#urls)). When the user changes
something, call `ctx.navigate(newUrl, { scroll: false })`. That pushes a
history entry and the router calls `update(subpath)`, the same call Back and
Forward make, so draw the screen from the subpath there. Use
`ctx.replaceUrl` only to rewrite the URL without a new entry, such as
spelling out defaults.

## Articles

Add `content/articles/<slug>.md`; it's served at `/articles/<slug>`.

```markdown
---
title: Catching every Unown
date: 2026-12-20
summary: One line for the article list.
draft: true
---

Markdown body. Links to tools such as [X & Y](/dex-box-planner/x-y) open in place.
```

Articles are listed newest first. Markdown is rendered at build time
(`scripts/vite-plugin-articles.js`, using `marked`), so no parser ships to the
browser. `draft: true` articles show up in `yarn dev` but are left out of
`yarn build`. Put images in `public/` and reference them as `/...`.

## Data

Each tool's data is built ahead of time and committed, so `yarn build` needs
no network apart from images (and PokeAPI lookups for the Mega and Primal
sprites, cached in `public/img/sprites/forms.json`).

### Video Game History

The regions, games and consoles are in `src/tools/video-game-history/data.js`, edited by
hand. A new game needs its box art file name added to `BOXART_ARCHIVE_NAMES`
in `scripts/fetch-assets.js`; images are then downloaded on the next
`yarn dev`, `yarn build` or `yarn assets`.

### Dex Box Planner

```sh
yarn data:dex-box-planner                       # rebuild data/dex-box-planner/dex/*.json and games.json
yarn data:dex-box-planner --game x-y            # one game
yarn verify:dex-box-planner                     # re-run the checks, one line per game
yarn verify:dex-box-planner --checklist --game x-y
```

`scripts/dex-box-planner/games.js` lists the games. `build-data.js` reads PokeAPI,
caching raw responses in `data/dex-box-planner/raw/` (gitignored; delete it to
refetch). Hand-maintained flag overrides live in `data/dex-box-planner/flags/`. A
game's JSON is only written if its checks pass. Each game is its own chunk,
loaded when it's picked.

### Type Match

```sh
yarn data:type-match    # walks all of PokeAPI; takes a few minutes
```

This writes `data/type-match/pokemon-data.json`: every species, plus variant
forms whose typing differs from the default. It also writes
`data/type-icons.json`, the 18 type icons and colors from
[partywhale/pokemon-type-icons](https://github.com/partywhale/pokemon-type-icons)
(MIT), which Super Effective Types uses too.

### TCG Browse

```sh
git clone https://github.com/PokemonTCG/pokemon-tcg-data data/tcg/pokemon-tcg-data
yarn data:tcg           # or POKEMON_TCG_DATA=/path/to/clone yarn data:tcg
```

This writes chunked card JSON and filter indexes to `public/data/tcg/`, used by
TCG Browse and Decklist (`src/shared/tcg.js`). TCG Browse loads the newest set
first, then the rest in the background. Decklist matches each line by the set's
code (`code` in `sets.json`, e.g. `MEG`) and number, and loads only those sets
unless a line needs a lookup by name.

### Decklist

Paste a Pokémon TCG Live export (`Pokémon: 16`, then `3 Mega Kangaskhan ex MEG
104`, ...). The two downloads are drawn with [jsPDF](https://github.com/parallax/jsPDF)
in `src/tools/decklist/pdf.js`, loaded on the first click. Both shrink their
rows to stay on one US Letter page; the league decklist puts Trainer and Energy
side by side when the list is very long.

- **Deck name:** optional. It heads the checklist and names the PDFs, and is
  stored in the link as a first line `# <name>`.
- **Age divisions** come from the birth year, using `DIVISIONS` at the top of
  `src/tools/decklist/index.js`. Update it each season.
- **Legendary Stadiums** (Delta Reign 94–99) come in halves, which decklists
  must count separately as `Legendary Summit [←]` and `[→]`. Lines are named that
  way from their set number (`STADIUM_HALVES`). PDF fonts lack arrows, so they're drawn.
- **Sprites:** Mega and Primal cards use their form's PokeAPI sprite.
  `yarn assets` finds them in the card data and writes `img/sprites/forms.json`.
