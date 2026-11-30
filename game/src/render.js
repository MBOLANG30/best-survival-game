// Emberwild Hollow — everything the player sees. One clear job: draw the
// world (pre-rendered grass, pond, trees, rocks, bushes, campfires,
// shelters, wolves, the survivor), the day/night light, and the HUD, menus
// and craft panel. No game logic lives here; it only reads the world.
import { CONFIG, COLOURS } from './config.js';
import { clamp } from './random.js';
import { daylight, isNight, nearCampfire, score } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ground = null;
    this.groundSeed = -1;
    // The night darkness is painted on its own canvas first: punching
    // light holes with destination-out on the main canvas would erase the
    // world underneath as well as the dark.
    this.dark = document.createElement('canvas');
    this.dark.width = canvas.width;
    this.dark.height = canvas.height;
  }

  buildGround(world) {
    const ground = document.createElement('canvas');
    ground.width = CONFIG.worldWidth;
    ground.height = CONFIG.worldHeight;
    const g = ground.getContext('2d');
    g.fillStyle = COLOURS.grassA;
    g.fillRect(0, 0, CONFIG.worldWidth, CONFIG.worldHeight);
    // Patchy meadow: soft darker/lighter blobs.
    for (let i = 0; i < 340; i++) {
      const x = ((i * 397) % CONFIG.worldWidth);
      const y = ((i * 613) % CONFIG.worldHeight);
      g.fillStyle = i % 2 ? COLOURS.grassB : '#679a45';
      g.globalAlpha = 0.5;
      g.beginPath();
      g.ellipse(x, y, 60 + (i % 5) * 22, 40 + (i % 3) * 18, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Dirt clearing around spawn, so the survivor reads clearly.
    g.fillStyle = COLOURS.dirt;
    g.globalAlpha = 0.3;
    g.beginPath();
    g.ellipse(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2, 150, 110, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // The pond.
    g.fillStyle = COLOURS.pondEdge;
    g.beginPath();
    g.ellipse(world.pond.x, world.pond.y, world.pond.rx + 10, world.pond.ry + 8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = COLOURS.pond;
    g.beginPath();
    g.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(world.pond.x - 30, world.pond.y - 10, 90, 40, -0.2, 0.3, 2.4);
    g.stroke();
    // Grass tufts.
    g.strokeStyle = '#4a7a32';
    g.lineWidth = 2;
    for (const tuft of world.tufts) {
      g.beginPath();
      g.moveTo(tuft.x - 4, tuft.y);
      g.lineTo(tuft.x - 6, tuft.y - 9);
      g.moveTo(tuft.x, tuft.y);
      g.lineTo(tuft.x, tuft.y - 11);
      g.moveTo(tuft.x + 4, tuft.y);
      g.lineTo(tuft.x + 6, tuft.y - 9);
      g.stroke();
    }
    this.ground = ground;
    this.groundSeed = world.seed;
  }

  drawTree(ctx, tree, time) {
    const sway = Math.sin(time * 0.9 + tree.sway) * 2.5;
    ctx.fillStyle = COLOURS.treeTrunk;
    ctx.fillRect(tree.x - 4, tree.y - 6, 8, 22);
    const leaf = tree.kind === 0 ? COLOURS.treeLeaf : tree.kind === 1 ? COLOURS.treeLeaf2 : '#2a5d2e';
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(tree.x + sway - 22, tree.y - 4);
    ctx.lineTo(tree.x + sway, tree.y - 52);
    ctx.lineTo(tree.x + sway + 22, tree.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tree.kind === 2 ? '#4a8a3f' : leaf;
    ctx.beginPath();
    ctx.moveTo(tree.x + sway - 16, tree.y - 26);
    ctx.lineTo(tree.x + sway, tree.y - 62);
    ctx.lineTo(tree.x + sway + 16, tree.y - 26);
    ctx.closePath();
    ctx.fill();
    if (tree.wood === 0) {
      // A felled tree is a stump.
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(tree.x - 8, tree.y - 4, 16, 8);
      ctx.fillStyle = '#a87c4e';
      ctx.fillRect(tree.x - 8, tree.y - 4, 16, 3);
    }
  }

  drawRock(ctx, rock) {
    ctx.fillStyle = COLOURS.rockDark;
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y + 4, rock.size, rock.size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.rock;
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y, rock.size, rock.size * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9a9b0';
    ctx.beginPath();
    ctx.ellipse(rock.x - rock.size * 0.25, rock.y - rock.size * 0.3, rock.size * 0.4, rock.size * 0.25, -0.4, 0, Math.PI * 2);
    ctx.fill();
    if (rock.stone === 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(rock.x, rock.y, rock.size * 0.7, rock.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBush(ctx, bush, time) {
    ctx.fillStyle = COLOURS.bush;
    ctx.beginPath();
    ctx.arc(bush.x - 10, bush.y, 13, 0, Math.PI * 2);
    ctx.arc(bush.x + 10, bush.y, 13, 0, Math.PI * 2);
    ctx.arc(bush.x, bush.y - 8, 15, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < bush.berries; i++) {
      const bx = bush.x - 12 + i * 12;
      const by = bush.y - 6 + (i % 2) * 8;
      ctx.fillStyle = COLOURS.berry;
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(bx - 1.5, by - 1.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCampfire(ctx, fire, time) {
    // Stone ring.
    ctx.fillStyle = COLOURS.rockDark;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 13, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#5d3d22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 12, fire.y - 4);
    ctx.lineTo(fire.x + 12, fire.y + 4);
    ctx.moveTo(fire.x + 12, fire.y - 4);
    ctx.lineTo(fire.x - 12, fire.y + 4);
    ctx.stroke();
    // Warm glow under the flames so the fire reads even at small size.
    const glow = ctx.createRadialGradient(fire.x, fire.y - 8, 4, fire.x, fire.y - 8, 64);
    glow.addColorStop(0, 'rgba(255,150,40,0.5)');
    glow.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(fire.x, fire.y - 8, 64, 0, Math.PI * 2);
    ctx.fill();
    // Flames: three flickering tongues, tall enough to read at a glance.
    const flick = Math.sin(time * 11 + fire.flame * 20) * 4;
    const flames = [
      { h: 44 + flick, w: 15, colour: COLOURS.fireOuter },
      { h: 32 + flick, w: 11, colour: COLOURS.fireMid },
      { h: 20 + flick * 0.6, w: 7, colour: COLOURS.fireCore },
    ];
    for (const f of flames) {
      ctx.fillStyle = f.colour;
      ctx.beginPath();
      ctx.moveTo(fire.x - f.w, fire.y - 4);
      ctx.quadraticCurveTo(fire.x - f.w * 0.4, fire.y - f.h * 0.7, fire.x, fire.y - f.h);
      ctx.quadraticCurveTo(fire.x + f.w * 0.4, fire.y - f.h * 0.7, fire.x + f.w, fire.y - 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawShelter(ctx, shelter) {
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(shelter.x - 34, shelter.y - 6, 68, 10);
    // A-frame tent of hide and branch.
    ctx.fillStyle = '#8a6b45';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 36, shelter.y - 4);
    ctx.lineTo(shelter.x, shelter.y - 52);
    ctx.lineTo(shelter.x + 36, shelter.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4f30';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 36, shelter.y - 4);
    ctx.lineTo(shelter.x, shelter.y - 52);
    ctx.lineTo(shelter.x + 2, shelter.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c2118';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 10, shelter.y - 4);
    ctx.lineTo(shelter.x, shelter.y - 26);
    ctx.lineTo(shelter.x + 10, shelter.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5d3d22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shelter.x - 40, shelter.y - 2);
    ctx.lineTo(shelter.x + 40, shelter.y - 2);
    ctx.stroke();
  }

  drawBoar(ctx, boar, time) {
    const bob = Math.sin(time * 7 + boar.x) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(boar.x, boar.y + 13, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // A brown boar: bulky body, bristly back, snout and white tusks.
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.ellipse(boar.x, boar.y + bob, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a2f1d';
    ctx.beginPath();
    ctx.ellipse(boar.x, boar.y - 8 + bob, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = boar.angle > -Math.PI / 2 && boar.angle < Math.PI / 2 ? 1 : -1;
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.arc(boar.x + dir * 24, boar.y - 2 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6b45';
    ctx.beginPath();
    ctx.ellipse(boar.x + dir * 30, boar.y + 2 + bob, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tusks.
    ctx.strokeStyle = '#f5f0e0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(boar.x + dir * 32, boar.y + 4 + bob);
    ctx.quadraticCurveTo(boar.x + dir * 38, boar.y + 2 + bob, boar.x + dir * 37, boar.y - 4 + bob);
    ctx.stroke();
    // Eye, and a red flash while it telegraphs a charge.
    ctx.fillStyle = boar.state === 'telegraph' ? '#ff2e1e' : '#1d1206';
    ctx.beginPath();
    ctx.arc(boar.x + dir * 26, boar.y - 5 + bob, 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (boar.state === 'telegraph') {
      ctx.fillStyle = 'rgba(255,46,30,0.9)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', boar.x, boar.y - 28);
    }
    // Legs.
    ctx.strokeStyle = '#4a2f1d';
    ctx.lineWidth = 3;
    const step = Math.sin(time * 8 + boar.y) * 3;
    ctx.beginPath();
    ctx.moveTo(boar.x - 13, boar.y + 9);
    ctx.lineTo(boar.x - 13 + step, boar.y + 17);
    ctx.moveTo(boar.x + 13, boar.y + 9);
    ctx.lineTo(boar.x + 13 - step, boar.y + 17);
    ctx.stroke();
    // Health pips above a hurt boar.
    if (boar.hp < 90) {
      ctx.fillStyle = '#222';
      ctx.fillRect(boar.x - 18, boar.y - 34, 36, 5);
      ctx.fillStyle = '#e2481e';
      ctx.fillRect(boar.x - 17, boar.y - 33, 34 * (boar.hp / 90), 3);
    }
  }

  drawWolf(ctx, wolf, time, night) {
    const bob = Math.sin(time * 9 + wolf.x) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y + 12, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.wolf;
    // Body, head, ears, tail — a grey wolf reads at a glance.
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y + bob, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = wolf.angle > -Math.PI / 2 && wolf.angle < Math.PI / 2 ? 1 : -1;
    ctx.beginPath();
    ctx.arc(wolf.x + dir * 22, wolf.y - 4 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.wolfDark;
    ctx.beginPath();
    ctx.moveTo(wolf.x + dir * 16, wolf.y - 11 + bob);
    ctx.lineTo(wolf.x + dir * 20, wolf.y - 22 + bob);
    ctx.lineTo(wolf.x + dir * 26, wolf.y - 10 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x - dir * 20, wolf.y - 2 + bob);
    ctx.lineTo(wolf.x - dir * 32, wolf.y - 10 + bob);
    ctx.lineTo(wolf.x - dir * 30, wolf.y + 2 + bob);
    ctx.closePath();
    ctx.fill();
    // Red eyes at night, amber by day.
    ctx.fillStyle = night ? '#ff5544' : '#ffb347';
    ctx.beginPath();
    ctx.arc(wolf.x + dir * 25, wolf.y - 6 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = COLOURS.wolfDark;
    ctx.lineWidth = 3;
    const step = Math.sin(time * 10 + wolf.y) * 4;
    ctx.beginPath();
    ctx.moveTo(wolf.x - 12, wolf.y + 8);
    ctx.lineTo(wolf.x - 12 + step, wolf.y + 16);
    ctx.moveTo(wolf.x + 12, wolf.y + 8);
    ctx.lineTo(wolf.x + 12 - step, wolf.y + 16);
    ctx.stroke();
    // Health pips above a hurt wolf.
    if (wolf.hp < 68) {
      ctx.fillStyle = '#222';
      ctx.fillRect(wolf.x - 18, wolf.y - 32, 36, 5);
      ctx.fillStyle = '#e2481e';
      ctx.fillRect(wolf.x - 17, wolf.y - 31, 34 * (wolf.hp / 68), 3);
    }
  }

  drawPlayer(ctx, world, time) {
    const p = world.player;
    const bob = p.moving ? Math.sin(time * 12) * 2 : 0;
    // A pale ring under the survivor so they always read against grass.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 19, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.healGlow > 0) {
      ctx.fillStyle = `rgba(125,219,106,${0.25 * p.healGlow})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    // Legs, body, head, hair, and the axe/spear in hand.
    ctx.fillStyle = COLOURS.playerPants;
    const step = p.moving ? Math.sin(time * 12) * 5 : 0;
    ctx.fillRect(p.x - 8, p.y + 2, 6, 12 + step * 0.4);
    ctx.fillRect(p.x + 2, p.y + 2, 6, 12 - step * 0.4);
    ctx.fillStyle = p.hurtFlash > 0.4 ? '#ff7a6b' : COLOURS.playerShirt;
    roundRect(ctx, p.x - 11, p.y - 12, 22, 16, 5);
    ctx.fill();
    ctx.fillStyle = COLOURS.playerSkin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 20 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a2f1d';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 23 + bob, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    // Tool: spear when crafted, axe otherwise, swinging while gathering.
    const swingAngle = p.swing > 0 ? -0.9 + p.swing * 1.6 : -0.4;
    ctx.save();
    ctx.translate(p.x + p.facing * 12, p.y - 4);
    ctx.rotate(swingAngle * p.facing);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -20);
    ctx.stroke();
    if (world.inventory.spear > 0) {
      ctx.fillStyle = '#c9c9c9';
      ctx.beginPath();
      ctx.moveTo(-4, -20);
      ctx.lineTo(0, -30);
      ctx.lineTo(4, -20);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(-8, -22);
      ctx.lineTo(8, -22);
      ctx.lineTo(6, -14);
      ctx.lineTo(-6, -14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Gather progress ring.
    if (world.gather) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 20, 20, -Math.PI / 2, -Math.PI / 2 + world.gather.progress * Math.PI * 2);
      ctx.stroke();
    }
  }

  drawHUD(ctx, world, showCraft) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.textBaseline = 'alphabetic';
    // Top-left: day, time-of-day dial, score. Three rows: title, sun/moon
    // + label, then a full-width time bar — nothing overlaps anything.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, 12, 12, 250, 84, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${world.day}  •  Score ${score(world)}`, 24, 36);
    const frac = CONFIG.dayLength / (CONFIG.dayLength + CONFIG.nightLength);
    const night = isNight(world);
    ctx.fillStyle = night ? '#8fb7ff' : '#ffd23f';
    ctx.beginPath();
    ctx.arc(36, 58, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(night ? 'Night — wolves hunt' : 'Daylight', 50, 62);
    // Time bar.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(24, 72, 226, 9);
    ctx.fillStyle = night ? '#5a7bd6' : '#ffcf4d';
    ctx.fillRect(24, 72, 226 * world.timeOfDay, 9);

    // Top-right: health and hunger bars.
    bar(ctx, W - 232, 16, 220, 18, world.health / CONFIG.healthMax, '#e2481e', `❤ ${Math.ceil(world.health)}`);
    bar(ctx, W - 232, 42, 220, 18, world.hunger / CONFIG.hungerMax, '#e8a13c', `🍖 ${Math.ceil(world.hunger)}`);
    if (world.hunger < 25) {
      ctx.fillStyle = '#ff6b5e';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('HUNGRY — press Q to eat berries', W - 12, 78);
    }

    // Bottom: inventory hotbar.
    const items = [
      { icon: '🪵', label: 'Wood', value: world.inventory.wood },
      { icon: '🪨', label: 'Stone', value: world.inventory.stone },
      { icon: '🫐', label: 'Berries', value: world.inventory.berry },
      { icon: '🥩', label: 'Meat', value: world.inventory.meat },
      { icon: '🍖', label: 'Cooked', value: world.inventory.cooked },
      { icon: '🔱', label: 'Spear', value: world.inventory.spear },
    ];
    const slotW = 86;
    const totalW = items.length * slotW + 10;
    const startX = (W - totalW) / 2;
    const y = H - 56;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, startX - 6, y - 6, totalW + 12, 52, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    items.forEach((item, i) => {
      const x = startX + i * slotW + slotW / 2;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(item.icon, x, y + 20);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`${item.label} ${item.value}`, x, y + 40);
      ctx.fillStyle = '#cfd6dd';
    });

    // Craft buttons, bottom-right.
    const recipes = [
      { name: 'campfire', label: '🔥 Campfire  5🪵 3🪨  [1]' },
      { name: 'shelter', label: '⛺ Shelter  10🪵 4🪨  [2]' },
      { name: 'spear', label: '🔱 Spear  3🪵 2🪨  [3]' },
    ];
    ctx.textAlign = 'left';
    recipes.forEach((r, i) => {
      const bx = W - 226;
      const by = H - 170 + i * 40;
      const afford = world.inventory.wood >= CONFIG.recipes[r.name].wood
        && world.inventory.stone >= CONFIG.recipes[r.name].stone
        && !(r.name === 'spear' && world.inventory.spear >= 1);
      ctx.fillStyle = afford ? 'rgba(46,125,50,0.85)' : 'rgba(0,0,0,0.55)';
      roundRect(ctx, bx, by, 214, 32, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(r.label, bx + 10, by + 21);
    });
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, W - 226, H - 210, 214, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('C craft panel  •  E cook at fire', W - 216, H - 191);

    // Craft panel overlay.
    if (showCraft) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, W, H);
      const pw = 460;
      const ph = 300;
      const px = (W - pw) / 2;
      const py = (H - ph) / 2;
      ctx.fillStyle = '#243020';
      roundRect(ctx, px, py, pw, ph, 14);
      ctx.fill();
      ctx.strokeStyle = '#5d8a3c';
      ctx.lineWidth = 2;
      roundRect(ctx, px, py, pw, ph, 14);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Crafting — Emberwild Hollow', W / 2, py + 40);
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillStyle = '#cfd6dd';
      ctx.fillText('Build near your survivor. Firelight keeps wolves away;', W / 2, py + 66);
      ctx.fillText('shelter slowly heals you when you are fed.', W / 2, py + 86);
      const lines = [
        ['🔥 Campfire', '5 wood + 3 stone', 'Light & warmth — wolves will not cross it.'],
        ['⛺ Shelter', '10 wood + 4 stone', 'Rest nearby to recover health.'],
        ['🔱 Spear', '3 wood + 2 stone', 'Stronger strikes against wolves (Space).'],
        ['🍖 Cooked meat', '1 raw meat + campfire', 'Press E by a fire. Restores 48 hunger.'],
      ];
      lines.forEach((line, i) => {
        const ly = py + 118 + i * 40;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(line[0], px + 24, ly);
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillStyle = '#ffd23f';
        ctx.fillText(line[1], px + 170, ly);
        ctx.fillStyle = '#cfd6dd';
        ctx.fillText(line[2], px + 24, ly + 18);
      });
      ctx.fillStyle = '#ffd23f';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press 1 / 2 / 3 to craft  •  C or Esc to close', W / 2, py + ph - 18);
    }

    // Transient message banner.
    if (world.messageTimer > 0 && world.message) {
      ctx.font = 'bold 15px system-ui, sans-serif';
      const tw = ctx.measureText(world.message).width;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      roundRect(ctx, (W - tw) / 2 - 14, 106, tw + 28, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, W / 2, 126);
    }
    // Controls hint, bottom-left.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, 12, H - 56, 250, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move  •  E / click gather  •  Space attack', 22, H - 38);
    ctx.fillText('Q eat berry  •  F eat meat  •  P pause  •  M mute', 22, H - 20);
  }

  drawMenu(ctx, world) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.fillStyle = 'rgba(10,20,10,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('EMBERWILD HOLLOW', W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('A tiny survival game — gather, build, and outlast the night.', W / 2, 190);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6dd';
    const lines = [
      '🪵 Chop trees, mine stone, pick berries — press E or click beside them.',
      '🔥 Craft a campfire (1), a shelter (2), a spear (3). Firelight holds wolves back.',
      '🌙 At night the wolves hunt. Eat berries (Q) to stay fed; hunger drains health.',
      '🐗 By day the boars charge — sidestep the red !, then strike back.',
      '🏕️ Rest by your shelter while fed to heal. Survive as many days as you can.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 240 + i * 30));
    ctx.fillStyle = '#2e7d32';
    roundRect(ctx, W / 2 - 130, 400, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('▶  Start surviving', W / 2, 436);
    ctx.fillStyle = '#9aa5ad';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Click the button or press Enter — WASD to move, mouse to gather & fight', W / 2, 490);
  }

  drawPaused(ctx) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('Paused', W / 2, H / 2 - 10);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6dd';
    ctx.fillText('Press P to keep surviving', W / 2, H / 2 + 26);
  }

  drawGameOver(ctx, world) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.fillStyle = 'rgba(20,5,5,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('The hollow claims you…', W / 2, 200);
    ctx.fillStyle = '#fff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(`You survived ${world.day - 1} day${world.day - 1 === 1 ? '' : 's'} — score ${score(world)}`, W / 2, 250);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6dd';
    ctx.fillText(`Gathered ${world.gathered} times  •  Built ${world.built} things  •  Wolves slain ${world.wolvesSlain}  •  Boars slain ${world.boarsSlain}`, W / 2, 286);
    ctx.fillStyle = '#2e7d32';
    roundRect(ctx, W / 2 - 130, 330, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('↻  Try again (R)', W / 2, 366);
  }

  draw(world, state, showCraft, time) {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (this.groundSeed !== world.seed) this.buildGround(world);
    const camX = clamp(world.player.x - canvas.width / 2, 0, CONFIG.worldWidth - canvas.width);
    const camY = clamp(world.player.y - canvas.height / 2, 0, CONFIG.worldHeight - canvas.height);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-camX, -camY);
    ctx.drawImage(this.ground, 0, 0);
    // Y-sorted draw: things lower on screen draw over things higher up.
    const drawables = [];
    for (const t of world.trees) drawables.push({ y: t.y, fn: () => this.drawTree(ctx, t, time) });
    for (const r of world.rocks) drawables.push({ y: r.y, fn: () => this.drawRock(ctx, r) });
    for (const b of world.bushes) drawables.push({ y: b.y, fn: () => this.drawBush(ctx, b, time) });
    for (const s of world.shelters) drawables.push({ y: s.y, fn: () => this.drawShelter(ctx, s) });
    for (const f of world.campfires) drawables.push({ y: f.y, fn: () => this.drawCampfire(ctx, f, time) });
    for (const w of world.wolves) drawables.push({ y: w.y, fn: () => this.drawWolf(ctx, w, time, isNight(world)) });
    for (const b of world.boars) drawables.push({ y: b.y, fn: () => this.drawBoar(ctx, b, time) });
    drawables.push({ y: world.player.y, fn: () => this.drawPlayer(ctx, world, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    // Particles and floaters.
    for (const pt of world.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    // Rain streaks.
    if (world.rain > 0.3) {
      ctx.strokeStyle = 'rgba(180,200,255,0.35)';
      ctx.lineWidth = 1;
      const t = time * 900;
      for (let i = 0; i < 90; i++) {
        const rx = ((i * 137 + t) % (CONFIG.worldWidth + 100)) - 50;
        const ry = ((i * 251 + t * 1.6) % (CONFIG.worldHeight + 100)) - 50;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 14);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Night darkness with holes of warm light at fires and the player.
    // Painted on a spare canvas so the holes cut only the dark, never the
    // world beneath it. Nights stay readable: the dark never passes
    // about half opacity.
    const light = daylight(world);
    if (light < 0.95) {
      const darkness = (0.95 - light) * 0.7;
      const dctx = this.dark.getContext('2d');
      dctx.clearRect(0, 0, canvas.width, canvas.height);
      dctx.globalCompositeOperation = 'source-over';
      dctx.fillStyle = `rgba(8,12,34,${clamp(darkness, 0, 0.52)})`;
      dctx.fillRect(0, 0, canvas.width, canvas.height);
      dctx.globalCompositeOperation = 'destination-out';
      const lights = [];
      for (const f of world.campfires) lights.push({ x: f.x - camX, y: f.y - camY, r: CONFIG.firelightRadius + 30 });
      lights.push({ x: world.player.x - camX, y: world.player.y - camY, r: 115 });
      for (const l of lights) {
        const grad = dctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
        grad.addColorStop(0, 'rgba(0,0,0,0.95)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = grad;
        dctx.beginPath();
        dctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
        dctx.fill();
      }
      ctx.drawImage(this.dark, 0, 0);
      // Warm tint inside the firelight, drawn additively over the dark.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of world.campfires) {
        const grad = ctx.createRadialGradient(f.x - camX, f.y - camY, 5, f.x - camX, f.y - camY, CONFIG.firelightRadius);
        grad.addColorStop(0, 'rgba(255,150,40,0.20)');
        grad.addColorStop(1, 'rgba(255,150,40,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x - camX, f.y - camY, CONFIG.firelightRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    this.drawHUD(ctx, world, showCraft);
    if (state === 'menu') this.drawMenu(ctx, world);
    if (state === 'paused') this.drawPaused(ctx);
    if (world.over) this.drawGameOver(ctx, world);
  }
}
