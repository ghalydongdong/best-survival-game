// Emberwild — world generation.
// A seeded valley: pine trees to chop, boulders to mine, berry bushes to pick,
// and a pond in the south-east corner. Everything is placed once at start with
// a small deterministic RNG so every run opens on the same fair map.

export const WORLD_W = 2600;
export const WORLD_H = 1900;

// Tiny mulberry32 RNG — deterministic, no dependencies.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POND = { x: 2050, y: 1330, r: 300 };

export function inPond(x, y) {
  const dx = x - POND.x, dy = y - POND.y;
  return dx * dx + dy * dy < POND.r * POND.r;
}

export function generateWorld(seed = 20261201) {
  const rng = makeRng(seed);
  const nodes = [];
  const clearOfSpawn = (x, y) => Math.hypot(x - 340, y - 320) > 190;
  const clearOfPond = (x, y) => !inPond(x, y) && Math.hypot(x - POND.x, y - POND.y) > POND.r + 60;
  const place = (kind, count, hp, r) => {
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 24; tries++) {
        const x = 70 + rng() * (WORLD_W - 140);
        const y = 70 + rng() * (WORLD_H - 140);
        if (!clearOfSpawn(x, y) || !clearOfPond(x, y)) continue;
        if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 74)) continue;
        nodes.push({ kind, x, y, hp, maxHp: hp, r, sway: rng() * Math.PI * 2, berries: kind === 'bush' ? 3 : 0 });
        break;
      }
    }
  };
  place('tree', 64, 3, 26);
  place('rock', 30, 4, 24);
  place('bush', 26, 1, 22);
  // Grass tufts and flowers are pure decoration, drawn cheaply.
  const decor = [];
  for (let i = 0; i < 420; i++) {
    decor.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, kind: rng() < 0.72 ? 'grass' : 'flower', s: 0.7 + rng() * 0.7 });
  }
  return { nodes, decor, pond: POND };
}
