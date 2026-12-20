// terrain.js — the procedural Meridian valley: one analytic height field
// plus named places (runway, town, lake, canyon, river) every other module
// can ask about. World units are metres; x = east, y = north, z = up.

export const RUNWAY = { x: 0, y: 0, length: 1900, width: 64, headingDeg: 360, elevation: 120 };
export const TOWN = { x: -1900, y: 3000, radius: 780, name: 'Meridian Town' };
export const LAKE = { x: 3000, y: 3600, radius: 980, elevation: 96, name: 'Glass Lake' };
export const CANYON = { x: -3600, width: 520, name: 'Red Canyon' };
export const FARM = { x: 1500, y: 1500, name: 'Hallow Farm' };
export const RESCUE = { x: -800, y: 7200, name: 'Rescue Ridge' };

// Deterministic hash noise so the valley is identical on every load.
export function hashNoise(ix, iy) {
  let h = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function smoothNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hashNoise(ix, iy), b = hashNoise(ix + 1, iy);
  const c = hashNoise(ix, iy + 1), d = hashNoise(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
function blendToward(height, target, distance, radius) {
  if (distance >= radius) return height;
  const t = 1 - distance / radius;
  return lerp(height, target, t * t * (3 - 2 * t));
}

// The river snakes north past the town and under two bridges.
export function riverCentreX(y) { return 850 + 620 * Math.sin(y / 1500) + 180 * Math.sin(y / 520); }

export function terrainHeightAt(x, y) {
  // Rolling farmland base.
  let h = 118 + 46 * smoothNoise(x / 900, y / 900) + 18 * smoothNoise(x / 260, y / 260);
  // Northern range: rises hard beyond y = 5600, snow above ~950 m.
  const range = clamp((y - 5400) / 2600, 0, 1);
  h += range * range * (620 + 520 * smoothNoise(x / 1100 + 7, y / 1100));
  // Eastern hills.
  const east = clamp((x - 4600) / 2400, 0, 1);
  h += east * east * 420 * (0.5 + smoothNoise(x / 800, y / 800 + 3));
  // Red Canyon: high walls, a flyable channel along x = CANYON.x.
  const canyonBand = clamp(1 - Math.abs(x - CANYON.x) / 1500, 0, 1);
  const channel = clamp(Math.abs(x - CANYON.x) / (CANYON.width / 2), 0, 1);
  if (y > -600 && y < 5600) h += canyonBand * (90 + 430 * channel * channel);
  // Carve the river.
  const riverDist = Math.abs(x - riverCentreX(y));
  h = blendToward(h, 92, riverDist, 190);
  // Flatten the named places so buildings and the strip sit sensibly.
  h = blendToward(h, RUNWAY.elevation, Math.hypot(x - RUNWAY.x, (y - RUNWAY.y) * 0.55), 1500);
  h = blendToward(h, 128, Math.hypot(x - TOWN.x, y - TOWN.y), 1250);
  h = blendToward(h, LAKE.elevation - 14, Math.hypot(x - LAKE.x, y - LAKE.y), LAKE.radius + 420);
  h = blendToward(h, 150, Math.hypot(x - FARM.x, y - FARM.y), 700);
  return h;
}

export function isOverWater(x, y) {
  if (Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.radius) return true;
  return Math.abs(x - riverCentreX(y)) < 85;
}
export function isOnRunway(x, y) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
         Math.abs(y - RUNWAY.y) < RUNWAY.length / 2;
}

// Colour for one ground cell, by height and land use. Patchwork fields are
// a chequer of crop colours aligned to a 420 m grid near the valley floor.
const FIELD_COLOURS = ['#7fae4c', '#a8bf57', '#d9c46a', '#5d9440', '#c2a15a', '#8fbf6a', '#6aa84f'];
export function groundColourAt(x, y, height, night) {
  let c;
  if (isOverWater(x, y)) c = '#2e6f9e';
  else if (height > 980) c = '#eef3f7';                    // snow caps
  else if (height > 640) c = '#8d8578';                    // bare rock
  else if (Math.abs(x - CANYON.x) < 1150 && height > 300) c = '#b06a42'; // canyon red
  else if (Math.hypot(x - TOWN.x, y - TOWN.y) < TOWN.radius) c = '#9a948a'; // town ground
  else if (height < 240) {
    const fx = Math.floor(x / 420), fy = Math.floor(y / 420);
    c = FIELD_COLOURS[Math.floor(hashNoise(fx, fy) * FIELD_COLOURS.length)];
  } else c = height < 420 ? '#5f8f4a' : '#4c7a44';         // pasture, then forest
  return night ? shadeColour(c, 0.24) : c; // deep night ground so town/runway lights pop
}
export function shadeColour(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * factor);
  const g = Math.min(255, ((n >> 8) & 255) * factor);
  const b = Math.min(255, (n & 255) * factor);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Seeded town: streets of blocks with lit windows at night.
export function buildTownBuildings() {
  const buildings = [];
  for (let i = 0; i < 150; i++) {
    const a = hashNoise(i, 11) * Math.PI * 2;
    const r = Math.sqrt(hashNoise(i, 23)) * (TOWN.radius - 90);
    const x = TOWN.x + Math.cos(a) * r, y = TOWN.y + Math.sin(a) * r;
    buildings.push({
      x, y, w: 34 + hashNoise(i, 31) * 46, d: 34 + hashNoise(i, 41) * 46,
      h: 22 + Math.pow(hashNoise(i, 53), 2) * 95,
      tone: 0.75 + hashNoise(i, 67) * 0.5, seed: i,
    });
  }
  return buildings;
}
// Scattered pines on the slopes, wind turbines on the eastern ridge.
export function buildTrees() {
  const trees = [];
  for (let i = 0; i < 420; i++) {
    const x = -6500 + hashNoise(i, 71) * 13000;
    const y = -2600 + hashNoise(i, 83) * 10500;
    const h = terrainHeightAt(x, y);
    if (h < 170 || h > 760 || isOverWater(x, y) || isOnRunway(x, y)) continue;
    if (Math.hypot(x - TOWN.x, y - TOWN.y) < TOWN.radius) continue;
    trees.push({ x, y, h, s: 13 + hashNoise(i, 97) * 12 });
  }
  return trees;
}
export const TURBINES = [
  { x: 5200, y: 1800 }, { x: 5600, y: 2600 }, { x: 5050, y: 3400 }, { x: 5850, y: 4200 },
];
export const BRIDGES = [{ y: 2050 }, { y: 4300 }];
export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: -7000 + hashNoise(i, 101) * 14000,
  y: -3000 + hashNoise(i, 103) * 12000,
  z: 1150 + hashNoise(i, 107) * 650,
  s: 260 + hashNoise(i, 109) * 420,
}));
export function placeNameNear(x, y) {
  const places = [TOWN, LAKE, FARM, RESCUE, { x: CANYON.x, y: 2400, name: CANYON.name }];
  let best = 'Meridian Valley', bestD = 1e9;
  for (const p of places) {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) { bestD = d; best = p.name; }
  }
  return bestD < 2400 ? best : 'Meridian Valley';
}
