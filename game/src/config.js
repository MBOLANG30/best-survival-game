// Emberwild Hollow — tuning constants. One clear job: every number the
// game balances on lives here, so the other modules never hard-code one.
export const CONFIG = {
  worldWidth: 2400,
  worldHeight: 1800,
  viewWidth: 1280,
  viewHeight: 720,
  // A full day is 75 s of daylight and 45 s of night: long enough to gather
  // and build, short enough that night always feels close.
  dayLength: 75,
  nightLength: 45,
  playerRadius: 16,
  playerSpeed: 175,
  gatherRange: 78,
  gatherTime: 0.55,
  attackRange: 86,
  attackCooldown: 0.45,
  attackDamage: 34,
  wolfHealth: 68,
  wolfSpeed: 118,
  wolfHuntSpeed: 152,
  wolfBite: 12,
  wolfBiteCooldown: 1.1,
  // Boars: the daytime threat. They charge in straight lines, telegraph
  // first, and drop more meat than a wolf.
  boarHealth: 90,
  boarSpeed: 95,
  boarChargeSpeed: 250,
  boarDamage: 10,
  boarChargeRange: 280,
  // Wolves will not cross the firelight: they circle just outside it.
  firelightRadius: 190,
  fireRepelRadius: 205,
  hungerMax: 100,
  healthMax: 100,
  // Hunger falls from full to empty in about four minutes of play.
  hungerDrainPerSec: 0.42,
  starveDamagePerSec: 2.5,
  // A fed survivor near shelter slowly recovers.
  regenPerSec: 1.6,
  berryFood: 26,
  rawMeatFood: 10,
  cookedMeatFood: 48,
  // Crafting recipes: what each build costs.
  recipes: {
    campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
    shelter: { wood: 10, stone: 4, label: 'Shelter', key: '2' },
    spear: { wood: 3, stone: 2, label: 'Spear', key: '3' },
  },
  // Score: surviving days matters most, then what you built and hunted.
  scorePerDay: 100,
  scorePerGather: 2,
  scorePerWolf: 15,
  scorePerBoar: 10,
  scorePerBuild: 25,
};

export const COLOURS = {
  grassA: '#5d8a3c',
  grassB: '#527e35',
  dirt: '#8a6b45',
  pond: '#3f7d9e',
  pondEdge: '#2e5f7a',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2a',
  treeLeaf2: '#3c7d33',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f6d',
  bush: '#2a5d24',
  playerSkin: '#e8b98a',
  playerShirt: '#b8452e',
  playerPants: '#3a4a6b',
  wolf: '#5a5a66',
  wolfDark: '#3c3c46',
  fireCore: '#ffd23f',
  fireMid: '#ff8c1a',
  fireOuter: '#e2481e',
};
