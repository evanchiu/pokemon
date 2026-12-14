/**
 * Rebuilds Type Match's data from PokeAPI and partywhale/pokemon-type-icons:
 *
 *   data/type-match/pokemon-data.json   every Pokémon whose typing differs from
 *                                       its species' default (megas, regional forms, ...)
 *   data/type-icons.json                the 18 type icons and colors, also used by
 *                                       the TCG type chart (src/shared/types.js)
 *
 * Usage: node scripts/type-match/build.js   (or: yarn data:type-match)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectPokemon } from './fetch-pokemon.js';
import { fetchTypeIcons } from './fetch-icons.js';
import { writeOutput } from './write-output.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataDir = path.join(projectRoot, 'data');

const build = async () => {
  console.log('Fetching Pokémon type icons...');
  const icons = await fetchTypeIcons();

  console.log('Fetching Pokémon data from PokeAPI (this walks all species + variants, may take a few minutes)...');
  const pokemon = await collectPokemon();

  const written = writeOutput({ pokemon, icons }, { dataDir });
  for (const file of written) console.log(`Wrote ${path.relative(projectRoot, file)}`);
  console.log(`${pokemon.length} Pokémon entries`);
};

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
