import fs from 'node:fs';
import path from 'node:path';
import { TYPE_ORDER } from './types.js';

/**
 * Writes the Pokémon list (one entry per line, so diffs stay readable) and the
 * type icons, keyed by type in TYPE_ORDER. Returns the files written.
 */
export const writeOutput = ({ pokemon, icons }, { dataDir }) => {
  const pokemonPath = path.join(dataDir, 'type-match', 'pokemon-data.json');
  const iconsPath = path.join(dataDir, 'type-icons.json');
  fs.mkdirSync(path.dirname(pokemonPath), { recursive: true });

  fs.writeFileSync(pokemonPath, `{"pokemon": [\n${pokemon.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);

  const iconsByType = Object.fromEntries(
    TYPE_ORDER.map((type) => [type, { color: icons[type].color, svg: icons[type].svgInner }])
  );
  fs.writeFileSync(iconsPath, `${JSON.stringify(iconsByType, null, 1)}\n`);

  return [pokemonPath, iconsPath];
};
