/**
 * Every mainline game the planner covers, oldest first.
 *
 *   id         URL/file slug; data/dex-box-planner/dex/<id>.json and data/dex-box-planner/flags/<id>.json
 *   versionGroups  PokeAPI version groups whose encounters count for this game
 *                  (DLC groups included)
 *   versions   the paired versions, each with the PokeAPI version names that
 *              count as that version (DLC versions too). One entry for
 *              single-version games, so no exclusives.
 *   dexes      PokeAPI pokedex names in Living Dex order, with a short letter
 *   boxes      PC boxes in the game and slots per box (cols × rows on screen)
 *   debut      national-number range of species that debuted in this game,
 *              for the "New in …" filter; null when it introduced none
 *   derive     true when PokeAPI has encounter data to derive flags from;
 *              otherwise flags come from data/dex-box-planner/flags/<id>.json alone
 *   breeding   false for games without a Day Care / picnic
 */

/** Triangle colour per version, and its text colour ("ink"). */
const COLORS = {
  red: "#d63a3a", blue: "#3a6fd6", yellow: ["#f2c21a", "#1b1130"],
  gold: ["#d4a62a", "#1b1130"], silver: ["#b4bcc8", "#1b1130"], crystal: ["#5ec4d6", "#1b1130"],
  ruby: "#c0283a", sapphire: "#2a5fc0", emerald: "#24a05e",
  firered: "#e0552a", leafgreen: "#3f9a32",
  diamond: "#5a7fd0", pearl: ["#e6a6c4", "#1b1130"], platinum: ["#a8adb8", "#1b1130"],
  heartgold: ["#e0b030", "#1b1130"], soulsilver: ["#b8c0d0", "#1b1130"],
  black: "#0d0d12", white: ["#f2f2f6", "#1b1130"], "black-2": "#0d0d12", "white-2": ["#f2f2f6", "#1b1130"],
  x: "#2a63c8", y: "#d0283a", "omega-ruby": "#c8283a", "alpha-sapphire": "#2a58c8",
  sun: "#ea7a12", moon: "#5b45c8", "ultra-sun": "#e8661a", "ultra-moon": "#6a3ac8",
  "lets-go-pikachu": ["#f2c21a", "#1b1130"], "lets-go-eevee": "#a86c36",
  sword: "#2a86d6", shield: "#c8306a",
  "brilliant-diamond": "#3f6fd8", "shining-pearl": "#d06c9c",
  "legends-arceus": "#b08d4a", scarlet: "#d63a3a", violet: "#8a4fd6", "legends-za": "#2f9e78",
};

const v = (id, name, short, pokeapi = [id]) => {
  const [color, ink = "#fff"] = [].concat(COLORS[id]);
  return { id, name, short, color, ink, pokeapi };
};

const BOX = {
  gen1: { count: 12, perBox: 20, cols: 5, rows: 4 },
  gen2: { count: 14, perBox: 20, cols: 5, rows: 4 },
  gen3: { count: 14, perBox: 30, cols: 6, rows: 5 },
  gen4: { count: 18, perBox: 30, cols: 6, rows: 5 },
  gen5: { count: 24, perBox: 30, cols: 6, rows: 5 },
  gen6: { count: 31, perBox: 30, cols: 6, rows: 5 },
  gen7: { count: 32, perBox: 30, cols: 6, rows: 5 },
  switch32: { count: 32, perBox: 30, cols: 6, rows: 5 },
  bdsp: { count: 40, perBox: 30, cols: 6, rows: 5 },
};

export const GAMES = [
  {
    id: "red-blue", name: "Red & Blue", gen: 1, year: 1998,
    versions: [v("red", "Red", "R"), v("blue", "Blue", "B")],
    dexes: [{ id: "kanto", label: "Kanto", letter: "K" }],
    boxes: BOX.gen1, debut: [1, 151], derive: true, breeding: false,
  },
  {
    id: "yellow", name: "Yellow", gen: 1, year: 1999,
    versions: [v("yellow", "Yellow", "Y")],
    dexes: [{ id: "kanto", label: "Kanto", letter: "K" }],
    boxes: BOX.gen1, debut: null, derive: true, breeding: false,
  },
  {
    id: "gold-silver", name: "Gold & Silver", gen: 2, year: 2000,
    versions: [v("gold", "Gold", "G"), v("silver", "Silver", "S")],
    dexes: [{ id: "original-johto", label: "Johto", letter: "J" }],
    boxes: BOX.gen2, debut: [152, 251], derive: true,
  },
  {
    id: "crystal", name: "Crystal", gen: 2, year: 2001,
    versions: [v("crystal", "Crystal", "C")],
    dexes: [{ id: "original-johto", label: "Johto", letter: "J" }],
    boxes: BOX.gen2, debut: null, derive: true,
  },
  {
    id: "ruby-sapphire", name: "Ruby & Sapphire", gen: 3, year: 2003,
    versions: [v("ruby", "Ruby", "R"), v("sapphire", "Sapphire", "S")],
    dexes: [{ id: "hoenn", label: "Hoenn", letter: "H" }],
    boxes: BOX.gen3, debut: [252, 386], derive: true,
  },
  {
    id: "firered-leafgreen", name: "FireRed & LeafGreen", gen: 3, year: 2004,
    versions: [v("firered", "FireRed", "FR"), v("leafgreen", "LeafGreen", "LG")],
    dexes: [{ id: "kanto", label: "Kanto", letter: "K" }],
    boxes: BOX.gen3, debut: null, derive: true,
  },
  {
    id: "emerald", name: "Emerald", gen: 3, year: 2005,
    versions: [v("emerald", "Emerald", "E")],
    dexes: [{ id: "hoenn", label: "Hoenn", letter: "H" }],
    boxes: BOX.gen3, debut: null, derive: true,
  },
  {
    id: "diamond-pearl", name: "Diamond & Pearl", gen: 4, year: 2007,
    versions: [v("diamond", "Diamond", "D"), v("pearl", "Pearl", "P")],
    dexes: [{ id: "original-sinnoh", label: "Sinnoh", letter: "S" }],
    boxes: BOX.gen4, debut: [387, 493], derive: true,
  },
  {
    id: "platinum", name: "Platinum", gen: 4, year: 2009,
    versions: [v("platinum", "Platinum", "Pt")],
    dexes: [{ id: "extended-sinnoh", label: "Sinnoh", letter: "S" }],
    boxes: BOX.gen4, debut: null, derive: true,
  },
  {
    id: "heartgold-soulsilver", name: "HeartGold & SoulSilver", gen: 4, year: 2010,
    versions: [v("heartgold", "HeartGold", "HG"), v("soulsilver", "SoulSilver", "SS")],
    dexes: [{ id: "updated-johto", label: "Johto", letter: "J" }],
    boxes: BOX.gen4, debut: null, derive: true,
  },
  {
    id: "black-white", name: "Black & White", gen: 5, year: 2011,
    versions: [v("black", "Black", "B"), v("white", "White", "W")],
    dexes: [{ id: "original-unova", label: "Unova", letter: "U" }],
    boxes: BOX.gen5, debut: [494, 649], derive: true,
  },
  {
    id: "black-2-white-2", name: "Black 2 & White 2", gen: 5, year: 2012,
    versions: [v("black-2", "Black 2", "B2"), v("white-2", "White 2", "W2")],
    dexes: [{ id: "updated-unova", label: "Unova", letter: "U" }],
    boxes: BOX.gen5, debut: null, derive: true,
  },
  {
    id: "x-y", name: "X & Y", gen: 6, year: 2013,
    versions: [v("x", "X", "X"), v("y", "Y", "Y")],
    dexes: [
      { id: "kalos-central", label: "Central Kalos", letter: "Ce" },
      { id: "kalos-coastal", label: "Coastal Kalos", letter: "Co" },
      { id: "kalos-mountain", label: "Mountain Kalos", letter: "Mo" },
    ],
    boxes: BOX.gen6, debut: [650, 721], derive: true,
  },
  {
    id: "omega-ruby-alpha-sapphire", name: "Omega Ruby & Alpha Sapphire", gen: 6, year: 2014,
    versions: [v("omega-ruby", "Omega Ruby", "OR"), v("alpha-sapphire", "Alpha Sapphire", "AS")],
    dexes: [{ id: "updated-hoenn", label: "Hoenn", letter: "H" }],
    boxes: BOX.gen6, debut: null, derive: true,
  },
  {
    id: "sun-moon", name: "Sun & Moon", gen: 7, year: 2016,
    versions: [v("sun", "Sun", "S"), v("moon", "Moon", "M")],
    dexes: [{ id: "original-alola", label: "Alola", letter: "A" }],
    boxes: BOX.gen7, debut: [722, 802], derive: true,
  },
  {
    id: "ultra-sun-ultra-moon", name: "Ultra Sun & Ultra Moon", gen: 7, year: 2017,
    versions: [v("ultra-sun", "Ultra Sun", "US"), v("ultra-moon", "Ultra Moon", "UM")],
    dexes: [{ id: "updated-alola", label: "Alola", letter: "A" }],
    boxes: BOX.gen7, debut: [803, 807], derive: true,
  },
  {
    id: "lets-go", name: "Let's Go, Pikachu! & Let's Go, Eevee!", gen: 7, year: 2018,
    versions: [v("lets-go-pikachu", "Let's Go, Pikachu!", "P"), v("lets-go-eevee", "Let's Go, Eevee!", "E")],
    dexes: [{ id: "letsgo-kanto", label: "Kanto", letter: "K" }],
    // One Pokémon Box holding 1,000, not numbered boxes.
    boxes: { count: 1, perBox: 1000, cols: 6, rows: null, single: "Pokémon Box" },
    debut: null, derive: true, breeding: false,
  },
  {
    id: "sword-shield", name: "Sword & Shield", gen: 8, year: 2019,
    versions: [
      v("sword", "Sword", "Sw", ["sword", "the-isle-of-armor-sword", "the-crown-tundra-sword"]),
      v("shield", "Shield", "Sh", ["shield", "the-isle-of-armor-shield", "the-crown-tundra-shield"]),
    ],
    dexes: [
      { id: "galar", label: "Galar", letter: "G" },
      { id: "isle-of-armor", label: "Isle of Armor", letter: "I" },
      { id: "crown-tundra", label: "Crown Tundra", letter: "C" },
    ],
    boxes: BOX.switch32, debut: [810, 898], derive: true,
  },
  {
    id: "brilliant-diamond-shining-pearl", name: "Brilliant Diamond & Shining Pearl", gen: 8, year: 2021,
    versions: [v("brilliant-diamond", "Brilliant Diamond", "BD"), v("shining-pearl", "Shining Pearl", "SP")],
    dexes: [{ id: "original-sinnoh", label: "Sinnoh", letter: "S" }],
    boxes: BOX.bdsp, debut: null, derive: false,
  },
  {
    id: "legends-arceus", name: "Legends: Arceus", gen: 8, year: 2022,
    versions: [v("legends-arceus", "Legends: Arceus", "LA")],
    dexes: [{ id: "hisui", label: "Hisui", letter: "H" }],
    // Pastures rather than boxes.
    boxes: { ...BOX.switch32, label: "Pasture" },
    debut: [899, 905], derive: false, breeding: false,
  },
  {
    id: "scarlet-violet", name: "Scarlet & Violet", gen: 9, year: 2022,
    versions: [v("scarlet", "Scarlet", "S"), v("violet", "Violet", "V")],
    dexes: [
      { id: "paldea", label: "Paldea", letter: "P" },
      { id: "kitakami", label: "Kitakami", letter: "K" },
      { id: "blueberry", label: "Blueberry", letter: "B" },
    ],
    boxes: BOX.switch32, debut: [906, 1025], derive: false,
  },
  {
    id: "legends-z-a", name: "Legends: Z-A", gen: 9, year: 2025,
    versions: [v("legends-za", "Legends: Z-A", "ZA")],
    dexes: [
      { id: "lumiose-city", label: "Lumiose City", letter: "L" },
      { id: "hyperspace", label: "Hyperspace Lumiose", letter: "H" },
    ],
    boxes: BOX.switch32, debut: null, derive: false, breeding: false,
  },
];

export const DEFAULT_GAME = "scarlet-violet";
