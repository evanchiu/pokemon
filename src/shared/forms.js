/**
 * Which alternate form a TCG card shows, for picking its sprite. Shared by
 * scripts/fetch-assets.js, which downloads each form's sprite and writes
 * img/sprites/forms.json ({ "<dex>-<form>": <PokeAPI id> }), and Decklist,
 * which reads that file.
 */

/**
 * The PokeAPI form suffix a card name implies, or null for the regular form:
 *   "Mega Charizard X ex" → "mega-x"   "Mega Kangaskhan ex", "M Rayquaza-EX" → "mega"
 *   "Primal Kyogre-EX"    → "primal"
 */
export function formOf(name) {
  const m = name.match(/^(Mega|M|Primal) .+?(?: ([XYZ]))?(?: ex|-EX)$/);
  if (!m) return null;
  if (m[1] === "Primal") return "primal";
  return m[2] ? `mega-${m[2].toLowerCase()}` : "mega";
}

/** The forms.json key for a card: "115-mega", or null for the regular form. */
export function formKey(name, dex) {
  const form = dex ? formOf(name) : null;
  return form ? `${dex}-${form}` : null;
}
