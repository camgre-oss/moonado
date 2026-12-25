// Game data: everything you tune for balance lives here.

// Funnel radius (m) needed for each category F0..F5. MOON_R is the final goal.
export const CATS = [0, 2.6, 4.2, 6.8, 11, 17];
export const MOON_R = 23;
export const R0 = 1.7;

// tier: category needed · rad: footprint · val: money · g: growth · flee: runs away
export const TYPES = {
  chicken:   { tier: 0, rad: .5,  val: 10,   g: 0.13, flee: 4.2 },
  pumpkin:   { tier: 0, rad: .6,  val: 8,    g: 0.1 },
  hay:       { tier: 0, rad: .9,  val: 12,   g: 0.14 },
  bush:      { tier: 0, rad: .9,  val: 6,    g: 0.09 },
  fence:     { tier: 0, rad: 1.2, val: 5,    g: 0.07 },
  scarecrow: { tier: 0, rad: .6,  val: 25,   g: 0.2 },
  mailbox:   { tier: 0, rad: .4,  val: 10,   g: 0.1 },
  hydrant:   { tier: 0, rad: .4,  val: 12,   g: 0.1 },
  sheep:     { tier: 1, rad: .9,  val: 25,   g: 0.24, flee: 3.4 },
  pig:       { tier: 1, rad: .9,  val: 27,   g: 0.24, flee: 3.6 },
  cow:       { tier: 1, rad: 1.2, val: 36,   g: 0.304, flee: 3 },
  tree:      { tier: 1, rad: 1.3, val: 16,   g: 0.192 },
  lamp:      { tier: 1, rad: .5,  val: 18,   g: 0.16 },
  tractor:   { tier: 2, rad: 2,   val: 77,  g: 0.495 },
  car:       { tier: 2, rad: 2,   val: 52,  g: 0.341 },
  bus:       { tier: 2, rad: 3.4, val: 98,  g: 0.55 },
  billboard: { tier: 2, rad: 2.4, val: 84,  g: 0.495 },
  house:     { tier: 3, rad: 4.6, val: 100,  g: 0.567 },
  silo:      { tier: 3, rad: 2.6, val: 90,  g: 0.504 },
  windmill:  { tier: 3, rad: 2.6, val: 130,  g: 0.63 },
  barn:      { tier: 3, rad: 6,   val: 160,  g: 0.84 },
  shop:      { tier: 3, rad: 5.4, val: 130,  g: 0.672 },
  church:    { tier: 4, rad: 6,   val: 315, g: 1.8 },
  watertower:{ tier: 4, rad: 4,   val: 210, g: 1.08 },
  apartment: { tier: 4, rad: 7,   val: 227, g: 1.224 },
  ferris:    { tier: 4, rad: 9,   val: 875, g: 3.24 },
  ufo:       { tier: 3, rad: 4,   val: 1500, g: 2.1 },
  skyscraper:{ tier: 5, rad: 10,  val: 550, g: 3.06 },
  rocket:    { tier: 5, rad: 6,   val: 3000,g: 10.8 },
};
export const TYPE_IDS = Object.keys(TYPES);

export const UPGRADES = {
  time:  { max: 10, base: 300, mul: 2.05 },
  size:  { max: 10, base: 360, mul: 2.26 },
  speed: { max: 8,  base: 420, mul: 2.15 },
  pull:  { max: 8,  base: 480, mul: 2.21 },
  grow:  { max: 10, base: 540, mul: 2.21 },
  money: { max: 12, base: 600, mul: 2.05 },
  gust:  { max: 6,  base: 1080, mul: 2.73 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES);
export const maxLevel = (id, moons) => UPGRADES[id].max + moons * 3;
export const costOf = (id, lvl) => Math.round(UPGRADES[id].base * UPGRADES[id].mul ** lvl / 10) * 10;

export function statsOf(l, moons = 0) {
  const n = k => l[k] || 0;
  return {
    time: 30 + n('time') * 3,
    r0: R0 * 1.09 ** n('size'),
    speed: 1 + n('speed') * .08,
    pull: 1 + n('pull') * .07,
    grow: (1 + n('grow') * .12) * (1 + moons * .25),
    money: (1 + n('money') * .2) * (1 + moons),
    gust: n('gust'),
  };
}
// Same loadout for everybody, so daily scores are comparable.
export const DAILY_LEVELS = { time: 6, size: 5, speed: 4, pull: 4, grow: 6, money: 0, gust: 3 };

export const SKINS = {
  dust:   { colors: ['#cdb58c', '#fff6df', '#7d6a4d'], need: null },
  milk:   { colors: ['#f7f7f2', '#ffffff', '#b9c4c9'], need: ['cow', 150] },
  slime:  { colors: ['#8fdc4a', '#e9ffc2', '#3c7d2a'], need: ['ufo', 1] },
  lava:   { colors: ['#f0592b', '#ffe07a', '#8f1f14'], need: ['skyscraper', 40] },
  candy:  { colors: ['#ff9fc4', '#fff0f6', '#d1588c'], need: ['streak', 3] },
  gold:   { colors: ['#ffc928', '#fff7c4', '#b57c0c'], need: ['moons', 1] },
};

// Map layout shared by the generator and the ground painter.
export const MAP = { w: 240, len: 740, farm: -150, town: -330, city: -555, roadsX: [-90, -30, 30, 90], rowH: 45, roadW: 8 };
