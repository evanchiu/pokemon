/**
 * Super Effective Types (from poke.roxtar.co): for each of the 18 types, the types it's
 * weak to (attack with these) and the types it's strong against (use it
 * against these), sized to fit one screen.
 */
import "./super-effective-types.css";
import { TYPE_ORDER, typeColor, typeIcon, ensureTypeIconSprite } from "../../shared/types.js";

const TC_DATA = {
  grass:    { vuln: ["fire", "ice", "poison", "flying", "bug"],          strong: ["water", "ground", "rock"] },
  bug:      { vuln: ["fire", "flying", "rock"],                          strong: ["grass", "psychic", "dark"] },
  fire:     { vuln: ["water", "ground", "rock"],                         strong: ["grass", "ice", "bug", "steel"] },
  water:    { vuln: ["grass", "electric"],                               strong: ["fire", "ground", "rock"] },
  ice:      { vuln: ["fire", "fighting", "rock", "steel"],               strong: ["grass", "ground", "flying", "dragon"] },
  electric: { vuln: ["ground"],                                          strong: ["water", "flying"] },
  psychic:  { vuln: ["bug", "dark", "ghost"],                            strong: ["fighting", "poison"] },
  poison:   { vuln: ["psychic", "ground"],                               strong: ["grass", "fairy"] },
  fairy:    { vuln: ["poison", "steel"],                                 strong: ["fighting", "dragon", "dark"] },
  fighting: { vuln: ["psychic", "fairy", "flying"],                      strong: ["ice", "rock", "dark", "steel", "normal"] },
  rock:     { vuln: ["grass", "water", "fighting", "ground", "steel"],   strong: ["fire", "ice", "bug", "flying"] },
  ground:   { vuln: ["grass", "water", "ice"],                           strong: ["fire", "electric", "poison", "rock", "steel"] },
  dark:     { vuln: ["bug", "fairy", "fighting"],                        strong: ["psychic", "ghost"] },
  ghost:    { vuln: ["ghost", "dark"],                                   strong: ["psychic", "ghost"] },
  steel:    { vuln: ["fire", "fighting", "ground"],                      strong: ["ice", "fairy", "rock"] },
  dragon:   { vuln: ["ice", "fairy", "dragon"],                          strong: ["dragon"] },
  flying:   { vuln: ["ice", "electric", "rock"],                         strong: ["grass", "fighting", "bug"] },
  normal:   { vuln: ["fighting"],                                        strong: [] },
};

const tcSort = (arr) => arr.slice().sort((a, b) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b));
const tcChip = (type, large) =>
  `<span class="tc-chip${large ? " tc-chip--lg" : ""}" style="--type-bg:${typeColor(type)}" title="${type[0].toUpperCase() + type.slice(1)}">${typeIcon(type, "tc-icon")}</span>`;

export function mount(el) {
  ensureTypeIconSprite();
  el.innerHTML = `
  <div class="typechart-wrap">
    <header class="tc-header">
      <h1>Super Effective Types</h1>
    </header>
    <div class="tc-colhead">
      <span class="tc-att">◄ Attack&nbsp;With</span>
      <span class="tc-mid">TYPE</span>
      <span class="tc-use">Use&nbsp;Against ►</span>
    </div>
    <div class="tc-rows">${TYPE_ORDER.map((type) => `
      <div class="tc-row" style="--row-bg:${typeColor(type)}">
        <div class="tc-bgname">${type}</div>
        <div class="tc-cluster left">${tcSort(TC_DATA[type].vuln).map((t) => tcChip(t)).join("")}</div>
        <div class="tc-center">${tcChip(type, true)}</div>
        <div class="tc-cluster right">${tcSort(TC_DATA[type].strong).map((t) => tcChip(t)).join("")}</div>
      </div>`).join("")}
    </div>
  </div>`;
}
