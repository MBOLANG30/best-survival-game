// Emberwild Hollow — a tiny seeded random generator (mulberry32) so the
// world is the same every time a seed is given, and different per seed.
// The game never calls Math.random for world layout: screenshots and
// replays of the same seed show the same hollow.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickInRange(rand, min, max) {
  return min + rand() * (max - min);
}

export function pickInt(rand, min, max) {
  return Math.floor(pickInRange(rand, min, max + 1));
}

export function pickOne(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
