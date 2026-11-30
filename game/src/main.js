// Emberwild Hollow — the entry point the browser runs. One clear job:
// own the game loop, the menu / playing / paused / over states, the
// craft-panel toggle and button clicks, the ?shot= presets, and the small
// window hooks the play-test drives (window.__emberwild). All simulation
// lives in world.js; all drawing lives in render.js.
import { CONFIG } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer } from './render.js';
import { makeWorld, updateWorld, cookMeat, craft, canCraft, score } from './world.js';
import { applyShot } from './shots.js';
import { mulberry32 } from './random.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? '1') || 1;
const shotName = params.get('shot');

canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;

const input = new Input(canvas);
const sounds = new SoundBank();
const renderer = new Renderer(canvas);
const rand = mulberry32(seed * 7919 + 13);

let world = makeWorld(seed);
let state = 'menu'; // menu | playing | paused
let showCraft = false;
let lastTime = performance.now();
let elapsed = 0;

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// Screenshot presets jump straight into play (or open the craft panel).
if (shotName) {
  const preset = applyShot(world, shotName, sounds);
  if (preset === 'menu-off') state = 'playing';
  if (preset === 'craft-open') {
    state = 'playing';
    showCraft = true;
  }
}

function startGame() {
  state = 'playing';
  showCraft = false;
  sounds.ensure();
  sounds.click();
  announce('Surviving. Gather wood and stone, build a campfire before night.');
}

function restartGame() {
  world = makeWorld(seed);
  state = 'playing';
  showCraft = false;
  announce('A new hollow, a new chance. Day 1.');
}

function craftButtonRects() {
  const W = canvas.width;
  const H = canvas.height;
  return [
    { name: 'campfire', x: W - 226, y: H - 170, w: 214, h: 32 },
    { name: 'shelter', x: W - 226, y: H - 130, w: 214, h: 32 },
    { name: 'spear', x: W - 226, y: H - 90, w: 214, h: 32 },
  ];
}

function handleClicks() {
  if (!input.mouse.clicked) return;
  const mx = input.mouse.x;
  const my = input.mouse.y;
  input.consumeClick();
  if (state === 'menu') {
    if (mx >= canvas.width / 2 - 130 && mx <= canvas.width / 2 + 130 && my >= 400 && my <= 456) {
      startGame();
    }
    return;
  }
  if (world.over) {
    if (mx >= canvas.width / 2 - 130 && mx <= canvas.width / 2 + 130 && my >= 330 && my <= 386) {
      restartGame();
    }
    return;
  }
  if (state !== 'playing') return;
  // Craft buttons eat the click so it never becomes a gather swing.
  for (const rect of craftButtonRects()) {
    if (mx >= rect.x && mx <= rect.x + rect.w && my >= rect.y && my <= rect.y + rect.h) {
      if (canCraft(world, rect.name)) {
        craft(world, rect.name, sounds);
      } else {
        world.message = `Need ${CONFIG.recipes[rect.name].wood} wood + ${CONFIG.recipes[rect.name].stone} stone for ${rect.name}.`;
        world.messageTimer = 2.5;
      }
      input.mouse.down = false;
      return;
    }
  }
  // The "C craft panel" hint bar toggles the panel.
  if (mx >= canvas.width - 226 && mx <= canvas.width - 12 && my >= canvas.height - 210 && my <= canvas.height - 180) {
    showCraft = !showCraft;
    sounds.click();
    input.mouse.down = false;
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;
  handleClicks();
  if (input.pressed('Enter') && state === 'menu') startGame();
  if (input.pressed('KeyR') && world.over) restartGame();
  const pausePressed = input.pressed('KeyP');
  if (pausePressed && state === 'playing' && !world.over) {
    state = 'paused';
    showCraft = false;
  } else if (pausePressed && state === 'paused') {
    state = 'playing';
  }
  if (input.pressed('KeyC') && state === 'playing' && !world.over) showCraft = !showCraft;
  if (input.pressed('Escape')) showCraft = false;
  if (input.pressed('KeyM')) {
    const muted = sounds.toggleMute();
    world.message = muted ? 'Sound off (M to turn back on).' : 'Sound on.';
    world.messageTimer = 2;
  }
  // Cook with E near a fire — but E is also gather, so cooking wins only
  // when raw meat is held and no resource is in reach.
  if (input.pressed('KeyE') && state === 'playing' && world.inventory.meat > 0) {
    cookMeat(world, sounds);
  }
  if (state === 'playing' && !world.over) {
    try {
      updateWorld(world, dt, input, sounds, rand);
    } catch (err) {
      // One bad frame must never freeze the game: log it and keep playing.
      console.error('updateWorld failed:', err);
    }
  }
  renderer.draw(world, state, showCraft, elapsed);
  requestAnimationFrame(frame);
}

// Hooks for the automated play-test: read-only state plus a few actions.
window.__emberwild = {
  get world() { return world; },
  get state() { return state; },
  get showCraft() { return showCraft; },
  get score() { return score(world); },
  start: startGame,
  restart: restartGame,
  setShowCraft(value) { showCraft = value; },
};

announce('Emberwild Hollow loaded. Press Enter or click Start surviving.');
requestAnimationFrame(frame);
