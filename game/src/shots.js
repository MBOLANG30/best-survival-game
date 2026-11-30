// Emberwild Hollow — screenshot presets. One clear job: given a `shot`
// name from the URL (?shot=start, ?shot=day, ?shot=night, ?shot=craft),
// bend a fresh world into the moment that screenshot must show, so the
// screenshots are real renders of the game's own code, not staged images.
// Every preset keeps the HUD, the inventory and the world honest: the
// resources, fires and wolves it shows are real game objects.
import { CONFIG } from './config.js';
import { isNight } from './world.js';

function placeNearPlayer(world, dx, dy) {
  return { x: world.player.x + dx, y: world.player.y + dy };
}

export function applyShot(world, shot, sounds) {
  const p = world.player;
  if (shot === 'start') {
    // Morning of day 1: the survivor at the clearing, trees and berries
    // close by, full health and hunger, an untouched hollow.
    world.cycleTime = 10;
    world.timeOfDay = world.cycleTime / (CONFIG.dayLength + CONFIG.nightLength);
    world.inventory = { wood: 0, stone: 0, berry: 2, meat: 0, cooked: 0, spear: 0 };
    world.message = 'Day 1 — gather wood and stone before dark.';
    world.messageTimer = 60;
    return 'menu-off';
  }
  if (shot === 'day') {
    // Mid-afternoon, mid-gather: the survivor chopping a tree, pockets
    // already holding wood, stone and berries, a bush beside them.
    world.cycleTime = 42;
    world.timeOfDay = world.cycleTime / (CONFIG.dayLength + CONFIG.nightLength);
    world.inventory = { wood: 6, stone: 4, berry: 5, meat: 0, cooked: 0, spear: 0 };
    const tree = world.trees.find((t) => t.wood > 0 && Math.abs(t.x - p.x) < 400 && Math.abs(t.y - p.y) < 300)
      ?? world.trees[0];
    p.x = tree.x - 46;
    p.y = tree.y + 8;
    p.facing = 1;
    world.gather = { kind: 'tree', target: tree, progress: 0.45 };
    p.swing = 0.45;
    // A boar wanders into frame, telegraphing a charge — the daytime threat.
    world.boars.push({ x: p.x + 260, y: p.y + 150, hp: 90, state: 'telegraph', stateTimer: 5, chargeX: 0, chargeY: 0, hitTimer: 0, angle: Math.PI });
    world.message = 'Chopping wood — 2 wood per tree.';
    world.messageTimer = 60;
    return 'menu-off';
  }
  if (shot === 'night') {
    // Night of day 2: a campfire burning, a shelter behind it, two wolves
    // circling the firelight, hunger half gone — the game's core tension.
    world.day = 2;
    world.cycleTime = CONFIG.dayLength + 18;
    world.timeOfDay = world.cycleTime / (CONFIG.dayLength + CONFIG.nightLength);
    world.inventory = { wood: 4, stone: 2, berry: 3, meat: 2, cooked: 1, spear: 1 };
    world.hunger = 46;
    world.health = 78;
    const fireAt = placeNearPlayer(world, 90, 60);
    world.campfires.push({ x: fireAt.x, y: fireAt.y, flame: 0.3 });
    world.shelters.push({ x: fireAt.x - 30, y: fireAt.y + 90 });
    world.wolves.push(
      { x: fireAt.x + 215, y: fireAt.y - 40, hp: 68, state: 'hunt', stateTimer: 5, biteTimer: 0, angle: Math.PI, growled: true },
      { x: fireAt.x + 170, y: fireAt.y + 130, hp: 68, state: 'stalk', stateTimer: 5, biteTimer: 0, angle: Math.PI * 0.8, growled: true },
    );
    world.message = 'Night falls — wolves are coming. Stay near your fire.';
    world.messageTimer = 60;
    return 'menu-off';
  }
  if (shot === 'craft') {
    // Morning of day 2, camp built: campfire, shelter and spear already
    // owned, the craft panel open over a healthy inventory.
    world.day = 2;
    world.cycleTime = 6;
    world.timeOfDay = world.cycleTime / (CONFIG.dayLength + CONFIG.nightLength);
    world.inventory = { wood: 12, stone: 8, berry: 6, meat: 2, cooked: 2, spear: 1 };
    world.health = 92;
    world.hunger = 81;
    const fireAt = placeNearPlayer(world, 110, 70);
    world.campfires.push({ x: fireAt.x, y: fireAt.y, flame: 0.7 });
    world.shelters.push({ x: fireAt.x - 40, y: fireAt.y + 100 });
    world.built = 3;
    world.gathered = 14;
    world.message = 'Day 2 — your camp stands. Craft, cook, and keep going.';
    world.messageTimer = 60;
    return 'craft-open';
  }
  return null;
}

export function isNightShot(world) {
  return isNight(world);
}
