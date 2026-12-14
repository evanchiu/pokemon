/**
 * The 18 types, in TCG order (Grass, Bug, Fire, ... Normal), with their colors
 * and icons from partywhale/pokemon-type-icons (MIT). data/type-icons.json is
 * written by scripts/type-match/build.js.
 *
 * Icons are an inline SVG sprite: call ensureTypeIconSprite() once, then use
 * typeIcon(name). Parts of a glyph that show the chip's background use
 * fill="var(--type-bg)", so set --type-bg on the chip (typeStyle(name) does).
 */
import icons from "../../data/type-icons.json";

export const TYPE_ORDER = Object.keys(icons);
export const typeColor = (name) => icons[name.toLowerCase()]?.color;
export const typeStyle = (name) => `--type-bg:${typeColor(name)}`;
export const typeIcon = (name, cls = "type-icon") =>
  `<svg class="${cls}" aria-hidden="true"><use href="#type-icon-${name.toLowerCase()}"></use></svg>`;

export function ensureTypeIconSprite() {
  if (document.getElementById("type-icon-sprite")) return;
  const symbols = TYPE_ORDER.map(
    (t) => `<symbol id="type-icon-${t}" viewBox="0 0 256 256">${icons[t].svg}</symbol>`,
  ).join("");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<svg id="type-icon-sprite" style="display:none" aria-hidden="true">${symbols}</svg>`,
  );
}
