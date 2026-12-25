// Game data: everything you tune for balance lives here.

// Funnel radius (m) needed for each category F0..F5. MOON_R is the final goal.
export const CATS = [0, 2.6, 4.2, 6.8, 11, 17];
export const MOON_R = 22;
export const R0 = 1.7;
// What a closed loop is worth: growth and money of everything inside, and seconds of ink back (1 + ink per thing, up to max).
export const LASSO = { grow: 1.8, money: 2, ink: .12, max: 3 };

// tier: category needed · rad: footprint · val: money · g: growth · flee: runs away
export const TYPES = {
  chicken:   { tier: 0, rad: .5,  val: 10,   g: 0.111, flee: 4.2 },
  pumpkin:   { tier: 0, rad: .6,  val: 8,    g: 0.085 },
  hay:       { tier: 0, rad: .9,  val: 12,   g: 0.119 },
  bush:      { tier: 0, rad: .9,  val: 6,    g: 0.0765 },
  fence:     { tier: 0, rad: 1.2, val: 5,    g: 0.0595 },
  scarecrow: { tier: 0, rad: .6,  val: 25,   g: 0.17 },
  mailbox:   { tier: 0, rad: .4,  val: 10,   g: 0.085 },
  hydrant:   { tier: 0, rad: .4,  val: 12,   g: 0.085 },
  sheep:     { tier: 1, rad: .9,  val: 25,   g: 0.204, flee: 3.4 },
  pig:       { tier: 1, rad: .9,  val: 27,   g: 0.204, flee: 3.6 },
  cow:       { tier: 1, rad: 1.2, val: 36,   g: 0.258, flee: 3 },
  mayor:     { tier: 1, rad: .7,  val: 300,  g: 0.3, flee: 4.4 },
  tree:      { tier: 1, rad: 1.3, val: 16,   g: 0.163 },
  lamp:      { tier: 1, rad: .5,  val: 18,   g: 0.136 },
  tractor:   { tier: 2, rad: 2,   val: 77,  g: 0.421 },
  car:       { tier: 2, rad: 2,   val: 52,  g: 0.29 },
  bus:       { tier: 2, rad: 3.4, val: 98,  g: 0.468 },
  billboard: { tier: 2, rad: 2.4, val: 84,  g: 0.421 },
  house:     { tier: 3, rad: 4.6, val: 100,  g: 0.56 },
  silo:      { tier: 3, rad: 2.6, val: 90,  g: 0.5 },
  windmill:  { tier: 3, rad: 2.6, val: 130,  g: 0.62 },
  barn:      { tier: 3, rad: 6,   val: 160,  g: 0.84 },
  shop:      { tier: 3, rad: 5.4, val: 130,  g: 0.68 },
  church:    { tier: 4, rad: 6,   val: 315, g: 1.8 },
  watertower:{ tier: 4, rad: 4,   val: 210, g: 1.08 },
  apartment: { tier: 4, rad: 7,   val: 227, g: 1.25 },
  ferris:    { tier: 4, rad: 9,   val: 875, g: 3.2 },
  ufo:       { tier: 3, rad: 4,   val: 1500, g: 2.1 },
  skyscraper:{ tier: 5, rad: 10,  val: 550, g: 3.2 },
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
  wet:   { max: 6,  base: 450, mul: 2.6 },
  gust:  { max: 6,  base: 1080, mul: 2.73 },
};
export const UPGRADE_IDS = Object.keys(UPGRADES);
// Every Moon brings a new edition: a new town, a new shop, and ten times the money at ten times the prices, so what you saved is a head start and no more.
export const EDITION = { inflation: 10, grow: 1.1, moon: 20000 };
// What a new player finds in their pocket, so that the first shop always has something they can afford.
export const START = 350;
// The daily puzzle pays a prize that grows with the days in a row and with your best run.
export const prize = (days, best) => Math.round(Math.max(400, best / 4) * Math.min(4, (days + 1) / 2) / 10) * 10;
export const maxLevel = id => UPGRADES[id].max;
export const costOf = (id, lvl, moons = 0) => Math.round(UPGRADES[id].base * UPGRADES[id].mul ** lvl / 10) * 10 * EDITION.inflation ** moons;

export function statsOf(l, moons = 0) {
  const n = k => l[k] || 0;
  return {
    time: 30 + n('time') * 3,
    r0: R0 * 1.09 ** n('size'),
    speed: 1 + n('speed') * .08,
    pull: 1 + n('pull') * .07,
    grow: (1 + n('grow') * .12) * EDITION.grow ** moons,
    money: (1 + n('money') * .2) * EDITION.inflation ** moons,
    wet: 5.5 + n('wet') * .6, // seconds the line stays wet: the longer, the bigger the loops
    gust: n('gust'),
  };
}
// Same loadout for everybody, so daily scores are comparable. Money counts a tenth: one puzzle must not buy the whole campaign.
export const DAILY_LEVELS = { time: 6, size: 5, speed: 4, pull: 4, grow: 6, money: -4.5, wet: 3, gust: 3 };

// Pens: [ink by day, ink on the night edition]. The keys are the ones old saves know.
export const SKINS = {
  dust:   { pen: ['#1a3bd0', '#6f93ff'], need: null },
  milk:   { pen: ['#6a22c4', '#b588ff'], need: ['cow', 150] },
  slime:  { pen: ['#0a7440', '#46d683'], need: ['ufo', 1] },
  lava:   { pen: ['#00708c', '#3fc9e4'], need: ['skyscraper', 40] },
  candy:  { pen: ['#bf0079', '#ff6bbb'], need: ['streak', 3] },
  gold:   { pen: ['#1a3bd0', '#6f93ff'], four: ['#0a7440', '#d3122c', '#17131a'], fourN: ['#46d683', '#ff5a6b', '#f7efe6'], need: ['moons', 1] },
};

// Map layout shared by the generator and the ground painter.
export const MAP = { w: 240, len: 740, farm: -150, town: -330, city: -555, roadsX: [-90, -30, 30, 90], rowH: 45, roadW: 8 };
