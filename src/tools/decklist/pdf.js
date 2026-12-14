/**
 * The Decklist tool's two downloads, drawn with jsPDF on one US Letter page:
 *
 *   checklistPdf(deck)          check boxes for pulling each card, in groups of four,
 *                               headed with the deck's name
 *   leagueDecklistPdf(deck, p)  the fields a tournament decklist asks for: player
 *                               details, then Pokémon (with set, number,
 *                               regulation mark and sprite), Trainer and Energy
 *
 * Both shrink their rows to fit the page, so a long list never spills onto a
 * second sheet. This module is loaded only when a download is clicked.
 */
import { jsPDF } from "jspdf";

const PAGE_W = 612; // 8.5in in points
const PAGE_H = 792; // 11in
const M = 36; // 0.5in margins
const W = PAGE_W - 2 * M;

const SECTION_COLORS = { pokemon: [192, 57, 43], trainer: [29, 78, 216], energy: [21, 128, 61], other: [55, 65, 81] };

/** The built-in PDF fonts only cover Latin-1, so spell out anything else. */
function pdfText(s) {
  return String(s)
    .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
    .replace(/♀/g, " F").replace(/♂/g, " M").replace(/δ/g, " Delta")
    .replace(/[^\x20-\xff]/g, "?");
}

/**
 * Width of `text` in the current font. jsPDF's getTextWidth counts kerning
 * ("Tr" in "Trench"), but the text it draws isn't kerned, so measure without.
 */
const textW = (doc, text) => (doc.getStringUnitWidth(text, { doKerning: false }) * doc.getFontSize()) / doc.internal.scaleFactor;

/** `text`, cut short with "..." so it is at most `maxW` wide in the current font. */
function fit(doc, text, maxW) {
  text = pdfText(text);
  if (textW(doc, text) <= maxW) return text;
  while (text && textW(doc, `${text}...`) > maxW) text = text.slice(0, -1);
  return `${text.trimEnd()}...`;
}

/**
 * Draw a card name at (x, baseline), cut to `maxW`. A Legendary Stadium
 * half's " [←]" or " [→]" isn't in the built-in fonts, so its arrow is drawn
 * with lines, in the text color.
 */
function nameText(doc, text, x, baseline, maxW) {
  const half = String(text).match(/ \[([←→])\]$/);
  if (!half) return doc.text(fit(doc, text, maxW), x, baseline);
  const fs = doc.getFontSize();
  const arrowW = fs * 0.8;
  const base = fit(doc, text.slice(0, half.index), maxW - textW(doc, " []") - arrowW);
  doc.text(`${base} [`, x, baseline);
  const ax = x + textW(doc, `${base} [`) + fs * 0.08;
  const w = arrowW - fs * 0.16;
  const ay = baseline - fs * 0.3;
  const tip = half[1] === "←" ? ax : ax + w;
  const back = half[1] === "←" ? fs * 0.25 : -fs * 0.25;
  const [drawColor, lineWidth] = [doc.getDrawColor(), doc.getLineWidth()];
  doc.setDrawColor(doc.getTextColor());
  doc.setLineWidth(fs * 0.075);
  doc.line(ax, ay, ax + w, ay);
  doc.line(tip, ay, tip + back, ay - fs * 0.2);
  doc.line(tip, ay, tip + back, ay + fs * 0.2);
  doc.setDrawColor(drawColor);
  doc.setLineWidth(lineWidth);
  doc.text("]", ax + arrowW - fs * 0.08, baseline);
}

const total = (cards) => cards.reduce((n, c) => n + c.count, 0);

// ── Sprites ──────────────────────────────────────────────────────────────────

const spriteCache = new Map();

/**
 * The 96px PokeAPI sprite with this id (a National Dex number, or a form's
 * id such as 10039 for Mega Kangaskhan), cropped to its pixels
 * and scaled up 4× without smoothing so it stays crisp in the PDF.
 * Resolves to { data, w, h } or null.
 */
function sprite(id) {
  if (!id) return Promise.resolve(null);
  if (!spriteCache.has(id)) {
    spriteCache.set(id, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const { data } = g.getImageData(0, 0, c.width, c.height);
        let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) {
            if (data[(y * c.width + x) * 4 + 3] > 0) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        }
        if (x1 < 0) return resolve(null);
        const w = x1 - x0 + 1, h = y1 - y0 + 1, k = 4;
        const out = document.createElement("canvas");
        out.width = w * k;
        out.height = h * k;
        const o = out.getContext("2d");
        o.imageSmoothingEnabled = false;
        o.drawImage(c, x0, y0, w, h, 0, 0, w * k, h * k);
        resolve({ data: out.toDataURL("image/png"), w, h });
      };
      img.onerror = () => resolve(null);
      img.src = `/img/sprites/${id}.png`;
    }));
  }
  return spriteCache.get(id);
}

// ── League-ready decklist ────────────────────────────────────────────────────

const DIVISIONS = [["junior", "Junior Division"], ["senior", "Senior Division"], ["masters", "Masters Division"]];

/** Cards of one kind across all its sections, with Trainer and Energy lines of the same name merged. */
function linesOf(deck, kind, { merge }) {
  const cards = deck.sections.filter((s) => s.kind === kind).flatMap((s) => s.cards);
  if (!merge) return cards;
  const byName = new Map();
  for (const c of cards) {
    const prev = byName.get(c.name);
    byName.set(c.name, prev ? { ...prev, count: prev.count + c.count } : c);
  }
  return [...byName.values()];
}

export async function leagueDecklistPdf(deck, player = {}) {
  const pokemon = linesOf(deck, "pokemon", { merge: false });
  const trainers = linesOf(deck, "trainer", { merge: true });
  const energy = linesOf(deck, "energy", { merge: true });
  const sprites = await Promise.all(pokemon.map((c) => sprite(c.sprite)));

  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.setProperties({ title: "Decklist" });
  const gray = (v) => doc.setTextColor(v, v, v);
  let y = M;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  gray(17);
  doc.text(pdfText("Pokémon TCG Decklist"), M, y + 12);
  y += 30;

  // Player details: filled in if given, otherwise lines to write on
  const fields = [["Player Name", player.name, 250], ["Player ID", player.id, 130], ["Birth Year", player.year, 130]];
  const gap = (W - fields.reduce((n, f) => n + f[2], 0)) / (fields.length - 1);
  let x = M;
  for (const [label, value, w] of fields) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    gray(90);
    doc.text(label, x, y + 8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    gray(17);
    if (value) doc.text(fit(doc, value, w), x + 1, y + 24);
    doc.setDrawColor(40);
    doc.setLineWidth(0.9);
    doc.line(x, y + 29, x + w, y + 29);
    x += w + gap;
  }
  y += 42;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  gray(90);
  doc.text("Age Division", M, y + 8);
  x = M + 62;
  doc.setFontSize(9.5);
  gray(17);
  for (const [id, label] of DIVISIONS) {
    doc.setDrawColor(60);
    doc.setLineWidth(0.7);
    doc.circle(x + 3.5, y + 5, 3.5, "S");
    if (player.division === id) {
      doc.setFillColor(17, 17, 17);
      doc.circle(x + 3.5, y + 5, 1.9, "F");
    }
    doc.text(label, x + 11, y + 8.3);
    x += 22 + doc.getTextWidth(label);
  }
  y += 24;

  // Tables. Rows shrink to fit what's left of the page; a Pokémon row is a
  // little taller than the rest, for its sprite. If that would make rows too
  // small, Trainer and Energy go side by side.
  const SECTION = 40; // title, column labels and the gap after
  const POKE = 1.25;
  const avail = PAGE_H - M - y;
  const stacked = (avail - 3 * SECTION) / (pokemon.length * POKE + trainers.length + energy.length);
  const sideBySide = (avail - 2 * SECTION) / (pokemon.length * POKE + Math.max(trainers.length, energy.length));
  const split = stacked < 14 && sideBySide > stacked;
  const rowH = Math.min(19, split ? sideBySide : stacked);
  const fs = Math.max(5.5, Math.min(10.5, rowH * 0.56));

  const table = (tx, ty, tw, title, cols, rows, h) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    gray(17);
    doc.text(pdfText(title), tx, ty + 10);
    ty += 16;
    // Column widths: fixed ones as given, the one without a width takes the rest.
    const fixed = cols.reduce((n, c) => n + (c.w || 0), 0);
    const widths = cols.map((c) => c.w || tw - fixed);
    doc.setFontSize(7.5);
    gray(150);
    let cx = tx;
    cols.forEach((c, i) => {
      const lx = c.align === "center" ? cx + widths[i] / 2 : cx + 6;
      doc.text(c.label, lx, ty + 9, { align: c.align === "center" ? "center" : "left" });
      cx += widths[i];
    });
    ty += 14;
    doc.setDrawColor(208);
    doc.setLineWidth(0.6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(fs);
    gray(17);
    for (const row of rows) {
      cx = tx;
      cols.forEach((c, i) => {
        const cw = widths[i];
        doc.rect(cx, ty, cw, h, "S");
        const cell = row[i];
        let textX = cx + 6;
        if (cell && typeof cell === "object" && cell.sprite) {
          const s = cell.sprite;
          const sh = h - 2;
          const sw = Math.min(h * 1.3, (s.w / s.h) * sh);
          const scaledH = Math.min(sh, (s.h / s.w) * sw);
          doc.addImage(s.data, "PNG", cx + 4 + (h * 1.3 - sw) / 2, ty + (h - scaledH) / 2, sw, scaledH);
        }
        if (cell && typeof cell === "object") textX += cell.indent || 0;
        const text = cell && typeof cell === "object" ? cell.text : cell;
        if (text != null && text !== "") {
          const baseline = ty + h / 2 + fs * 0.35;
          if (c.align === "center") doc.text(pdfText(text), cx + cw / 2, baseline, { align: "center" });
          else nameText(doc, text, textX, baseline, cw - (textX - cx) - 4);
        }
        cx += cw;
      });
      ty += h;
    }
    return ty + 10;
  };

  const pokeH = Math.min(24, rowH * POKE);
  const spriteSlot = pokeH * 1.3 + 4;
  y = table(M, y, W, "POKÉMON", [
    { label: "QTY", w: 40 }, { label: "NAME" }, { label: "SET", w: 62 }, { label: "NUM", w: 56 }, { label: "REG", w: 44 },
  ], pokemon.map((c, i) => [
    String(c.count),
    { text: c.name, sprite: sprites[i], indent: sprites[i] ? spriteSlot : 0 },
    c.code || "", c.number || "", c.reg || "",
  ]), pokeH);

  const trainerCols = [{ label: "QTY", w: 40 }, { label: "NAME" }];
  const trainerRows = trainers.map((c) => [String(c.count), c.name]);
  const energyRows = energy.map((c) => [String(c.count), c.name, c.special ? "" : "X", c.special ? "X" : ""]);
  if (split) {
    const half = (W - 14) / 2;
    table(M, y, half, "TRAINER", trainerCols, trainerRows, rowH);
    table(M + half + 14, y, half, "ENERGY", [
      { label: "QTY", w: 34 }, { label: "NAME" }, { label: "BASIC", w: 44, align: "center" }, { label: "SPECIAL", w: 50, align: "center" },
    ], energyRows, rowH);
  } else {
    y = table(M, y, W, "TRAINER", trainerCols, trainerRows, rowH);
    table(M, y, W, "ENERGY", [
      { label: "QTY", w: 40 }, { label: "NAME" }, { label: "BASIC", w: 62, align: "center" }, { label: "SPECIAL", w: 62, align: "center" },
    ], energyRows, rowH);
  }
  return doc;
}

// ── Checklist ────────────────────────────────────────────────────────────────

/**
 * Pokémon and Trainer side by side, Energy (in two columns) across the bottom,
 * like the on-screen checklist this replaced. Laid out at full size first,
 * then scaled down if that wouldn't fit. No bold and no filled areas, to save ink.
 */
export function checklistPdf(deck) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const heading = deck.name || "Deck Checklist";
  doc.setProperties({ title: pdfText(heading) });

  const top = deck.sections.filter((s) => s.kind !== "energy");
  const bottom = deck.sections.filter((s) => s.kind === "energy");

  // Sizes at scale 1
  const BOX = 10, BOX_GAP = 3, PER_LINE = 4;
  const CHECKS_W = PER_LINE * BOX + (PER_LINE - 1) * BOX_GAP + 12;
  const HEAD = 16, TITLE = 22, GAP = 10;
  const rowHeight = (c) => Math.max(26, Math.ceil(c.count / PER_LINE) * (BOX + BOX_GAP) + 8);
  const sectionHeight = (cards, cols = 1) => {
    const per = Math.ceil(cards.length / cols);
    let h = 0;
    for (let col = 0; col < cols; col++) h = Math.max(h, cards.slice(col * per, (col + 1) * per).reduce((n, c) => n + rowHeight(c), 0));
    return HEAD + h + 2;
  };

  // Top sections two to a row; bottom (energy) full width, rows in two columns.
  const topRows = [];
  for (let i = 0; i < top.length; i += 2) topRows.push(top.slice(i, i + 2));
  const needed = TITLE
    + topRows.reduce((n, r) => n + Math.max(...r.map((s) => sectionHeight(s.cards))) + GAP, 0)
    + bottom.reduce((n, s) => n + sectionHeight(s.cards, s.cards.length > 2 ? 2 : 1) + GAP, 0);
  const k = Math.min(1, (PAGE_H - 2 * M) / needed);

  let y = M;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13 * k);
  doc.setTextColor(51);
  doc.text(fit(doc, heading, W), PAGE_W / 2, y + 12 * k, { align: "center" });
  y += TITLE * k;

  const drawSection = (s, x, sy, w, cols) => {
    const color = SECTION_COLORS[s.kind] ?? SECTION_COLORS.other;
    const h = sectionHeight(s.cards, cols) * k;
    doc.setDrawColor(204);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, sy, w, h, 4 * k, 4 * k, "S");
    doc.setDrawColor(...color);
    doc.setLineWidth(1.6 * k);
    doc.line(x, sy + HEAD * k, x + w, sy + HEAD * k);
    doc.setTextColor(...color);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5 * k);
    doc.text(pdfText(s.name.toUpperCase()), x + 6 * k, sy + 11 * k);
    doc.setFont("courier", "normal");
    doc.text(String(total(s.cards)), x + w - 6 * k, sy + 11 * k, { align: "right" });

    const per = Math.ceil(s.cards.length / cols);
    const colW = w / cols;
    for (let col = 0; col < cols; col++) {
      let ry = sy + HEAD * k + 1 * k;
      const cx = x + col * colW;
      s.cards.slice(col * per, (col + 1) * per).forEach((c, i, arr) => {
        const rh = rowHeight(c) * k;
        // Check boxes, four to a line
        const lines = Math.ceil(c.count / PER_LINE);
        const boxesH = lines * (BOX + BOX_GAP) * k - BOX_GAP * k;
        doc.setDrawColor(80);
        doc.setLineWidth(0.8 * k);
        for (let b = 0; b < c.count; b++) {
          const bx = cx + 6 * k + (b % PER_LINE) * (BOX + BOX_GAP) * k;
          const by = ry + (rh - boxesH) / 2 + Math.floor(b / PER_LINE) * (BOX + BOX_GAP) * k;
          doc.roundedRect(bx, by, BOX * k, BOX * k, 1.5 * k, 1.5 * k, "S");
        }
        // Name, and set and number underneath
        const tx = cx + CHECKS_W * k;
        const tw = colW - CHECKS_W * k - 6 * k;
        doc.setTextColor(17);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10 * k);
        const info = [c.code, c.number].filter(Boolean).join(" ");
        nameText(doc, c.name, tx, ry + rh / 2 + (info ? -1 : 3.5) * k, tw);
        if (info) {
          doc.setFont("courier", "normal");
          doc.setFontSize(7.5 * k);
          doc.setTextColor(102);
          doc.text(pdfText(info), tx, ry + rh / 2 + 8.5 * k);
        }
        if (i < arr.length - 1) {
          doc.setDrawColor(232);
          doc.setLineWidth(0.6 * k);
          doc.line(cx + 4 * k, ry + rh, cx + colW - 4 * k, ry + rh);
        }
        ry += rh;
      });
      if (col > 0) {
        doc.setDrawColor(232);
        doc.setLineWidth(0.6 * k);
        doc.line(cx, sy + HEAD * k + 4 * k, cx, sy + h - 4 * k);
      }
    }
    return h;
  };

  const colGap = 10 * k;
  for (const row of topRows) {
    const w = (W - colGap) / 2;
    const h = Math.max(...row.map((s, i) => drawSection(s, M + i * (w + colGap), y, w, 1)));
    y += h + GAP * k;
  }
  for (const s of bottom) y += drawSection(s, M, y, W, s.cards.length > 2 ? 2 : 1) + GAP * k;
  return doc;
}
