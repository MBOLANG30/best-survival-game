// Emberwild Hollow — the world and its rules. One clear job: build the
// hollow from a seed (trees, rocks, berry bushes, a pond, grass tufts) and
// advance the simulation each frame: day/night, gathering, crafting,
// hunger, wolves, firelight and score. Rendering lives in render.js.
import { CONFIG } from './config.js';
import { angleTo, clamp, distance, mulberry32, pickInRange, pickInt } from './random.js';

export function makeWorld(seed) {
  const rand = mulberry32(seed);
  const world = {
    seed,
    day: 1,
    cycleTime: 8, // morning of day 1: a gentle start, ~8 s into daylight
    timeOfDay: 0, // 0..1 across day+night; < dayFrac is daylight
    rain: 0, // 0..1, occasional drizzle, visual only
    rainTimer: pickInRange(rand, 25, 60),
    player: {
      x: CONFIG.worldWidth / 2,
      y: CONFIG.worldHeight / 2,
      facing: 1,
      moving: false,
      swing: 0, // axe/spear swing animation 0..1
      hurtFlash: 0,
      healGlow: 0,
    },
    health: CONFIG.healthMax,
    hunger: CONFIG.hungerMax,
    inventory: { wood: 0, stone: 0, berry: 2, meat: 0, cooked: 0, spear: 0 },
    gathered: 0,
    wolvesSlain: 0,
    built: 0,
    campfires: [],
    shelters: [],
    wolves: [],
    boars: [],
    boarsSlain: 0,
    particles: [],
    floaters: [], // floating "+2 Wood" texts
    trees: [],
    rocks: [],
    bushes: [],
    tufts: [],
    pond: { x: 420, y: 380, rx: 210, ry: 130 },
    gather: null, // { kind, target, progress } while gathering
    attackCooldown: 0,
    message: '',
    messageTimer: 0,
    over: false,
    won: false,
  };

  const inPond = (x, y) => {
    const dx = (x - world.pond.x) / world.pond.rx;
    const dy = (y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1.15;
  };
  const farFromSpawn = (x, y) => distance(x, y, world.player.x, world.player.y) > 130;

  for (let i = 0; i < 64; i++) {
    const x = pickInRange(rand, 60, CONFIG.worldWidth - 60);
    const y = pickInRange(rand, 60, CONFIG.worldHeight - 60);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.trees.push({ x, y, kind: pickInt(rand, 0, 2), wood: 3, sway: rand() * Math.PI * 2, id: i });
  }
  for (let i = 0; i < 38; i++) {
    const x = pickInRange(rand, 60, CONFIG.worldWidth - 60);
    const y = pickInRange(rand, 60, CONFIG.worldHeight - 60);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.rocks.push({ x, y, size: pickInRange(rand, 14, 26), stone: 3, id: 100 + i });
  }
  for (let i = 0; i < 30; i++) {
    const x = pickInRange(rand, 60, CONFIG.worldWidth - 60);
    const y = pickInRange(rand, 60, CONFIG.worldHeight - 60);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.bushes.push({ x, y, berries: 3, id: 200 + i });
  }
  for (let i = 0; i < 260; i++) {
    world.tufts.push({
      x: pickInRange(rand, 20, CONFIG.worldWidth - 20),
      y: pickInRange(rand, 20, CONFIG.worldHeight - 20),
      phase: rand() * Math.PI * 2,
    });
  }
  // A few starter resources near spawn so the first minute teaches gathering.
  world.trees.push({ x: world.player.x + 150, y: world.player.y - 90, kind: 0, wood: 3, sway: 0, id: 900 });
  world.trees.push({ x: world.player.x - 170, y: world.player.y + 70, kind: 1, wood: 3, sway: 1, id: 901 });
  world.rocks.push({ x: world.player.x + 120, y: world.player.y + 130, size: 20, stone: 3, id: 902 });
  world.bushes.push({ x: world.player.x - 120, y: world.player.y - 140, berries: 3, id: 903 });
  world.bushes.push({ x: world.player.x + 190, y: world.player.y + 40, berries: 3, id: 904 });
  return world;
}

export function dayFraction() {
  return CONFIG.dayLength / (CONFIG.dayLength + CONFIG.nightLength);
}

export function isNight(world) {
  return world.timeOfDay >= dayFraction();
}

export function daylight(world) {
  // 1 at noon, ~0.3 at dusk/dawn, 0.3 deep in the night: nights are dark
  // but the world never disappears.
  const frac = dayFraction();
  if (world.timeOfDay < frac) {
    const t = world.timeOfDay / frac;
    return 0.62 + 0.38 * Math.sin(t * Math.PI);
  }
  const t = (world.timeOfDay - frac) / (1 - frac);
  return 0.3 + 0.08 * Math.sin(t * Math.PI);
}

export function score(world) {
  return (world.day - 1) * CONFIG.scorePerDay
    + world.gathered * CONFIG.scorePerGather
    + world.wolvesSlain * CONFIG.scorePerWolf
    + world.boarsSlain * CONFIG.scorePerBoar
    + world.built * CONFIG.scorePerBuild;
}

export function nearestResource(world, kind, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  const list = kind === 'tree' ? world.trees : kind === 'rock' ? world.rocks : world.bushes;
  for (const item of list) {
    const amount = kind === 'tree' ? item.wood : kind === 'rock' ? item.stone : item.berries;
    if (amount <= 0) continue;
    const d = distance(p.x, p.y, item.x, item.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

export function nearestWolf(world, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const wolf of world.wolves) {
    const d = distance(p.x, p.y, wolf.x, wolf.y);
    if (d < bestD) {
      bestD = d;
      best = wolf;
    }
  }
  return best;
}

// The nearest hostile of either kind, tagged so the strike knows what it hit.
export function nearestThreat(world, maxDist) {
  const wolf = nearestWolf(world, maxDist);
  if (wolf) return { target: wolf, kind: 'wolf' };
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const boar of world.boars) {
    const d = distance(p.x, p.y, boar.x, boar.y);
    if (d < bestD) {
      bestD = d;
      best = boar;
    }
  }
  return best ? { target: best, kind: 'boar' } : null;
}

export function nearCampfire(world, radius) {
  for (const fire of world.campfires) {
    if (distance(world.player.x, world.player.y, fire.x, fire.y) < (radius ?? CONFIG.firelightRadius)) return fire;
  }
  return null;
}

export function nearShelter(world) {
  for (const s of world.shelters) {
    if (distance(world.player.x, world.player.y, s.x, s.y) < 120) return s;
  }
  return null;
}

export function canCraft(world, recipeName) {
  const recipe = CONFIG.recipes[recipeName];
  if (!recipe) return false;
  if (recipeName === 'spear' && world.inventory.spear >= 1) return false;
  return world.inventory.wood >= recipe.wood && world.inventory.stone >= recipe.stone;
}

export function craft(world, recipeName, sounds) {
  const recipe = CONFIG.recipes[recipeName];
  if (!recipe || !canCraft(world, recipeName)) return false;
  world.inventory.wood -= recipe.wood;
  world.inventory.stone -= recipe.stone;
  const p = world.player;
  if (recipeName === 'campfire') {
    world.campfires.push({ x: p.x + 52 * p.facing, y: p.y + 26, flame: Math.random() });
    world.built++;
    sounds.build();
    world.message = 'Campfire built — its light keeps wolves back.';
  } else if (recipeName === 'shelter') {
    world.shelters.push({ x: p.x + 70 * p.facing, y: p.y + 30 });
    world.built++;
    sounds.build();
    world.message = 'Shelter built — rest near it to recover health.';
  } else if (recipeName === 'spear') {
    world.inventory.spear = 1;
    world.built++;
    sounds.craft();
    world.message = 'Spear crafted — Space or click to strike wolves.';
  }
  world.messageTimer = 3;
  burst(world, p.x, p.y - 20, '#ffd23f', 10);
  return true;
}

export function eatBerry(world, sounds) {
  if (world.inventory.berry <= 0) {
    world.message = 'No berries — gather them from bushes.';
    world.messageTimer = 2;
    return false;
  }
  world.inventory.berry--;
  world.hunger = clamp(world.hunger + CONFIG.berryFood, 0, CONFIG.hungerMax);
  sounds.eat();
  addFloater(world, world.player.x, world.player.y - 34, `+${CONFIG.berryFood} food`, '#7ddb6a');
  return true;
}

export function eatMeat(world, sounds) {
  if (world.inventory.cooked > 0) {
    world.inventory.cooked--;
    world.hunger = clamp(world.hunger + CONFIG.cookedMeatFood, 0, CONFIG.hungerMax);
    sounds.eat();
    addFloater(world, world.player.x, world.player.y - 34, `+${CONFIG.cookedMeatFood} food`, '#ffb347');
    return true;
  }
  if (world.inventory.meat > 0) {
    world.inventory.meat--;
    world.hunger = clamp(world.hunger + CONFIG.rawMeatFood, 0, CONFIG.hungerMax);
    sounds.eat();
    addFloater(world, world.player.x, world.player.y - 34, `+${CONFIG.rawMeatFood} food`, '#e08a7a');
    return true;
  }
  world.message = 'No meat — hunt wolves at night, then cook it at a campfire (E).';
  world.messageTimer = 2.5;
  return false;
}

export function cookMeat(world, sounds) {
  const fire = nearCampfire(world, 110);
  if (!fire) {
    world.message = 'Stand by a campfire to cook (E).';
    world.messageTimer = 2;
    return false;
  }
  if (world.inventory.meat <= 0) {
    world.message = 'No raw meat to cook.';
    world.messageTimer = 2;
    return false;
  }
  world.inventory.meat--;
  world.inventory.cooked++;
  sounds.craft();
  addFloater(world, world.player.x, world.player.y - 34, 'Cooked +1', '#ffb347');
  burst(world, fire.x, fire.y - 10, '#ff8c1a', 8);
  return true;
}

export function burst(world, x, y, colour, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 70;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 30,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      colour,
      size: 2 + Math.random() * 3,
    });
  }
}

export function addFloater(world, x, y, text, colour) {
  world.floaters.push({ x, y, text, colour, life: 1.2 });
}

function spawnWolves(world, rand) {
  const night = isNight(world);
  const want = night ? Math.min(2 + Math.floor(world.day / 2), 5) : 0;
  // Wolves trickle in after dark; at dawn the survivors slink away.
  if (!night) {
    if (world.wolves.length > 0 && Math.random() < 0.02) world.wolves.shift();
    return;
  }
  if (world.wolves.length >= want) return;
  const p = world.player;
  const angle = rand() * Math.PI * 2;
  const dist = 520 + rand() * 200;
  world.wolves.push({
    x: clamp(p.x + Math.cos(angle) * dist, 40, CONFIG.worldWidth - 40),
    y: clamp(p.y + Math.sin(angle) * dist, 40, CONFIG.worldHeight - 40),
    hp: CONFIG.wolfHealth,
    state: 'stalk',
    stateTimer: 1 + rand() * 2,
    biteTimer: 0,
    angle,
    growled: false,
  });
}

function spawnBoars(world, rand) {
  // Boars are the daytime threat, from day 2 on. At night they bed down
  // and leave the hollow.
  if (isNight(world)) {
    if (world.boars.length > 0 && Math.random() < 0.05) world.boars.shift();
    return;
  }
  if (world.day < 2) return;
  const want = Math.min(1 + Math.floor(world.day / 3), 3);
  if (world.boars.length >= want) return;
  const p = world.player;
  const angle = rand() * Math.PI * 2;
  const dist = 420 + rand() * 180;
  world.boars.push({
    x: clamp(p.x + Math.cos(angle) * dist, 40, CONFIG.worldWidth - 40),
    y: clamp(p.y + Math.sin(angle) * dist, 40, CONFIG.worldHeight - 40),
    hp: CONFIG.boarHealth,
    state: 'wander',
    stateTimer: 2 + rand() * 3,
    chargeX: 0,
    chargeY: 0,
    hitTimer: 0,
    angle,
  });
}

export function updateWorld(world, dt, input, sounds, rand) {
  if (world.over) return;
  const p = world.player;
  const cycle = CONFIG.dayLength + CONFIG.nightLength;
  const wasNight = isNight(world);
  world.cycleTime += dt;
  if (world.cycleTime >= cycle) {
    world.cycleTime -= cycle;
    world.day++;
    // Morning: bushes fruit again, stumps sprout back, wolves flee.
    for (const b of world.bushes) b.berries = 3;
    for (const t of world.trees) if (t.wood === 0) t.wood = 3;
    for (const r of world.rocks) if (r.stone === 0) r.stone = 2;
    world.wolves = [];
    world.message = `Day ${world.day} — the hollow wakes. Gather, build, survive.`;
    world.messageTimer = 4;
    sounds.dawn();
  }
  world.timeOfDay = world.cycleTime / cycle;
  if (!wasNight && isNight(world)) {
    world.message = 'Night falls — wolves are coming. Stay near your fire.';
    world.messageTimer = 4;
    sounds.dusk();
  }

  // Rain comes and goes; it is weather, not a mechanic.
  world.rainTimer -= dt;
  if (world.rainTimer <= 0) {
    world.rain = world.rain > 0.5 ? 0 : 0.7;
    world.rainTimer = 20 + Math.random() * 40;
  }

  // Movement.
  const mv = input.moveVector();
  p.moving = mv.x !== 0 || mv.y !== 0;
  if (p.moving) {
    p.x = clamp(p.x + mv.x * CONFIG.playerSpeed * dt, 24, CONFIG.worldWidth - 24);
    p.y = clamp(p.y + mv.y * CONFIG.playerSpeed * dt, 24, CONFIG.worldHeight - 24);
    if (mv.x !== 0) p.facing = mv.x > 0 ? 1 : -1;
    world.gather = null;
  }

  // Gathering: hold E, or click a nearby resource.
  const wantGather = input.isDown('KeyE') || input.mouse.down;
  if (wantGather && !p.moving) {
    const target = nearestResource(world, 'tree', CONFIG.gatherRange)
      ?? nearestResource(world, 'rock', CONFIG.gatherRange)
      ?? nearestResource(world, 'bush', CONFIG.gatherRange);
    if (target) {
      const kind = target.wood !== undefined ? 'tree' : target.stone !== undefined ? 'rock' : 'bush';
      if (!world.gather || world.gather.target !== target) {
        world.gather = { kind, target, progress: 0 };
      }
      world.gather.progress += dt / CONFIG.gatherTime;
      p.swing = Math.min(1, world.gather.progress);
      if (Math.random() < dt * 6) sounds.chop();
      if (world.gather.progress >= 1) {
        if (kind === 'tree') { target.wood--; world.inventory.wood += 2; addFloater(world, target.x, target.y - 30, '+2 Wood', '#c9a35c'); }
        if (kind === 'rock') { target.stone--; world.inventory.stone += 2; addFloater(world, target.x, target.y - 30, '+2 Stone', '#c9c9c9'); }
        if (kind === 'bush') { target.berries -= 1; world.inventory.berry += 3; addFloater(world, target.x, target.y - 30, '+3 Berries', '#e58aa5'); }
        world.gathered++;
        sounds.pickup();
        burst(world, target.x, target.y - 10, '#ffe9a8', 6);
        world.gather = null;
        p.swing = 0;
      }
    } else {
      world.gather = null;
    }
  } else {
    world.gather = null;
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 3);
  }

  // Attack: Space, or a click when a threat is the nearest thing.
  world.attackCooldown = Math.max(0, world.attackCooldown - dt);
  const wantAttack = input.pressed('Space');
  if (wantAttack && world.attackCooldown <= 0) {
    const threat = nearestThreat(world, CONFIG.attackRange);
    world.attackCooldown = CONFIG.attackCooldown;
    p.swing = 1;
    if (threat) {
      const damage = world.inventory.spear > 0 ? CONFIG.attackDamage : 18;
      const target = threat.target;
      target.hp -= damage;
      sounds.hit();
      burst(world, target.x, target.y - 10, '#ff6b5e', 8);
      target.x += Math.cos(angleTo(p.x, p.y, target.x, target.y)) * 26;
      target.y += Math.sin(angleTo(p.x, p.y, target.x, target.y)) * 26;
      if (target.hp <= 0) {
        if (threat.kind === 'wolf') {
          world.wolves = world.wolves.filter((w) => w !== target);
          world.wolvesSlain++;
          world.inventory.meat += 2;
          sounds.wolfDie();
          addFloater(world, target.x, target.y - 30, '+2 Meat', '#e08a7a');
          world.message = 'Wolf down! +2 raw meat — cook it at a campfire.';
        } else {
          world.boars = world.boars.filter((b) => b !== target);
          world.boarsSlain++;
          world.inventory.meat += 3;
          sounds.wolfDie();
          addFloater(world, target.x, target.y - 30, '+3 Meat', '#e08a7a');
          world.message = 'Boar down! +3 raw meat — cook it at a campfire.';
        }
        world.messageTimer = 3;
      }
    } else {
      sounds.hit();
    }
  }
  if (p.swing > 0 && !world.gather) p.swing = Math.max(0, p.swing - dt * 2.2);

  // Crafting hotkeys and eating.
  if (input.pressed('Digit1')) craft(world, 'campfire', sounds);
  if (input.pressed('Digit2')) craft(world, 'shelter', sounds);
  if (input.pressed('Digit3')) craft(world, 'spear', sounds);
  if (input.pressed('KeyQ')) eatBerry(world, sounds);
  if (input.pressed('KeyF')) eatMeat(world, sounds);

  // Hunger and health.
  world.hunger = clamp(world.hunger - CONFIG.hungerDrainPerSec * dt, 0, CONFIG.hungerMax);
  if (world.hunger <= 0) {
    world.health -= CONFIG.starveDamagePerSec * dt;
  } else if (world.hunger > 55 && nearShelter(world)) {
    world.health = clamp(world.health + CONFIG.regenPerSec * dt, 0, CONFIG.healthMax);
    p.healGlow = 1;
  }
  p.healGlow = Math.max(0, p.healGlow - dt * 0.5);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);

  // Wolves.
  spawnWolves(world, rand);
  const fire = world.campfires[0] ?? null;
  for (const wolf of [...world.wolves]) {
    wolf.stateTimer -= dt;
    wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    const dPlayer = distance(wolf.x, wolf.y, p.x, p.y);
    const dFire = fire ? distance(wolf.x, wolf.y, fire.x, fire.y) : Infinity;
    const repelled = dFire < CONFIG.fireRepelRadius;
    if (wolf.state === 'stalk' && wolf.stateTimer <= 0) {
      wolf.state = 'hunt';
      if (!wolf.growled) { sounds.growl(); wolf.growled = true; }
    }
    let speed = wolf.state === 'hunt' ? CONFIG.wolfHuntSpeed : CONFIG.wolfSpeed;
    let targetAngle;
    if (repelled) {
      // Circle the firelight instead of crossing it.
      targetAngle = angleTo(fire.x, fire.y, wolf.x, wolf.y);
      const tangent = targetAngle + Math.PI / 2;
      wolf.x += Math.cos(tangent) * speed * 0.7 * dt;
      wolf.y += Math.sin(tangent) * speed * 0.7 * dt;
      const push = angleTo(fire.x, fire.y, wolf.x, wolf.y);
      wolf.x += Math.cos(push) * 30 * dt;
      wolf.y += Math.sin(push) * 30 * dt;
    } else if (wolf.state === 'hunt') {
      targetAngle = angleTo(wolf.x, wolf.y, p.x, p.y);
      wolf.x += Math.cos(targetAngle) * speed * dt;
      wolf.y += Math.sin(targetAngle) * speed * dt;
    } else {
      targetAngle = wolf.angle + Math.sin(world.cycleTime * 0.7 + wolf.x) * 0.4;
      wolf.x += Math.cos(targetAngle) * speed * 0.45 * dt;
      wolf.y += Math.sin(targetAngle) * speed * 0.45 * dt;
    }
    wolf.angle = Math.atan2(p.y - wolf.y, p.x - wolf.x);
    wolf.x = clamp(wolf.x, 24, CONFIG.worldWidth - 24);
    wolf.y = clamp(wolf.y, 24, CONFIG.worldHeight - 24);
    if (dPlayer < 34 && wolf.biteTimer <= 0 && !repelled) {
      wolf.biteTimer = CONFIG.wolfBiteCooldown;
      world.health -= CONFIG.wolfBite;
      p.hurtFlash = 1;
      sounds.hurt();
      burst(world, p.x, p.y - 10, '#ff6b5e', 8);
      world.message = 'A wolf bit you! Fight back with Space, or keep a fire between you.';
      world.messageTimer = 2.5;
    }
  }

  // Boars: wander until the survivor comes close, then paw the ground
  // (the telegraph) and charge in a straight line.
  spawnBoars(world, rand);
  for (const boar of [...world.boars]) {
    boar.stateTimer -= dt;
    boar.hitTimer = Math.max(0, boar.hitTimer - dt);
    const dPlayer = distance(boar.x, boar.y, p.x, p.y);
    if (boar.state === 'wander') {
      boar.x += Math.cos(boar.angle) * CONFIG.boarSpeed * 0.4 * dt;
      boar.y += Math.sin(boar.angle) * CONFIG.boarSpeed * 0.4 * dt;
      if (boar.stateTimer <= 0) {
        boar.angle = Math.random() * Math.PI * 2;
        boar.stateTimer = 2 + Math.random() * 3;
      }
      if (dPlayer < CONFIG.boarChargeRange) {
        boar.state = 'telegraph';
        boar.stateTimer = 0.6;
        sounds.growl();
      }
    } else if (boar.state === 'telegraph') {
      boar.angle = angleTo(boar.x, boar.y, p.x, p.y);
      if (boar.stateTimer <= 0) {
        boar.state = 'charge';
        boar.stateTimer = 0.8;
        boar.chargeX = Math.cos(boar.angle);
        boar.chargeY = Math.sin(boar.angle);
      }
    } else if (boar.state === 'charge') {
      boar.x += boar.chargeX * CONFIG.boarChargeSpeed * dt;
      boar.y += boar.chargeY * CONFIG.boarChargeSpeed * dt;
      if (dPlayer < 36 && boar.hitTimer <= 0) {
        boar.hitTimer = 1.2;
        world.health -= CONFIG.boarDamage;
        p.hurtFlash = 1;
        sounds.hurt();
        burst(world, p.x, p.y - 10, '#ff6b5e', 8);
        world.message = 'A boar charged you! Sidestep the charge, then strike.';
        world.messageTimer = 2.5;
      }
      if (boar.stateTimer <= 0) {
        boar.state = 'recover';
        boar.stateTimer = 1.1;
      }
    } else if (boar.state === 'recover') {
      if (boar.stateTimer <= 0) {
        boar.state = 'wander';
        boar.stateTimer = 2 + Math.random() * 2;
      }
    }
    boar.x = clamp(boar.x, 24, CONFIG.worldWidth - 24);
    boar.y = clamp(boar.y, 24, CONFIG.worldHeight - 24);
  }

  // Campfire embers drift up.
  for (const camp of world.campfires) {
    if (Math.random() < dt * 14) {
      world.particles.push({
        x: camp.x + (Math.random() - 0.5) * 22,
        y: camp.y - 8,
        vx: (Math.random() - 0.5) * 12,
        vy: -34 - Math.random() * 26,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
        colour: Math.random() < 0.5 ? '#ff8c1a' : '#ffd23f',
        size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  // Particles and floaters.
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  for (const f of world.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
  if (world.messageTimer > 0) world.messageTimer -= dt;

  if (world.health <= 0) {
    world.health = 0;
    world.over = true;
    sounds.gameOver();
  }
}
