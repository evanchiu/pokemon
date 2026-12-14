import { fetchText, batchMap } from './http.js';
import { TYPE_ORDER } from './types.js';

const ICON_BASE_URL = 'https://raw.githubusercontent.com/partywhale/pokemon-type-icons/main/icons';
const CLASS_RULE_RE = /\.cls-(\d+)\s*\{\s*fill:\s*(#[0-9a-fA-F]{3,6})\s*;?\s*\}/g;
const BACKGROUND_CIRCLE_RE = /<circle class="(cls-\d+)" cx="128" cy="128" r="128"\/>/;

const hexToRgb = (hex) => {
  const normalized = hex.length === 4
    ? `#${[...hex.slice(1)].map((c) => c + c).join('')}`
    : hex;
  const value = normalized.slice(1);
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
};

const isNearWhite = (hex) => hexToRgb(hex).every((channel) => channel >= 240);

const parseClassColors = (svgText) => {
  const colors = {};
  let match;
  while ((match = CLASS_RULE_RE.exec(svgText))) {
    colors[`cls-${match[1]}`] = match[2].toLowerCase();
  }
  return colors;
};

// Each source SVG is a background <circle> plus glyph <path>/<circle>
// elements, all colored via CSS classes defined in a <style> block. We
// classify every class relative to the background color and re-render as
// literal fills so the glyph can be inlined without its own <style>/<defs>:
//   - near-white classes (catches both literal #fff and near-white like
//     ice.svg's #fbfdfd) become the foreground glyph, forced to pure #fff.
//   - classes matching the background hex EXACTLY (not fuzzy-close) are
//     "cutouts" that must always show the chip's real background, e.g.
//     Dragon's wing details and Normal's inner blob reuse the same CSS
//     class as the background circle. These become fill="var(--type-bg)".
//   - everything else is an accent shade (e.g. Ghost's lighter purple eyes,
//     Fairy's wing highlight) and is preserved as its literal hex.
const parseTypeIcon = (svgText) => {
  const classColors = parseClassColors(svgText);
  const backgroundMatch = svgText.match(BACKGROUND_CIRCLE_RE);
  if (!backgroundMatch) {
    throw new Error('Could not locate background circle in type icon SVG');
  }

  const backgroundClass = backgroundMatch[1];
  const backgroundHex = classColors[backgroundClass];

  const body = svgText
    .replace(/<\?xml[^>]*\?>\s*/, '')
    .replace(/<svg[^>]*>/, '')
    .replace('</svg>', '')
    .replace(/<defs>[\s\S]*?<\/defs>\s*/, '')
    .replace(backgroundMatch[0], '')
    .trim()
    .replace(/class="(cls-\d+)"/g, (_, cls) => {
      const hex = classColors[cls];
      if (isNearWhite(hex)) {
        return 'fill="#fff"';
      }
      if (hex === backgroundHex) {
        return 'fill="var(--type-bg)"';
      }
      return `fill="${hex}"`;
    });

  return { color: backgroundHex, svgInner: body };
};

export const fetchTypeIcons = async () => {
  const results = await batchMap(TYPE_ORDER, TYPE_ORDER.length, async (type) => {
    const svgText = await fetchText(`${ICON_BASE_URL}/${type}.svg`);
    return [type, parseTypeIcon(svgText)];
  });

  return Object.fromEntries(results);
};
