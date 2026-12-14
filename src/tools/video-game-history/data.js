/**
 * Video Game History data: every mainline region and game. Edit this file to add
 * a game or region; scripts/fetch-assets.js reads it to download the images
 * (box art needs an entry in its BOXART_ARCHIVE_NAMES).
 *
 * REGIONS: in order of debut. Pokémon are [National Dex number, name, types?];
 *   artwork is /img/artwork/<number>.png.
 * GAMES: in release order. `box` is /img/boxart/<box>; `color` tints the
 *   text shown if the box art is missing; `released` is "YYYY-MM";
 *   `consoles` are ids in CONSOLES; `also` lists later or simultaneous
 *   releases on another console.
 * CONSOLES: in release order, with the year each launched in North America.
 */

export const CONSOLES = [
  { id: "game-boy", short: "Game Boy", name: "Game Boy", year: 1989 },
  { id: "game-boy-color", short: "GBC", name: "Game Boy Color", year: 1998 },
  { id: "game-boy-advance", short: "GBA", name: "Game Boy Advance", year: 2001 },
  { id: "ds", short: "DS", name: "Nintendo DS", year: 2004 },
  { id: "3ds", short: "3DS", name: "Nintendo 3DS", year: 2011 },
  { id: "switch", short: "Switch", name: "Nintendo Switch", year: 2017 },
  { id: "switch-2", short: "Switch 2", name: "Nintendo Switch 2", year: 2025 },
];

export const REGIONS = [
  {
    id: "kanto", name: "Kanto", gen: 1, year: 1998,
    inspiration: "Based on the Kanto region of Japan",
    starters: [
      [1, "Bulbasaur", ["grass", "poison"]],
      [4, "Charmander", ["fire"]],
      [7, "Squirtle", ["water"]],
    ],
    legendaries: [
      [144, "Articuno"],
      [145, "Zapdos"],
      [146, "Moltres"],
      [150, "Mewtwo"],
    ],
    mythical: [
      [151, "Mew"],
    ],
  },
  {
    id: "johto", name: "Johto", gen: 2, year: 2000,
    inspiration: "Based on the Kansai & Tokai regions of Japan",
    starters: [
      [152, "Chikorita", ["grass"]],
      [155, "Cyndaquil", ["fire"]],
      [158, "Totodile", ["water"]],
    ],
    legendaries: [
      [243, "Raikou"],
      [244, "Entei"],
      [245, "Suicune"],
      [249, "Lugia"],
      [250, "Ho-Oh"],
    ],
    mythical: [
      [251, "Celebi"],
    ],
  },
  {
    id: "hoenn", name: "Hoenn", gen: 3, year: 2003,
    inspiration: "Based on the Kyushu region of Japan",
    starters: [
      [252, "Treecko", ["grass"]],
      [255, "Torchic", ["fire"]],
      [258, "Mudkip", ["water"]],
    ],
    legendaries: [
      [377, "Regirock"],
      [378, "Regice"],
      [379, "Registeel"],
      [380, "Latias"],
      [381, "Latios"],
      [382, "Kyogre"],
      [383, "Groudon"],
      [384, "Rayquaza"],
    ],
    mythical: [
      [385, "Jirachi"],
      [386, "Deoxys"],
    ],
  },
  {
    id: "sinnoh", name: "Sinnoh", gen: 4, year: 2007,
    inspiration: "Based on the Hokkaido island of Japan",
    starters: [
      [387, "Turtwig", ["grass"]],
      [390, "Chimchar", ["fire"]],
      [393, "Piplup", ["water"]],
    ],
    legendaries: [
      [480, "Uxie"],
      [481, "Mesprit"],
      [482, "Azelf"],
      [483, "Dialga"],
      [484, "Palkia"],
      [485, "Heatran"],
      [486, "Regigigas"],
      [487, "Giratina"],
      [488, "Cresselia"],
    ],
    mythical: [
      [489, "Phione"],
      [490, "Manaphy"],
      [491, "Darkrai"],
      [492, "Shaymin"],
      [493, "Arceus"],
    ],
  },
  {
    id: "unova", name: "Unova", gen: 5, year: 2011,
    inspiration: "Based on New York City & surrounding area, USA",
    starters: [
      [495, "Snivy", ["grass"]],
      [498, "Tepig", ["fire"]],
      [501, "Oshawott", ["water"]],
    ],
    legendaries: [
      [638, "Cobalion"],
      [639, "Terrakion"],
      [640, "Virizion"],
      [641, "Tornadus"],
      [642, "Thundurus"],
      [643, "Reshiram"],
      [644, "Zekrom"],
      [645, "Landorus"],
      [646, "Kyurem"],
    ],
    mythical: [
      [494, "Victini"],
      [647, "Keldeo"],
      [648, "Meloetta"],
      [649, "Genesect"],
    ],
  },
  {
    id: "kalos", name: "Kalos", gen: 6, year: 2013,
    inspiration: "Based on northern France",
    starters: [
      [650, "Chespin", ["grass"]],
      [653, "Fennekin", ["fire"]],
      [656, "Froakie", ["water"]],
    ],
    starterNote: "Legends: Z-A instead offers Chikorita, Tepig & Totodile",
    legendaries: [
      [716, "Xerneas"],
      [717, "Yveltal"],
      [718, "Zygarde"],
    ],
    mythical: [
      [719, "Diancie"],
      [720, "Hoopa"],
      [721, "Volcanion"],
    ],
  },
  {
    id: "alola", name: "Alola", gen: 7, year: 2016,
    inspiration: "Based on Hawaii, USA",
    starters: [
      [722, "Rowlet", ["grass", "flying"]],
      [725, "Litten", ["fire"]],
      [728, "Popplio", ["water"]],
    ],
    legendaries: [
      [785, "Tapu Koko"],
      [786, "Tapu Lele"],
      [787, "Tapu Bulu"],
      [788, "Tapu Fini"],
      [789, "Cosmog"],
      [791, "Solgaleo"],
      [792, "Lunala"],
      [800, "Necrozma"],
    ],
    mythical: [
      [801, "Magearna"],
      [802, "Marshadow"],
      [807, "Zeraora"],
      [808, "Meltan"],
      [809, "Melmetal"],
    ],
  },
  {
    id: "galar", name: "Galar", gen: 8, year: 2019,
    inspiration: "Based on Great Britain",
    starters: [
      [810, "Grookey", ["grass"]],
      [813, "Scorbunny", ["fire"]],
      [816, "Sobble", ["water"]],
    ],
    legendaries: [
      [888, "Zacian"],
      [889, "Zamazenta"],
      [890, "Eternatus"],
      [891, "Kubfu"],
      [892, "Urshifu"],
      [894, "Regieleki"],
      [895, "Regidrago"],
      [896, "Glastrier"],
      [897, "Spectrier"],
      [898, "Calyrex"],
    ],
    mythical: [
      [893, "Zarude"],
    ],
  },
  {
    id: "paldea", name: "Paldea", gen: 9, year: 2022,
    inspiration: "Based on the Iberian Peninsula (Spain & Portugal)",
    starters: [
      [906, "Sprigatito", ["grass"]],
      [909, "Fuecoco", ["fire"]],
      [912, "Quaxly", ["water"]],
    ],
    legendaries: [
      [1007, "Koraidon"],
      [1008, "Miraidon"],
      [1001, "Wo-Chien"],
      [1002, "Chien-Pao"],
      [1003, "Ting-Lu"],
      [1004, "Chi-Yu"],
      [1009, "Walking Wake"],
      [1010, "Iron Leaves"],
      [1020, "Gouging Fire"],
      [1021, "Raging Bolt"],
      [1022, "Iron Boulder"],
      [1023, "Iron Crown"],
      [1014, "Okidogi"],
      [1015, "Munkidori"],
      [1016, "Fezandipiti"],
      [1017, "Ogerpon"],
      [1024, "Terapagos"],
    ],
    mythical: [
      [1025, "Pecharunt"],
    ],
  },
];

export const GAMES = [
  {title: "Pokémon Red", box: "red.png", color: "#c94c1c", released: "1998-09", region: "kanto", gen: 1, consoles: ["game-boy"]},
  {title: "Pokémon Blue", box: "blue.png", color: "#3a7ec9", released: "1998-09", region: "kanto", gen: 1, consoles: ["game-boy"]},
  {title: "Pokémon Yellow", box: "yellow.png", color: "#b09020", released: "1999-10", region: "kanto", gen: 1, consoles: ["game-boy"]},
  {title: "FireRed", box: "firered.png", color: "#c94c1c", released: "2004-09", region: "kanto", gen: 3, consoles: ["game-boy-advance"], also: [{console: "switch", released: "2026-02", note: "Also released on Nintendo Switch, Feb 2026 (digital only; also plays on Switch 2)"}]},
  {title: "LeafGreen", box: "leafgreen.png", color: "#5a9e4a", released: "2004-09", region: "kanto", gen: 3, consoles: ["game-boy-advance"], also: [{console: "switch", released: "2026-02", note: "Also released on Nintendo Switch, Feb 2026 (digital only; also plays on Switch 2)"}]},
  {title: "Let's Go Pikachu", box: "letsgopikachu.png", color: "#b09020", released: "2018-11", region: "kanto", gen: 7, consoles: ["switch"]},
  {title: "Let's Go Eevee", box: "letsgoeevee.png", color: "#8a6a30", released: "2018-11", region: "kanto", gen: 7, consoles: ["switch"]},
  {title: "Pokémon Gold", box: "gold.png", color: "#b09020", released: "2000-10", region: "johto", gen: 2, consoles: ["game-boy-color"]},
  {title: "Pokémon Silver", box: "silver.png", color: "#5a6e8a", released: "2000-10", region: "johto", gen: 2, consoles: ["game-boy-color"]},
  {title: "Pokémon Crystal", box: "crystal.png", color: "#4a8e9e", released: "2001-07", region: "johto", gen: 2, consoles: ["game-boy-color"]},
  {title: "HeartGold", box: "heartgold.jpg", color: "#b09020", released: "2010-03", region: "johto", gen: 4, consoles: ["ds"]},
  {title: "SoulSilver", box: "soulsilver.jpg", color: "#5a6e8a", released: "2010-03", region: "johto", gen: 4, consoles: ["ds"]},
  {title: "Pokémon Ruby", box: "ruby.png", color: "#c94c1c", released: "2003-03", region: "hoenn", gen: 3, consoles: ["game-boy-advance"]},
  {title: "Pokémon Sapphire", box: "sapphire.png", color: "#3a7ec9", released: "2003-03", region: "hoenn", gen: 3, consoles: ["game-boy-advance"]},
  {title: "Pokémon Emerald", box: "emerald.jpg", color: "#5a9e4a", released: "2005-05", region: "hoenn", gen: 3, consoles: ["game-boy-advance"]},
  {title: "Omega Ruby", box: "omegaruby.png", color: "#c94c1c", released: "2014-11", region: "hoenn", gen: 6, consoles: ["3ds"]},
  {title: "Alpha Sapphire", box: "alphasapphire.png", color: "#3a7ec9", released: "2014-11", region: "hoenn", gen: 6, consoles: ["3ds"]},
  {title: "Pokémon Diamond", box: "diamond.jpg", color: "#7070c0", released: "2007-04", region: "sinnoh", gen: 4, consoles: ["ds"]},
  {title: "Pokémon Pearl", box: "pearl.jpg", color: "#d0a0d0", released: "2007-04", region: "sinnoh", gen: 4, consoles: ["ds"]},
  {title: "Pokémon Platinum", box: "platinum.png", color: "#5a6e8a", released: "2009-03", region: "sinnoh", gen: 4, consoles: ["ds"]},
  {title: "Brilliant Diamond", box: "brilliantdiamond.png", color: "#7070c0", released: "2021-11", region: "sinnoh", gen: 8, consoles: ["switch"]},
  {title: "Shining Pearl", box: "shiningpearl.png", color: "#d0a0d0", released: "2021-11", region: "sinnoh", gen: 8, consoles: ["switch"]},
  {title: "Legends: Arceus", box: "legendsarceus.png", color: "#b09020", released: "2022-01", region: "sinnoh", gen: 8, consoles: ["switch"]},
  {title: "Pokémon Black", box: "black.png", color: "#303050", released: "2011-03", region: "unova", gen: 5, consoles: ["ds"]},
  {title: "Pokémon White", box: "white.png", color: "#606090", released: "2011-03", region: "unova", gen: 5, consoles: ["ds"]},
  {title: "Black 2", box: "black2.png", color: "#303050", released: "2012-10", region: "unova", gen: 5, consoles: ["ds"]},
  {title: "White 2", box: "white2.png", color: "#606090", released: "2012-10", region: "unova", gen: 5, consoles: ["ds"]},
  {title: "Pokémon X", box: "x.png", color: "#5040c9", released: "2013-10", region: "kalos", gen: 6, consoles: ["3ds"]},
  {title: "Pokémon Y", box: "y.png", color: "#c94080", released: "2013-10", region: "kalos", gen: 6, consoles: ["3ds"]},
  {title: "Legends: Z-A", box: "legendsza.png", color: "#e070a0", released: "2025-10", region: "kalos", gen: 9, consoles: ["switch"], also: [{console: "switch-2", released: "2025-10", note: "Nintendo Switch 2 Edition released the same day, with improved performance"}]},
  {title: "Pokémon Sun", box: "sun.png", color: "#f0b030", released: "2016-11", region: "alola", gen: 7, consoles: ["3ds"]},
  {title: "Pokémon Moon", box: "moon.png", color: "#3a7ec9", released: "2016-11", region: "alola", gen: 7, consoles: ["3ds"]},
  {title: "Ultra Sun", box: "ultrasun.png", color: "#f0b030", released: "2017-11", region: "alola", gen: 7, consoles: ["3ds"]},
  {title: "Ultra Moon", box: "ultramoon.png", color: "#3a7ec9", released: "2017-11", region: "alola", gen: 7, consoles: ["3ds"]},
  {title: "Pokémon Sword", box: "sword.png", color: "#4060d0", released: "2019-11", region: "galar", gen: 8, consoles: ["switch"]},
  {title: "Pokémon Shield", box: "shield.png", color: "#e04060", released: "2019-11", region: "galar", gen: 8, consoles: ["switch"]},
  {title: "Pokémon Scarlet", box: "scarlet.png", color: "#d04030", released: "2022-11", region: "paldea", gen: 9, consoles: ["switch"]},
  {title: "Pokémon Violet", box: "violet.png", color: "#3080c0", released: "2022-11", region: "paldea", gen: 9, consoles: ["switch"]},
];
