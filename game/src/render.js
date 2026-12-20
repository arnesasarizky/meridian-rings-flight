// render.js — pseudo-3D scene renderer. A pinhole projector turns the
// analytic valley (terrain.js) into painter-sorted ground cells, then lays
// the river, lake, runway, town, canyon, rings and weather over it.
import {
  terrainHeightAt, groundColourAt, shadeColour, riverCentreX,
  RUNWAY, LAKE, TOWN, BRIDGES, TURBINES, CLOUDS,
  buildTownBuildings, buildTrees,
} from './terrain.js';
import { drawChasePlane, drawLeadPlane } from './plane.js';

const BUILDINGS = buildTownBuildings();
const TREES = buildTrees();

export function makeProjector(state, W, H, camera) {
  const back = camera === 'chase' ? 42 : 0;
  const camX = state.x - Math.sin(state.heading) * back;
  const camY = state.y - Math.cos(state.heading) * back;
  const camZ = state.z + (camera === 'chase' ? 15 : 3);
  const focal = H * 0.92;
  const cx = W / 2;
  const horizonY = H * 0.455 + state.pitch * focal * 0.85;
  const sinH = Math.sin(state.heading), cosH = Math.cos(state.heading);
  const rollTilt = -state.roll * 0.82;
  const cosR = Math.cos(rollTilt), sinR = Math.sin(rollTilt);
  return function project(x, y, z) {
    const dx = x - camX, dy = y - camY;
    const fwd = dx * sinH + dy * cosH;
    if (fwd < 9) return null;
    const right = dx * cosH - dy * sinH;
    let sx = cx + right / fwd * focal;
    let sy = horizonY - (z - camZ) / fwd * focal;
    const ox = sx - cx, oy = sy - horizonY;
    sx = cx + ox * cosR - oy * sinR;
    sy = horizonY + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: focal / fwd };
  };
}
function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fill();
}
function quadAt(project, x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4) {
  const pts = [project(x1, y1, z1), project(x2, y2, z2), project(x3, y3, z3), project(x4, y4, z4)];
  return pts.some((p) => !p) ? null : pts;
}

export function drawScene(ctx, W, H, state, mission, extras) {
  const { time, camera, nextRing, zone, lead } = extras;
  const weather = mission.weather;
  const night = !!weather.night, dusk = !!weather.dusk, storm = !!weather.storm;
  const project = makeProjector(state, W, H, camera);
  drawSky(ctx, W, H, state, { night, dusk, storm, time });
  // base ground wash under the horizon (covers cells clipped by the camera)
  const horizonY = H * 0.455 + state.pitch * H * 0.78;
  ctx.fillStyle = night ? '#16281e' : storm ? '#4c6a4a' : dusk ? '#5d7a4c' : '#6f9e52';
  ctx.fillRect(0, Math.max(0, horizonY), W, H);
  drawGroundCells(ctx, W, H, state, project, night, storm);
  drawRiverAndLake(ctx, state, project, night, time);
  drawRunway(ctx, state, project, night, time);
  drawBridgesAndTurbines(ctx, state, project, time, night);
  drawTown(ctx, state, project, night);
  drawTrees(ctx, state, project, night);
  // clouds before objectives so rings/labels are never hidden behind them
  drawClouds(ctx, state, project, { night, storm, time });
  if (zone) drawTargetZone(ctx, project, zone, time);
  if (mission.rings) mission.rings.forEach((ringDef, i) =>
    drawRing(ctx, project, ringDef, i === nextRing, i < nextRing, time));
  if (lead) {
    const p = project(lead.x, lead.y, lead.z);
    if (p) drawLeadPlane(ctx, p.x, p.y, Math.min(1.15, p.scale * 0.55), lead.roll, time);
  }
  if (storm) drawRain(ctx, W, H, time, state);
  drawBirds(ctx, W, H, state, time, night);
  if (camera === 'chase') {
    drawChasePlane(ctx, W / 2, H * 0.665, Math.min(1.06, W / 1180), state, time);
  }
  // gentle vignette to seat the scene
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, night ? 'rgba(0,0,10,0.42)' : 'rgba(10,25,45,0.20)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function drawSky(ctx, W, H, state, { night, dusk, storm, time }) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  if (night) { sky.addColorStop(0, '#050b1d'); sky.addColorStop(0.7, '#10233f'); sky.addColorStop(1, '#1d3550'); }
  else if (storm) { sky.addColorStop(0, '#3d4c5c'); sky.addColorStop(0.75, '#6b7d8c'); sky.addColorStop(1, '#93a3ad'); }
  else if (dusk) { sky.addColorStop(0, '#2e4470'); sky.addColorStop(0.55, '#8a5f7d'); sky.addColorStop(0.85, '#e8875a'); sky.addColorStop(1, '#f7b267'); }
  else { sky.addColorStop(0, '#2f7fd0'); sky.addColorStop(0.55, '#6db3e8'); sky.addColorStop(0.88, '#bfe2f7'); sky.addColorStop(1, '#e6f4fd'); }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  if (night) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 170; i++) {
      const x = (Math.sin(i * 127.1) * 0.5 + 0.5) * W;
      const y = (Math.sin(i * 311.7) * 0.5 + 0.5) * H * 0.5;
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.3 + i));
      ctx.fillRect(x, y, i % 9 === 0 ? 2.6 : 1.5, i % 9 === 0 ? 2.6 : 1.5);
    }
    ctx.globalAlpha = 1;
  }
  // sun (or moon) placed by relative bearing so turning moves it honestly
  const sunBearing = dusk ? 4.4 : 2.2, moonBearing = 5.6;
  const rel = ((night ? moonBearing : sunBearing) - state.heading + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  if (Math.abs(rel) < 1.25 && !storm) {
    const sx = W / 2 + Math.tan(rel) * H * 0.92;
    const sy = H * (dusk ? 0.4 : night ? 0.16 : 0.15) + state.pitch * H * 0.7;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, night ? 90 : 190);
    glow.addColorStop(0, night ? 'rgba(220,232,255,0.85)' : 'rgba(255,236,170,0.95)');
    glow.addColorStop(0.25, night ? 'rgba(170,195,240,0.28)' : 'rgba(255,205,110,0.42)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, night ? 90 : 190, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = night ? '#e9eff8' : '#fff3c4';
    ctx.beginPath(); ctx.arc(sx, sy, night ? 27 : 36, 0, Math.PI * 2); ctx.fill();
    if (night) { ctx.fillStyle = '#c8d4e4'; ctx.beginPath(); ctx.arc(sx - 9, sy - 6, 6, 0, Math.PI * 2); ctx.fill(); }
  }
}

function drawGroundCells(ctx, W, H, state, project, night, storm) {
  const cell = 235, span = 21; // finer cells = patchwork fields read at distance
  const baseX = Math.round(state.x / cell) * cell;
  const baseY = Math.round(state.y / cell) * cell;
  const cells = [];
  for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
    const x = baseX + i * cell, y = baseY + j * cell;
    const dist = Math.hypot(x - state.x, y - state.y);
    if (dist > 5600) continue;
    cells.push({ x, y, dist });
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const c of cells) {
    const pts = quadAt(project,
      c.x - cell / 2, c.y - cell / 2, terrainHeightAt(c.x - cell / 2, c.y - cell / 2),
      c.x + cell / 2, c.y - cell / 2, terrainHeightAt(c.x + cell / 2, c.y - cell / 2),
      c.x + cell / 2, c.y + cell / 2, terrainHeightAt(c.x + cell / 2, c.y + cell / 2),
      c.x - cell / 2, c.y + cell / 2, terrainHeightAt(c.x - cell / 2, c.y + cell / 2));
    if (!pts) continue;
    if (pts.every((p) => p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80)) continue;
    const h = terrainHeightAt(c.x, c.y);
    let colour = groundColourAt(c.x, c.y, h, night);
    if (!night && colour.startsWith('#')) {
      const fog = Math.min(0.55, c.dist / 9000);
      colour = mixColour(colour, storm ? '#8b9aa4' : '#cfe6f7', fog);
      const relief = 0.92 + Math.min(0.16, Math.max(0, (h - 130) / 2600));
      colour = shadeRgb(colour, relief);
    }
    poly(ctx, pts, colour);
  }
}
function mixColour(hex, other, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16);
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return `rgb(${r | 0},${g | 0},${bl | 0})`;
}
function shadeRgb(rgb, f) {
  const m = rgb.match(/\d+/g).map(Number);
  return `rgb(${Math.min(255, m[0] * f) | 0},${Math.min(255, m[1] * f) | 0},${Math.min(255, m[2] * f) | 0})`;
}

function drawRiverAndLake(ctx, state, project, night, time) {
  // lake disc with a sun-glint shimmer
  const lakePts = [];
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2;
    const p = project(LAKE.x + Math.cos(a) * LAKE.radius, LAKE.y + Math.sin(a) * LAKE.radius, LAKE.elevation);
    if (p) lakePts.push(p);
  }
  if (lakePts.length > 8) {
    poly(ctx, lakePts, night ? '#14334d' : '#2f7fb8');
    ctx.strokeStyle = night ? 'rgba(150,200,255,0.35)' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    lakePts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.stroke();
  }
  // river ribbon following its sine course
  for (let y = Math.floor((state.y - 4200) / 300) * 300; y < state.y + 6200; y += 300) {
    const x1 = riverCentreX(y), x2 = riverCentreX(y + 300);
    const pts = quadAt(project, x1 - 88, y, 95, x1 + 88, y, 95, x2 + 88, y + 300, 95, x2 - 88, y + 300, 95);
    if (pts) poly(ctx, pts, night ? '#173d5c' : '#3586c2');
  }
  void time;
}

function drawRunway(ctx, state, project, night, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, z = RUNWAY.elevation + 1;
  const strip = quadAt(project, -hw, -hl, z, hw, -hl, z, hw, hl, z, -hw, hl, z);
  if (!strip) return;
  poly(ctx, strip, night ? '#39434e' : '#3c454e'); // pale at night so the strip reads
  // threshold piano keys + centreline dashes + edge lines
  const line = (x1, y1, x2, y2, w, colour) => {
    const a = project(x1, y1, z + 0.6), b = project(x2, y2, z + 0.6);
    if (!a || !b) return;
    ctx.strokeStyle = colour; ctx.lineWidth = Math.max(1, w * a.scale);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  for (let i = -3; i <= 3; i++) if (i !== 0) line(i * 7.5, -hl + 18, i * 7.5, -hl + 120, 3.4, '#f2f6fa');
  for (let y = -hl + 190; y < hl - 120; y += 130) line(0, y, 0, y + 66, 2.6, '#f2f6fa');
  line(-hw + 2, -hl, -hw + 2, hl, 1.6, '#e8eef4');
  line(hw - 2, -hl, hw - 2, hl, 1.6, '#e8eef4');
  // touchdown zone bars
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    line(s * 11, -hl + 300 + i * 90, s * 11, -hl + 350 + i * 90, 4.4, '#f2f6fa');
  // approach light line south of the threshold + sequenced flashers
  for (let i = 1; i <= 9; i++) {
    const p = project(0, -hl - i * 95, 118);
    if (!p) continue;
    const flash = night && Math.floor(time * 2.4 - i * 0.55) % 9 === 0;
    if (night) { // halo so the approach line burns through the dark
      const halo = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 17);
      halo.addColorStop(0, flash ? 'rgba(255,255,255,0.85)' : 'rgba(255,217,138,0.5)');
      halo.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = flash ? '#ffffff' : night ? '#ffd98a' : 'rgba(255,240,200,0.75)';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(6.5, Math.max(1.7, 4.4 * p.scale)), 0, Math.PI * 2); ctx.fill();
  }
  // edge lights + PAPI
  for (let y = -hl; y <= hl; y += 118) for (const s of [-1, 1]) {
    const p = project(s * (hw + 7), y, z + 2);
    if (!p) continue;
    ctx.fillStyle = night ? '#ffe9a8' : 'rgba(255,244,205,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(5.5, Math.max(1.5, 3.8 * p.scale)), 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const p = project(-hw - 26 - i * 13, -hl + 330, z + 3);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4747';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(6.5, Math.max(2.1, 4.6 * p.scale)), 0, Math.PI * 2); ctx.fill();
  }
  // tower + hangars beside the strip
  drawBlock(ctx, project, 210, -240, 120, 46, 46, 118, night, 77);
  drawBlock(ctx, project, 250, 260, 120, 150, 70, 30, night, 78);
  drawBlock(ctx, project, 250, 480, 120, 150, 70, 30, night, 79);
  void state;
}
function drawBlock(ctx, project, x, y, baseZ, w, d, h, night, seed) {
  const c = [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]];
  const top = c.map(([bx, by]) => project(bx, by, baseZ + h));
  const bot = c.map(([bx, by]) => project(bx, by, baseZ));
  if (top.some((p) => !p) || bot.some((p) => !p)) return;
  const tone = 0.72 + (seed % 5) * 0.09;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [bot[i], bot[j], top[j], top[i]],
      night ? shadeColour('#5d6a76', 0.4 * tone) : shadeColour('#aebac4', tone * (i % 2 ? 0.82 : 1)));
  }
  poly(ctx, top, night ? '#2c3947' : '#7e8b97');
  if (night) {
    ctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 14; i++) {
      const t = (Math.sin(seed * 31 + i * 17) * 0.5 + 0.5);
      const px = bot[0].x + (bot[1].x - bot[0].x) * t;
      const py = bot[0].y + (top[0].y - bot[0].y) * (0.25 + 0.6 * ((i * 37 % 10) / 10));
      ctx.fillRect(px, py, 3, 4);
    }
  }
}
function drawTown(ctx, state, project, night) {
  const near = BUILDINGS
    .map((b) => ({ b, d: Math.hypot(b.x - state.x, b.y - state.y) }))
    .filter(({ d }) => d < 6800)
    .sort((a, b2) => b2.d - a.d);
  for (const { b } of near) drawBlock(ctx, project, b.x, b.y, 126, b.w, b.d, b.h, night, b.seed);
  // street-light glow over the town at night
  if (night) {
    const p = project(TOWN.x, TOWN.y, 190);
    if (p) {
      const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, Math.max(40, 620 * p.scale));
      g.addColorStop(0, 'rgba(255,205,120,0.30)'); g.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(40, 620 * p.scale), 0, Math.PI * 2); ctx.fill();
    }
  }
}
function drawTrees(ctx, state, project, night) {
  const near = TREES
    .map((t) => ({ t, d: Math.hypot(t.x - state.x, t.y - state.y) }))
    .filter(({ d }) => d < 4200)
    .sort((a, b) => b.d - a.d)
    .slice(0, 240);
  for (const { t } of near) {
    const base = project(t.x, t.y, t.h);
    const tip = project(t.x, t.y, t.h + t.s * 1.9);
    if (!base || !tip) continue;
    const w = Math.max(1.5, t.s * base.scale * 0.62);
    ctx.fillStyle = night ? '#12291a' : '#2e5d33';
    ctx.beginPath();
    ctx.moveTo(base.x - w, base.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(base.x + w, base.y);
    ctx.closePath(); ctx.fill();
  }
}
function drawBridgesAndTurbines(ctx, state, project, time, night) {
  for (const bridge of BRIDGES) {
    const cx = riverCentreX(bridge.y);
    const deck = quadAt(project, cx - 260, bridge.y - 17, 128, cx + 260, bridge.y - 17, 128,
      cx + 260, bridge.y + 17, 128, cx - 260, bridge.y + 17, 128);
    if (deck) poly(ctx, deck, night ? '#39434d' : '#8b97a2');
    for (const s of [-1, 1]) {
      const a = project(cx + s * 90, bridge.y, 128), b = project(cx + s * 90, bridge.y, 196);
      if (a && b) {
        ctx.strokeStyle = night ? '#4d5a66' : '#d5dde4'; ctx.lineWidth = Math.max(1.5, 5 * a.scale);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }
  for (const t of TURBINES) {
    const baseZ = terrainHeightAt(t.x, t.y);
    const base = project(t.x, t.y, baseZ), hub = project(t.x, t.y, baseZ + 96);
    if (!base || !hub) continue;
    ctx.strokeStyle = night ? '#5d6b78' : '#eef3f7';
    ctx.lineWidth = Math.max(1.5, 4.5 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    const blade = 52 * hub.scale;
    ctx.lineWidth = Math.max(1, 3 * hub.scale);
    for (let i = 0; i < 3; i++) {
      const a = time * 1.7 + i * Math.PI * 2 / 3;
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade); ctx.stroke();
    }
  }
  void state;
}
function drawRing(ctx, project, ringDef, isNext, isDone, time) {
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2;
    const p = project(ringDef.x + Math.cos(a) * ringDef.r, ringDef.y, ringDef.z + Math.sin(a) * ringDef.r);
    if (p) pts.push(p);
  }
  if (pts.length < 10) return;
  const centre = project(ringDef.x, ringDef.y, ringDef.z);
  const colour = isDone ? 'rgba(80,220,130,0.4)' : isNext ? '#ffd23e' : 'rgba(90,220,255,0.75)';
  // light pillar so the next ring reads from far away
  if (isNext && centre) {
    const foot = project(ringDef.x, ringDef.y, terrainHeightAt(ringDef.x, ringDef.y));
    if (foot) {
      ctx.strokeStyle = 'rgba(255,210,62,0.35)';
      ctx.lineWidth = Math.max(2, 7 * centre.scale);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(centre.x, centre.y); ctx.stroke();
    }
  }
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(3, (isNext ? 11 + Math.sin(time * 5) * 2.4 : 7) * (centre ? centre.scale : 0.2));
  ctx.shadowColor = colour; ctx.shadowBlur = isNext ? 22 : 9;
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.stroke();
  ctx.restore();
  if (centre && isNext) {
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 17px Arial'; ctx.textAlign = 'center';
    ctx.fillText('▼ NEXT RING', centre.x, centre.y - ringDef.r * centre.scale - 16);
  }
}
function drawTargetZone(ctx, project, zone, time) {
  const groundZ = terrainHeightAt(zone.x, zone.y);
  const pts = [];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2;
    const p = project(zone.x + Math.cos(a) * zone.r, zone.y + Math.sin(a) * zone.r, groundZ + 3);
    if (p) pts.push(p);
  }
  if (pts.length > 8) {
    ctx.fillStyle = 'rgba(255,140,40,0.30)';
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff8c28'; ctx.lineWidth = 4; ctx.stroke();
  }
  const centre = project(zone.x, zone.y, groundZ + 3);
  const top = project(zone.x, zone.y, groundZ + 240 + Math.sin(time * 3) * 18);
  if (centre && top) {
    ctx.strokeStyle = 'rgba(255,140,40,0.55)'; ctx.lineWidth = Math.max(2, 6 * centre.scale);
    ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.fillStyle = '#ff8c28'; ctx.font = 'bold 17px Arial'; ctx.textAlign = 'center';
    ctx.fillText('▼ ' + zone.label, top.x, top.y - 12);
  }
}
function drawClouds(ctx, state, project, { night, storm, time }) {
  const drift = time * (storm ? 26 : 7);
  const near = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x + drift % 900 - state.x, c.y - state.y) }))
    .filter(({ d }) => d < 9500)
    .sort((a, b) => b.d - a.d);
  for (const { c } of near) {
    const p = project(c.x + (drift % 900), c.y, c.z);
    if (!p) continue;
    const w = Math.min(345, c.s * p.scale), h = w * 0.30; // cap: near clouds must not swallow the HUD
    if (w < 8) continue;
    ctx.fillStyle = night ? 'rgba(38,52,74,0.82)' : storm ? 'rgba(86,100,114,0.9)' : 'rgba(255,255,255,0.92)';
    for (const [ox, oy, s] of [[-0.42, 0.1, 0.62], [0, -0.14, 0.85], [0.44, 0.08, 0.66], [0.12, 0.18, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, w * s * 0.55, h * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = night ? 'rgba(20,30,48,0.5)' : storm ? 'rgba(60,72,84,0.55)' : 'rgba(190,214,235,0.65)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + h * 0.34, w * 0.52, h * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }
}
function drawRain(ctx, W, H, time, state) {
  ctx.strokeStyle = 'rgba(200,225,250,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const x = ((Math.sin(i * 91.7) * 0.5 + 0.5) * W + time * 420 * (1 + (i % 5) / 6)) % W;
    const y = ((Math.sin(i * 57.3) * 0.5 + 0.5) * H + time * 980) % H;
    ctx.moveTo(x, y); ctx.lineTo(x - 7 - state.roll * 12, y + 24);
  }
  ctx.stroke();
  // occasional lightning wash
  if (Math.sin(time * 0.7) > 0.996) { ctx.fillStyle = 'rgba(230,240,255,0.35)'; ctx.fillRect(0, 0, W, H); }
}
function drawBirds(ctx, W, H, state, time, night) {
  if (night) return;
  ctx.strokeStyle = 'rgba(30,45,60,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x = ((i * 173 + time * 34) % (W + 240)) - 120;
    const y = 130 + (i % 3) * 42 + Math.sin(time * 2 + i) * 9 + state.pitch * 160;
    const flap = Math.sin(time * 9 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + flap); ctx.quadraticCurveTo(x - 4, y - 5, x, y);
    ctx.quadraticCurveTo(x + 4, y - 5, x + 13, y + flap);
    ctx.stroke();
  }
}
