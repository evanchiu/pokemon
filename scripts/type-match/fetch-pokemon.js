import { fetchJson, batchMap } from './http.js';

const BATCH_SIZE = 20;
const SPECIES_LIST_URL = 'https://pokeapi.co/api/v2/pokemon-species?limit=1000';

const idFromUrl = (url) => Number(url.split('/').filter(Boolean).pop());

const typesKey = (types) => types.slice().sort().join(',');

const englishName = (namesEntries) => {
  const entry = namesEntries.find((candidate) => candidate.language.name === 'en');
  return entry ? entry.name : null;
};

const prettifyName = (slug) =>
  slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const fetchAllSpecies = async () => {
  const species = [];
  let nextUrl = SPECIES_LIST_URL;

  while (nextUrl) {
    const page = await fetchJson(nextUrl);
    species.push(...page.results);
    nextUrl = page.next;
  }

  return species;
};

// A non-default variety is only included if its type set differs from its
// species' default variety (e.g. Mega Charizard X is fire/dragon vs base
// Charizard's fire/flying, so it's kept; Mega Charizard Y shares the base
// typing, so it's dropped).
export const shouldIncludeVariant = (defaultTypes, variantTypes, isDefault) =>
  isDefault || typesKey(variantTypes) !== typesKey(defaultTypes);

const spriteFor = (pokemon) =>
  pokemon.sprites?.other?.['official-artwork']?.front_default ||
  pokemon.sprites?.front_default ||
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png';

export const collectPokemon = async () => {
  const species = await fetchAllSpecies();

  const speciesDetails = await batchMap(species, BATCH_SIZE, (entry) => fetchJson(entry.url));

  const speciesById = new Map(
    speciesDetails.map((detail) => [
      detail.id,
      { name: englishName(detail.names) || prettifyName(detail.name) }
    ])
  );

  const allVarieties = speciesDetails.flatMap((detail) =>
    detail.varieties.map((variety) => ({
      speciesId: detail.id,
      isDefault: variety.is_default,
      name: variety.pokemon.name,
      url: variety.pokemon.url
    }))
  );

  const varietyPokemon = await batchMap(allVarieties, BATCH_SIZE, (variety) => fetchJson(variety.url));

  const combined = allVarieties.map((variety, index) => {
    const pokemon = varietyPokemon[index];
    return {
      speciesId: variety.speciesId,
      isDefault: variety.isDefault,
      id: pokemon.id,
      slug: pokemon.name,
      types: pokemon.types.map((slot) => slot.type.name).sort(),
      sprite: spriteFor(pokemon),
      formUrl: pokemon.forms[0]?.url
    };
  });

  const bySpecies = new Map();
  for (const entry of combined) {
    if (!bySpecies.has(entry.speciesId)) {
      bySpecies.set(entry.speciesId, []);
    }
    bySpecies.get(entry.speciesId).push(entry);
  }

  const kept = [];
  for (const entries of bySpecies.values()) {
    const defaultEntry = entries.find((entry) => entry.isDefault) || entries[0];
    for (const entry of entries) {
      if (shouldIncludeVariant(defaultEntry.types, entry.types, entry.isDefault)) {
        kept.push(entry);
      }
    }
  }

  const formDetails = await batchMap(kept, BATCH_SIZE, (entry) =>
    entry.formUrl ? fetchJson(entry.formUrl) : Promise.resolve(null)
  );

  return kept
    .map((entry, index) => {
      const form = formDetails[index];
      const formName = form ? englishName(form.names) : null;
      const displayName = entry.isDefault
        ? speciesById.get(entry.speciesId).name
        : formName || prettifyName(entry.slug);

      return {
        id: entry.id,
        dex: entry.speciesId,
        name: displayName,
        slug: entry.slug,
        types: entry.types,
        sprite: entry.sprite
      };
    })
    .sort((left, right) => left.id - right.id);
};
