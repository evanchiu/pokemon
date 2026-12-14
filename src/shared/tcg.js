/**
 * Pokémon TCG card data and the card tile, shared by TCG Browse and Decklist.
 *
 * The data lives in public/data/tcg/, built by scripts/tcg/build-index.js:
 * manifest.json (set ids, newest first), sets.json (name, code, printed total,
 * release month) and cards/<setId>.json. Each file is fetched once and kept
 * for the rest of the visit.
 */
import "./tcg-cards.css";
import { esc } from "./util.js";

export const DATA = "/data/tcg";

export const tcg = { manifest: null, sets: null, cardsById: {}, loadedSetIds: new Set() };

let core = null;
/** manifest.json and sets.json. */
export function loadCore() {
  return (core ??= (async () => {
    const [manifest, sets] = await Promise.all(["manifest.json", "sets.json"].map(async (file) => {
      const res = await fetch(`${DATA}/${file}`);
      if (!res.ok) throw new Error(`Failed to load ${file}`);
      return res.json();
    }));
    tcg.manifest = manifest;
    tcg.sets = sets;
    tcg.setOrder = new Map((manifest.setIds || []).map((id, i) => [id, i]));
  })().catch((err) => {
    core = null; // let a later visit retry
    throw err;
  }));
}

const setLoads = new Map();
/** One set's cards, into tcg.cardsById. */
export function loadCardSet(setId) {
  if (!setId) return Promise.resolve();
  if (!setLoads.has(setId)) {
    setLoads.set(setId, fetch(`${DATA}/cards/${setId}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((arr) => {
        arr.forEach((c) => { tcg.cardsById[c.id] = c; });
        tcg.loadedSetIds.add(setId);
      })
      .catch(() => setLoads.delete(setId)));
  }
  return setLoads.get(setId);
}

/** Every set's cards (about 4 MB, so only when needed). */
export const loadAllSets = () => Promise.all((tcg.manifest?.setIds || []).map(loadCardSet));

/** "me1-104" → "me1". */
export function setIdOf(cardId) {
  const lastDash = cardId.lastIndexOf("-");
  return lastDash > 0 ? cardId.substring(0, lastDash) : cardId;
}

/** "104/132 Mega Evolution (Sep 2025)". */
export function cardMeta(card) {
  const set = tcg.sets?.[setIdOf(card.id)];
  const detail = ((set?.name ?? "") + (set?.releaseDisplay ? ` (${set.releaseDisplay})` : "")).trim();
  return `${card.number || "?"}/${set?.printedTotal || "?"}${detail ? ` ${detail}` : ""}`;
}

/**
 * A card tile for a .tcg-grid. `card` may be null (a card the data doesn't
 * have), in which case `name` and `meta` describe it.
 */
export function cardHtml(card, { qty = 0, name = card?.name ?? "", meta = card ? cardMeta(card) : "" } = {}) {
  const image = card?.images?.large
    ? `<img src="${esc(card.images.large)}" alt="${esc(name)}" loading="lazy" />`
    : `<div class="tcg-card-missing" aria-hidden="true">${esc(name)}</div>`;
  return `<article class="tcg-card"${card ? ` data-id="${esc(card.id)}"` : ""}><div class="tcg-card-body">
    ${qty ? `<span class="tcg-card-qty" aria-label="${qty} copies">×${qty}</span>` : ""}
    ${image}
    <div class="tcg-card-info">
      <div class="tcg-card-name-row"><span class="tcg-card-name">${esc(name)}</span><span class="tcg-card-reg">${esc(card?.regulationMark || "")}</span></div>
      <div class="tcg-card-meta">${esc(meta)}</div>
    </div></div></article>`;
}
