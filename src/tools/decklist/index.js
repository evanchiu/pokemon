/**
 * Decklist (from poke.roxtar.co's deck checklist): paste a Pokémon TCG
 * decklist to see its cards, then download it as a checklist for pulling the
 * cards or as a league-ready decklist.
 *
 *   /decklist          paste a decklist
 *   /decklist/<code>   its cards; <code> is the decklist, deflated and
 *                      base64url-encoded, so the link can be shared. The
 *                      deck's name, if it has one, rides along as a first
 *                      line "# <name>".
 *
 * The player details on the league decklist stay on this device
 * (localStorage), never in the URL.
 */
import "./decklist.css";
import { esc } from "../../shared/util.js";
import { formKey } from "../../shared/forms.js";
import { tcg, loadCore, loadCardSet, loadAllSets, setIdOf, cardHtml, cardMeta } from "../../shared/tcg.js";

const BASE = "/decklist";
const PLAYER_KEY = "decklist:player";

// Age divisions, by birth year, until the next World Championships. Update
// these when Play! Pokémon announces the next season's.
const DIVISIONS = [
  { id: "junior", label: "Junior Division", from: 2014 },
  { id: "senior", label: "Senior Division", from: 2010 },
  { id: "masters", label: "Masters Division", from: -Infinity },
];
const divisionFor = (year) => (/^\d{4}$/.test(year) ? DIVISIONS.find((d) => +year >= d.from) : null);

// Delta Reign's Legendary Stadiums each come as a left and a right half, and
// Play! Pokémon asks for the halves to be counted separately on decklists as
// "Legendary Summit [←]" and "Legendary Summit [→]":
// https://bsky.app/profile/rk9.gg/post/3n2yhrlcdwi2u
const STADIUM_HALVES = { "me6-94": "←", "me6-95": "→", "me6-96": "←", "me6-97": "→", "me6-98": "←", "me6-99": "→" };
const HALF = / \[([←→])\]$/;

const MARKUP = `
<div class="decklist-paste">
  <h1 class="page-title">Decklist</h1>
  <p class="decklist-hint">Copy a Pokémon TCG decklist (from Pokémon TCG Live or a deck builder) to your clipboard, then tap below.</p>
  <label class="deck-name-field">Deck name <span>(optional)</span>
    <input id="pasteName" maxlength="60" autocomplete="off" placeholder="e.g. Alakazam/Dusknoir">
  </label>
  <button id="pasteBtn" class="paste-btn" type="button">Paste Decklist from Clipboard</button>
  <p id="pasteError" class="paste-error" hidden></p>
</div>
<div class="decklist-output" hidden>
  <div class="decklist-toolbar">
    <a class="back-btn" href="${BASE}">← New decklist</a>
    <input id="deckName" class="deck-name" maxlength="60" autocomplete="off" placeholder="Deck name (optional)" aria-label="Deck name">
    <p class="deck-count" id="deckCount"></p>
    <span class="toolbar-spacer"></span>
    <button id="checklistBtn" class="download-btn" type="button">Download checklist</button>
    <button id="leagueBtn" class="download-btn" type="button">Download league decklist</button>
  </div>
  <form class="player-details" id="playerForm" autocomplete="on">
    <span class="player-details-title">League decklist <small>saved on this device only</small></span>
    <label>Player name <input name="name" autocomplete="name"></label>
    <label>Player ID <input name="id" inputmode="numeric" autocomplete="off"></label>
    <label>Birth year <input name="year" placeholder="YYYY" inputmode="numeric" autocomplete="bday-year" maxlength="4" pattern="\\d{4}"></label>
    <p class="division" id="division" aria-live="polite"></p>
  </form>
  <p class="download-error" id="downloadError" hidden></p>
  <div id="deckCards" class="deck-cards"></div>
</div>`;

// ── Decklist → URL ───────────────────────────────────────────────────────────

const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

async function encodeDecklist(text, name = "") {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("# "));
  name = name.trim().replace(/\s+/g, " ");
  const tidy = [...(name ? [`# ${name}`] : []), ...lines].join("\n");
  return toBase64Url(await pipe(new TextEncoder().encode(tidy), new CompressionStream("deflate-raw")));
}
async function decodeDecklist(code) {
  return new TextDecoder().decode(await pipe(fromBase64Url(code), new DecompressionStream("deflate-raw")));
}

// ── Parsing ──────────────────────────────────────────────────────────────────

const BASIC_TYPES = { G: "Grass", R: "Fire", W: "Water", L: "Lightning", P: "Psychic", F: "Fighting", D: "Darkness", M: "Metal", Y: "Fairy" };
const BASIC_ENERGY = new RegExp(`^(?:Basic )?(${Object.values(BASIC_TYPES).join("|")}) Energy$`);

/** "Basic {R} Energy" and "Basic Fire Energy" → "Fire Energy"; anything else as is. */
function cardName(name) {
  const symbol = name.match(/^Basic \{([A-Z])\} Energy$/);
  if (symbol && BASIC_TYPES[symbol[1]]) return `${BASIC_TYPES[symbol[1]]} Energy`;
  const basic = name.match(BASIC_ENERGY);
  return basic ? `${basic[1]} Energy` : name;
}

function sectionKind(name) {
  const n = name.toLowerCase();
  if (n.startsWith("pok")) return "pokemon";
  if (n.startsWith("trainer")) return "trainer";
  if (n.startsWith("energy")) return "energy";
  return "other";
}

/**
 * { name, sections } from Pokémon TCG Live's export format: "Pokémon: 15",
 * then lines like "3 Mega Kangaskhan ex MEG 104". Each section has cards of
 * { count, name, code, number }. A "# " line is the deck's name.
 */
function parseDecklist(text) {
  const sections = [];
  let section = null;
  let name = "";
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("# ")) {
      name ||= line.slice(2).trim();
      continue;
    }
    const header = line.match(/^([A-Za-zÀ-ÿ]+):\s*\d+$/);
    if (header) {
      section = { name: header[1], kind: sectionKind(header[1]), cards: [] };
      sections.push(section);
      continue;
    }
    if (!section) continue;
    const card = line.match(/^(\d+)\s+(.+?)\s+([A-Z0-9]{2,5}(?:-[A-Z0-9]{2,4})?)\s+([A-Z]{0,3}\d+[a-z]?)$/);
    if (card) {
      section.cards.push({ count: +card[1], name: cardName(card[2]), code: card[3], number: card[4] });
    } else {
      const loose = line.match(/^(\d+)\s+(.+)$/);
      if (loose) section.cards.push({ count: +loose[1], name: cardName(loose[2]), code: "", number: "" });
    }
  }
  return { name, sections: sections.filter((s) => s.cards.length) };
}

// ── Matching lines to card data ──────────────────────────────────────────────

// Codes a decklist may use for a set that the card data spells differently.
const CODE_ALIASES = { SVP: "PR-SV", SWSHP: "PR-SW", SMP: "PR-SM", XYP: "PR-XY", BWP: "PR-BLW" };
const SVE = ["Grass", "Fire", "Water", "Lightning", "Psychic", "Fighting", "Darkness", "Metal"]; // sve-1 … sve-8
// Names match ignoring case, curly quotes and a stadium half's [←] or [→].
const plain = (name) => name.replace(HALF, "").toLowerCase().replace(/[’`]/g, "'");
const sameName = (a, b) => plain(a) === plain(b);
const stripZeros = (n) => n.replace(/^([A-Z]*)0+(?=\d)/, "$1");

let formSprites = null;
/** img/sprites/forms.json from scripts/fetch-assets.js: "115-mega" → PokeAPI id. */
const loadFormSprites = () => (formSprites ??= fetch("/img/sprites/forms.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

/**
 * Give each line its card: the exact printing (set code and number) if the
 * data has it, else another printing with the same name. Adds `card`,
 * `exact`, `dex`, `sprite`, `reg` and `special` to each line, and names a
 * Legendary Stadium's half.
 */
async function resolve(sections) {
  const [, forms] = await Promise.all([loadCore(), loadFormSprites()]);
  const setsByCode = new Map();
  for (const [id, s] of Object.entries(tcg.sets)) {
    if (!s.code) continue;
    if (!setsByCode.has(s.code)) setsByCode.set(s.code, []);
    setsByCode.get(s.code).push(id);
  }
  const lines = sections.flatMap((s) => s.cards);
  const setsFor = (line) => setsByCode.get(CODE_ALIASES[line.code] ?? line.code) ?? [];
  await Promise.all([...new Set(lines.flatMap(setsFor)), "sve"].map(loadCardSet));

  const exact = (line) => {
    for (const setId of setsFor(line)) {
      const card = tcg.cardsById[`${setId}-${line.number}`] ?? tcg.cardsById[`${setId}-${stripZeros(line.number)}`];
      if (card) return card;
    }
    return null;
  };
  const basicEnergy = (line) => {
    const i = SVE.findIndex((t) => line.name === `${t} Energy`);
    return i >= 0 ? tcg.cardsById[`sve-${i + 1}`] : null;
  };
  // The newest printing with the same name (and the same stadium half, if given).
  const byName = (line) => {
    const half = line.name.match(HALF)?.[1];
    let best = null;
    let bestOrder = Infinity;
    for (const card of Object.values(tcg.cardsById)) {
      if (!sameName(card.name, line.name)) continue;
      if (half && STADIUM_HALVES[card.id] !== half) continue;
      const order = tcg.setOrder.get(setIdOf(card.id)) ?? Infinity;
      if (!best || order < bestOrder) [best, bestOrder] = [card, order];
    }
    return best;
  };

  // A set code and number count only if the name agrees, so a typo in either
  // doesn't show some other card. Without a name match, they're the best guess.
  const guesses = new Map();
  for (const line of lines) {
    const card = exact(line);
    line.exact = !!card && sameName(cardName(card.name), line.name);
    line.card = line.exact ? card : basicEnergy(line);
    if (card && !line.exact) guesses.set(line, card);
  }
  if (lines.some((l) => !l.card)) {
    await loadAllSets();
    for (const line of lines) line.card ??= byName(line) ?? guesses.get(line) ?? null;
  }
  for (const line of lines) {
    const half = STADIUM_HALVES[line.card?.id];
    if (half && !HALF.test(line.name)) line.name = `${line.name} [${half}]`;
    line.dex = line.card?.nationalPokedexNumber ?? null;
    line.sprite = forms[formKey(line.name, line.dex)] ?? line.dex;
    // Only the exact printing's regulation mark is certain.
    line.reg = line.exact ? line.card.regulationMark || "" : "";
    line.special = !BASIC_ENERGY.test(line.name);
  }
  return sections;
}

// ── Rendering ────────────────────────────────────────────────────────────────

const totalOf = (cards) => cards.reduce((n, c) => n + c.count, 0);

function lineTile(line) {
  const printing = [line.code, line.number].filter(Boolean).join(" ");
  let meta;
  if (line.exact) meta = cardMeta(line.card);
  else if (line.card) meta = `${printing || "No set given"} · shown: another printing`;
  else meta = `${printing || "No set given"} · not in the card data`;
  return cardHtml(line.card, { qty: line.count, name: line.name, meta });
}

function renderDeck(sections) {
  return sections.map((s) => `
    <section class="deck-section deck-${s.kind}">
      <h2 class="deck-section-title">${esc(s.name)} <span>${totalOf(s.cards)}</span></h2>
      <div class="tcg-grid">${s.cards.map(lineTile).join("")}</div>
    </section>`).join("");
}

// ── Mount ────────────────────────────────────────────────────────────────────

function loadPlayer() {
  try {
    return JSON.parse(localStorage.getItem(PLAYER_KEY)) || {};
  } catch {
    return {};
  }
}

export function mount(root, ctx) {
  root.innerHTML = MARKUP;
  const $ = (sel) => root.querySelector(sel);
  const pasteErr = $("#pasteError");
  const showError = (msg) => {
    pasteErr.textContent = msg;
    pasteErr.hidden = !msg;
  };
  const form = $("#playerForm");
  let router = ctx;
  let token = 0;
  let deck = null; // { sections } once shown

  const player = loadPlayer();
  for (const [k, v] of Object.entries(player)) if (form.elements[k]) form.elements[k].value = v;
  const playerDetails = () => {
    const p = Object.fromEntries(new FormData(form));
    return { ...p, division: divisionFor(p.year)?.id ?? "" };
  };
  const showDivision = () => {
    const d = divisionFor(form.elements.year.value);
    $("#division").textContent = d ? d.label : "Age division from birth year";
    $("#division").classList.toggle("set", !!d);
  };
  showDivision();
  form.addEventListener("input", () => {
    showDivision();
    try { localStorage.setItem(PLAYER_KEY, JSON.stringify(Object.fromEntries(new FormData(form)))); } catch { /* private mode */ }
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  // Renaming rewrites the link in place (no history entry per keystroke).
  let renameTimer = 0;
  $("#deckName").addEventListener("input", () => {
    if (!deck) return;
    deck.name = $("#deckName").value.trim();
    const d = deck;
    clearTimeout(renameTimer);
    renameTimer = setTimeout(async () => {
      const url = `${BASE}/${await encodeDecklist(d.text, d.name)}`;
      if (deck === d && root.isConnected) router.replaceUrl(url);
    }, 400);
  });

  const showPaste = (error = "") => {
    deck = null;
    $(".decklist-output").hidden = true;
    $(".decklist-paste").hidden = false;
    $("#deckCards").innerHTML = "";
    showError(error);
  };

  async function show(subpath) {
    const t = ++token;
    const code = subpath.split("/")[0];
    if (!code) return showPaste();
    let text = "";
    let parsed = { name: "", sections: [] };
    try {
      text = await decodeDecklist(code);
      parsed = parseDecklist(text);
    } catch {
      // fall through: a damaged link
    }
    if (t !== token || !root.isConnected) return;
    const { name, sections } = parsed;
    if (!sections.length) return showPaste("That decklist link is damaged. Paste the decklist again.");

    deck = { name, sections, text };
    $("#deckName").value = name;
    $(".decklist-paste").hidden = true;
    $(".decklist-output").hidden = false;
    $("#downloadError").hidden = true;
    const n = totalOf(sections.flatMap((s) => s.cards));
    $("#deckCount").textContent = `${n} card${n === 1 ? "" : "s"}`;
    $("#deckCards").innerHTML = `<p class="deck-loading">Loading cards…</p>`;
    try {
      await resolve(sections);
    } catch {
      // the card data didn't load: show the list without pictures
    }
    if (t !== token || !root.isConnected) return;
    $("#deckCards").innerHTML = renderDeck(sections);
  }

  $("#pasteBtn").addEventListener("click", async () => {
    showError("");
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch (err) {
      return showError(`Could not read clipboard: ${err.message || "permission denied."}`);
    }
    if (!text || !text.trim()) return showError("Clipboard is empty.");
    if (!parseDecklist(text).sections.length) return showError("No cards found — make sure your decklist is on the clipboard.");
    router.navigate(`${BASE}/${await encodeDecklist(text, $("#pasteName").value)}`);
  });

  // "Mega Kangaskhan" → "mega-kangaskhan-checklist.pdf"
  const filename = (kind) => {
    const slug = (deck?.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${slug ? `${slug}-` : ""}${kind}.pdf`;
  };
  const download = (button, make, kind) => button.addEventListener("click", async () => {
    if (!deck) return;
    const label = button.textContent;
    button.disabled = true;
    button.textContent = "Preparing…";
    $("#downloadError").hidden = true;
    try {
      if (deck.sections.some((s) => s.cards.some((c) => !("card" in c)))) await resolve(deck.sections);
      const pdf = await import("./pdf.js");
      const doc = await make(pdf);
      doc.save(filename(kind));
    } catch (err) {
      $("#downloadError").textContent = `Couldn't make the PDF: ${err.message || err}`;
      $("#downloadError").hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });
  download($("#checklistBtn"), (pdf) => pdf.checklistPdf(deck), "checklist");
  download($("#leagueBtn"), (pdf) => pdf.leagueDecklistPdf(deck, playerDetails()), "decklist");

  show(ctx.subpath);
  return {
    update(subpath, nextCtx) {
      router = nextCtx;
      show(subpath);
    },
  };
}
