// main.js — Meridian Rings game loop and screens: mission select, briefing,
// flight with objective checking, pause/help, debrief with medals, and the
// deterministic ?shot= scenes used for the entry screenshots.
import { AIRCRAFT, MISSIONS, medalForScore, objectiveTextFor } from './missions.js';
import { createFlightState, stepFlight, airspeedKt, altitudeFt } from './physics.js';
import { terrainHeightAt, isOnRunway, isOverWater, LAKE } from './terrain.js';
import { drawScene } from './render.js';
import { drawCockpitPanel } from './instruments.js';
import {
  drawCompassTape, drawMissionBanner, drawFlightReadouts,
  drawMinimap, drawIlsNeedles, drawToast,
} from './hud.js';
import { createInput, CONTROL_HELP } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const input = createInput(canvas);
const audio = createAudio();
const shotName = new URLSearchParams(location.search).get('shot');

const game = {
  screen: 'menu',           // menu | briefing | flying | paused | debrief
  missionIndex: 1, aircraftIndex: 0,
  state: null, camera: 'chase', time: 0,
  progress: 0, score: 0, toast: null, toastUntil: 0,
  crate: null, lead: null, finished: false, failReason: '',
  ilsErrorSum: 0, ilsSamples: 0, stallHornAt: 0, helpOpen: false,
  buttons: [], best: loadBest(),
};
function loadBest() {
  try { return JSON.parse(localStorage.getItem('meridian-rings-best') || '{}'); }
  catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem('meridian-rings-best', JSON.stringify(game.best)); } catch { /* private mode */ }
}
const mission = () => MISSIONS[game.missionIndex];
const aircraft = () => AIRCRAFT[game.aircraftIndex];

function startMission() {
  game.state = createFlightState(mission(), aircraft());
  game.camera = 'chase';
  game.progress = 0; game.score = 0; game.crate = null;
  game.finished = false; game.failReason = '';
  game.ilsErrorSum = 0; game.ilsSamples = 0; game.helpOpen = false;
  game.lead = mission().kind === 'formation'
    ? { x: game.state.x + 130, y: game.state.y + 420, z: game.state.z + 8, roll: 0, t: 0 }
    : null;
  game.screen = 'flying';
  showToast(`MISSION ${mission().n} — ${mission().title}`, mission().brief);
}
function showToast(text, sub = '') {
  game.toast = { text, sub };
  game.toastUntil = game.time + 3.4;
}
function finishMission(success, reason) {
  if (game.screen === 'debrief') return;
  game.finished = success;
  game.failReason = reason || '';
  if (success) {
    const timeBonus = Math.max(0, Math.min(220, (mission().par - game.state.time) * 1.2));
    game.score += Math.round(timeBonus);
    audio.objectiveDone();
  }
  game.score = Math.max(0, Math.round(game.score - game.state.damage * 2));
  const key = mission().n;
  if (success && (!game.best[key] || game.score > game.best[key].score)) {
    game.best[key] = { score: game.score, medal: medalForScore(game.score, true) };
    saveBest();
  }
  game.screen = 'debrief';
}

// --- objective checking -----------------------------------------------------
function checkObjectives(events, dt) {
  const m = mission(), s = game.state;
  if (events.crashed) { audio.crash(); finishMission(false, s.crashReason); return; }
  if (events.touchdown) {
    audio.thump(events.touchdown.grade === 'HARD');
    if (events.touchdown.points) {
      game.score += events.touchdown.points;
      showToast(`${events.touchdown.grade} TOUCHDOWN`,
        `${Math.round(events.touchdown.sinkFpm)} ft/min on the ${events.touchdown.where} · +${events.touchdown.points}`);
    }
  }
  if (events.liftoff) showToast('AIRBORNE', 'Gear up with G · climb away');
  if (events.stallStart) showToast('STALL', 'Nose down · full power · wings level');
  if (s.stalled && game.time > game.stallHornAt) { audio.stallHorn(); game.stallHornAt = game.time + 0.85; }

  switch (m.kind) {
    case 'climb':
      if (altitudeFt(s) >= m.targetFt) { game.score += 650; finishMission(true); }
      break;
    case 'rings': {
      const ringDef = m.rings[game.progress];
      if (ringDef && Math.hypot(s.x - ringDef.x, s.y - ringDef.y, s.z - ringDef.z) < ringDef.r + 14) {
        game.progress++;
        game.score += 95;
        audio.ringChime();
        if (game.progress >= m.rings.length) { game.score += 120; finishMission(true); }
        else showToast(`RING ${game.progress} / ${m.rings.length}`, '+95 · next ring is gold');
      }
      break;
    }
    case 'land': case 'ils': {
      if (m.kind === 'ils' && !s.onGround && s.y < -950) {
        const dist = -950 - s.y;
        const idealZ = 120 + Math.tan(3 * Math.PI / 180) * dist;
        game.ilsErrorSum += Math.abs(s.z - idealZ) / 90 + Math.abs(s.x) / 160;
        game.ilsSamples++;
      }
      if (s.onGround && isOnRunway(s.x, s.y) && airspeedKt(s) < 14 && s.touchdown) {
        game.score += 450;
        if (m.kind === 'ils' && game.ilsSamples > 20) {
          const avg = game.ilsErrorSum / game.ilsSamples;
          game.score += Math.max(0, Math.round(260 - avg * 190));
        }
        finishMission(true);
      } else if (s.onGround && !isOnRunway(s.x, s.y) && airspeedKt(s) < 8 && s.time > 20) {
        finishMission(false, 'You stopped off the runway — mission incomplete');
      }
      break;
    }
    case 'water':
      if (s.onGround && isOverWater(s.x, s.y) &&
          Math.hypot(s.x - LAKE.x, s.y - LAKE.y) < LAKE.radius && airspeedKt(s) < 15 && s.touchdown) {
        game.score += 520; finishMission(true);
      }
      break;
    case 'drop':
      if (game.crate && !game.crate.landed) {
        game.crate.vz -= 9.81 * dt;
        game.crate.x += game.crate.vx * dt;
        game.crate.y += game.crate.vy * dt;
        game.crate.z += game.crate.vz * dt;
        const groundZ = terrainHeightAt(game.crate.x, game.crate.y);
        if (game.crate.z <= groundZ + 2) {
          game.crate.landed = true;
          const miss = Math.hypot(game.crate.x - m.zone.x, game.crate.y - m.zone.y);
          if (miss < m.zone.r) {
            const points = Math.round(750 - miss / m.zone.r * 320);
            game.score += points;
            showToast('DROP ON TARGET', `${Math.round(miss)} m from centre · +${points}`);
            setTimeout(() => finishMission(true), 900);
          } else {
            finishMission(false, `The drop missed by ${Math.round(miss)} m — lead the target less`);
          }
        }
      }
      break;
    case 'formation': {
      stepLead(dt);
      const d = Math.hypot(s.x - game.lead.x, s.y - game.lead.y, s.z - game.lead.z);
      if (d < 175) {
        game.progress += dt;
        game.score += dt * 7;
        if (game.progress >= 10) { game.score += 620; finishMission(true); }
      } else {
        game.progress = Math.max(0, game.progress - dt * 0.45);
      }
      break;
    }
  }
  if (s.fuel <= 0 && s.onGround && airspeedKt(s) < 10 && game.screen === 'flying')
    finishMission(false, 'Out of fuel on the ground');
}
function stepLead(dt) {
  const lead = game.lead;
  lead.t += dt;
  const heading = 0.38 * Math.sin(lead.t / 15);
  lead.roll = 0.38 * Math.cos(lead.t / 15);
  lead.x += Math.sin(heading) * 57 * dt;
  lead.y += Math.cos(heading) * 57 * dt;
  lead.z = 652 + Math.sin(lead.t / 6) * 26;
}
function dropCrate() {
  const s = game.state;
  if (mission().kind !== 'drop' || game.crate || s.onGround) return;
  game.crate = {
    x: s.x, y: s.y, z: s.z - 4, landed: false,
    vx: Math.sin(s.heading) * s.speed * 0.82,
    vy: Math.cos(s.heading) * s.speed * 0.82, vz: s.verticalSpeed,
  };
  showToast('CARGO AWAY', 'Watch it fall to the orange target');
}

// --- per-frame update ---------------------------------------------------------
function updateFlying(dt) {
  const controls = input.readFlightControls();
  const events = stepFlight(game.state, controls, dt, mission().weather);
  checkObjectives(events, dt);
  audio.update(game.state, airspeedKt(game.state));
}
function handlePresses() {
  for (const code of input.drainPresses()) {
    audio.unlock();
    if (game.screen === 'menu') {
      if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        game.missionIndex = (n === 0 ? 9 : n - 1);
        audio.click();
      } else if (code === 'KeyA' || code === 'ArrowLeft') cycleAircraft(-1);
      else if (code === 'KeyD' || code === 'ArrowRight') cycleAircraft(1);
      else if (code === 'ArrowUp') game.missionIndex = (game.missionIndex + 9) % 10;
      else if (code === 'ArrowDown') game.missionIndex = (game.missionIndex + 1) % 10;
      else if (code === 'Enter' || code === 'Space') { applyAircraftHint(); game.screen = 'briefing'; }
    } else if (game.screen === 'briefing') {
      if (code === 'Enter' || code === 'Space') startMission();
      else if (code === 'Escape') game.screen = 'menu';
      else if (code === 'KeyA') cycleAircraft(-1);
      else if (code === 'KeyD') cycleAircraft(1);
    } else if (game.screen === 'flying' || game.screen === 'paused') {
      const s = game.state;
      if (code === 'KeyP') game.screen = game.screen === 'paused' ? 'flying' : 'paused';
      else if (code === 'KeyH') game.helpOpen = !game.helpOpen;
      else if (code === 'KeyM') showToast(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
      else if (code === 'KeyC') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
      else if (code === 'KeyF') { s.flaps = (s.flaps + 1) % 3; audio.click(); }
      else if (code === 'KeyG') { s.gear = !s.gear; audio.click(); }
      else if (code === 'KeyB') dropCrate();
      else if (code === 'KeyR') startMission();
      else if (code === 'Escape') game.screen = 'menu';
    } else if (game.screen === 'debrief') {
      if (code === 'Enter') {
        game.missionIndex = (game.missionIndex + 1) % 10;
        applyAircraftHint();
        game.screen = 'briefing';
      } else if (code === 'KeyR') startMission();
      else if (code === 'Escape') game.screen = 'menu';
    }
  }
}
function cycleAircraft(dir) {
  game.aircraftIndex = (game.aircraftIndex + dir + AIRCRAFT.length) % AIRCRAFT.length;
  audio.click();
}
function applyAircraftHint() {
  if (mission().aircraftHint !== undefined) game.aircraftIndex = mission().aircraftHint;
}
canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * W;
  const y = (event.clientY - rect.top) / rect.height * H;
  for (const b of game.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.action(); return; }
  }
});

// --- drawing screens ----------------------------------------------------------
function drawFlight() {
  const m = mission(), s = game.state;
  const target = m.kind === 'rings' ? m.rings[game.progress]
    : m.kind === 'drop' ? m.zone
    : m.kind === 'formation' ? game.lead
    : (m.kind === 'land' || m.kind === 'ils') ? { x: 0, y: -620 }
    : m.kind === 'water' ? { x: LAKE.x, y: LAKE.y } : null;
  drawScene(ctx, W, H, s, m, {
    time: game.time, camera: game.camera,
    nextRing: game.progress, zone: m.zone || null, lead: game.lead,
  });
  if (game.crate) drawCrate();
  if (game.camera === 'cockpit') drawCockpitPanel(ctx, W, H, s, game.time);
  drawMissionBanner(ctx, W, m, objectiveTextFor(m, game.progress), game.score, m.par - s.time);
  drawCompassTape(ctx, W, s);
  if (game.camera === 'chase') {
    drawFlightReadouts(ctx, W, H, s, m.weather);
    drawMinimap(ctx, W, H, s, target);
  } else {
    drawMinimap(ctx, W, H, s, target);
  }
  if (m.kind === 'ils') drawIlsNeedles(ctx, W, H, s);
  if (game.toast && game.time < game.toastUntil && !shotName)
    drawToast(ctx, W, game.toast.text, game.toast.sub);
  if (game.screen === 'paused') overlayPanel('PAUSED', ['P — resume · R — restart · Esc — mission select']);
  if (game.helpOpen) drawHelp();
}
function drawCrate() {
  const c = game.crate;
  // simple projected crate with parachute, using heading-relative math
  const s = game.state;
  const dx = c.x - s.x, dy = c.y - s.y;
  const fwd = dx * Math.sin(s.heading) + dy * Math.cos(s.heading);
  const right = dx * Math.cos(s.heading) - dy * Math.sin(s.heading);
  if (fwd < 12) return;
  const focal = H * 0.92;
  const x = W / 2 + right / fwd * focal;
  const y = H * 0.455 - (c.z - s.z) / fwd * focal;
  const size = Math.max(5, 9 * focal / fwd * 0.14);
  ctx.fillStyle = '#ff8c28';
  ctx.beginPath(); ctx.arc(x, y - size * 1.5, size * 1.25, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - size * 1.2, y - size * 1.5); ctx.lineTo(x, y);
  ctx.moveTo(x + size * 1.2, y - size * 1.5); ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - size / 2, y, size, size * 0.8);
  ctx.strokeStyle = '#5d3d20'; ctx.strokeRect(x - size / 2, y, size, size * 0.8);
}
function overlayPanel(title, lines) {
  ctx.fillStyle = 'rgba(6,14,24,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 54px Arial'; ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, H / 2 - 60);
  ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 21px Arial';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H / 2 - 6 + i * 34));
}
function drawHelp() {
  ctx.fillStyle = 'rgba(6,14,24,0.82)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center';
  ctx.fillText('HOW TO FLY', W / 2, 96);
  ctx.textAlign = 'left';
  CONTROL_HELP.forEach(([keys, what], i) => {
    const y = 158 + i * 46;
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 23px Arial';
    ctx.fillText(keys, W / 2 - 330, y);
    ctx.fillStyle = '#bcd9f5'; ctx.font = '21px Arial';
    ctx.fillText(what, W / 2 - 30, y);
  });
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 19px Arial'; ctx.textAlign = 'center';
  ctx.fillText('H — close help · watch airspeed: below the green arc you stall', W / 2, H - 56);
}
function menuBackdrop() {
  if (!game.state || game.screen === 'menu') {
    game.missionIndex = game.missionIndex; // keep selection
    const demoMission = MISSIONS[1];
    if (!game.demoState) {
      game.demoState = createFlightState(demoMission, AIRCRAFT[0]);
      Object.assign(game.demoState, { x: 260, y: -500, z: 560, heading: 0.3, speed: 62, throttle: 0.74, roll: -0.16 });
    }
    game.demoState.x += Math.sin(game.demoState.heading) * 9 * 0.016;
    game.demoState.y += Math.cos(game.demoState.heading) * 9 * 0.016;
    if (game.demoState.y > 2600) { game.demoState.y = -900; game.demoState.x = 120; }
    drawScene(ctx, W, H, game.demoState, demoMission, {
      time: game.time, camera: 'chase', nextRing: 1, zone: null, lead: null,
    });
  }
}
function drawMenu() {
  menuBackdrop();
  ctx.fillStyle = 'rgba(6,16,28,0.58)'; ctx.fillRect(0, 0, W, H);
  game.buttons = [];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 21px Arial';
  ctx.fillText('MERIDIAN VALLEY FLIGHT SCHOOL', 54, 62);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 74px Arial';
  ctx.fillText('MERIDIAN RINGS', 50, 132);
  ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 24px Arial';
  ctx.fillText('10 missions · 4 aircraft · cockpit + chase flight', 54, 172);
  // mission grid, two columns of five
  MISSIONS.forEach((m, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 54 + col * 402, y = 204 + row * 76, w = 386, h = 64;
    const selected = i === game.missionIndex;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.92)' : 'rgba(10,24,40,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(150,200,240,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = selected ? '#241a04' : '#ffd23e'; ctx.font = 'bold 26px Arial';
    ctx.fillText(String(m.n), x + 18, y + 41);
    ctx.fillStyle = selected ? '#241a04' : '#ffffff'; ctx.font = 'bold 22px Arial';
    ctx.fillText(m.title, x + 58, y + 32);
    ctx.font = '15px Arial';
    ctx.fillStyle = selected ? '#5a4708' : '#9fd0ff';
    const best = game.best[m.n];
    ctx.fillText(best ? `best ${best.score} · ${best.medal}` : m.brief.slice(0, 44) + '…', x + 58, y + 54);
    game.buttons.push({ x, y, w, h, action: () => {
      if (game.missionIndex === i) { applyAircraftHint(); game.screen = 'briefing'; }
      else { game.missionIndex = i; audio.click(); }
    } });
  });
  // aircraft selector, right column
  const ax = 890;
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 19px Arial';
  ctx.fillText('AIRCRAFT  (A / D)', ax, 226);
  AIRCRAFT.forEach((ac, i) => {
    const y = 242 + i * 86, w = 336, h = 74;
    const selected = i === game.aircraftIndex;
    ctx.fillStyle = selected ? 'rgba(255,255,255,0.94)' : 'rgba(10,24,40,0.78)';
    ctx.beginPath(); ctx.roundRect(ax, y, w, h, 13); ctx.fill();
    ctx.fillStyle = ac.accent; ctx.fillRect(ax + 14, y + 14, 46, 12);
    ctx.fillStyle = ac.body; ctx.fillRect(ax + 14, y + 30, 46, 10);
    ctx.fillStyle = selected ? '#14202e' : '#ffffff'; ctx.font = 'bold 21px Arial';
    ctx.fillText(ac.name, ax + 76, y + 32);
    ctx.font = '15px Arial'; ctx.fillStyle = selected ? '#43536a' : '#9fd0ff';
    ctx.fillText(ac.blurb, ax + 76, y + 56);
    game.buttons.push({ x: ax, y, w, h, action: () => { game.aircraftIndex = i; audio.click(); } });
  });
  const flyY = 596;
  ctx.fillStyle = '#d94f30';
  ctx.beginPath(); ctx.roundRect(ax, flyY, 336, 72, 15); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center';
  ctx.fillText('FLY  ▸', ax + 168, flyY + 47);
  game.buttons.push({ x: ax, y: flyY, w: 336, h: 72, action: () => {
    applyAircraftHint(); game.screen = 'briefing';
  } });
  ctx.textAlign = 'left'; ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 18px Arial';
  ctx.fillText('1–0 select mission · Enter briefing · arrows + Shift to fly · H help in flight', 54, H - 34);
}
function drawBriefing() {
  menuBackdrop();
  ctx.fillStyle = 'rgba(6,16,28,0.66)'; ctx.fillRect(0, 0, W, H);
  game.buttons = [];
  const m = mission(), ac = aircraft();
  const x = W / 2 - 430, y = 108, w = 860, h = 540;
  ctx.fillStyle = 'rgba(10,24,40,0.94)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,62,0.75)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 19px Arial';
  ctx.fillText(`MISSION ${m.n} OF 10 · PAR ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')}`, x + 44, y + 56);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 52px Arial';
  ctx.fillText(m.title, x + 42, y + 116);
  ctx.fillStyle = '#dff1ff'; ctx.font = '23px Arial';
  wrapText(m.brief, x + 44, y + 164, w - 88, 32);
  const weatherLine = m.weather.night ? 'Night · runway lights on'
    : m.weather.storm ? 'Storm front · gusts and rain'
    : m.weather.dusk ? 'Dusk · ILS glidepath live' : 'Day · clear over the valley';
  ctx.font = 'bold 21px Arial'; ctx.fillStyle = '#9fd0ff';
  ctx.fillText(`Weather: ${weatherLine}   Wind ${String(m.weather.windFrom).padStart(3, '0')}° / ${m.weather.windKt} kt`, x + 44, y + 258);
  ctx.fillText(`Aircraft: ${ac.name} — ${ac.blurb}  (A / D to change)`, x + 44, y + 296);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px Arial';
  ctx.fillText('Arrows / WASD fly · Shift/Ctrl throttle · F flaps · G gear · C camera · B drop', x + 44, y + 352);
  ctx.fillText('Gold needs a clean, quick, undamaged sortie. Watch the stall warning.', x + 44, y + 388);
  ctx.fillStyle = '#d94f30';
  ctx.beginPath(); ctx.roundRect(x + 44, y + h - 108, 330, 68, 15); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 29px Arial'; ctx.textAlign = 'center';
  ctx.fillText('TAKE OFF  ▸', x + 209, y + h - 64);
  game.buttons.push({ x: x + 44, y: y + h - 108, w: 330, h: 68, action: startMission });
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 19px Arial';
  ctx.fillText('Enter — fly · Esc — back', x + w - 190, y + h - 64);
}
function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth) {
      ctx.fillText(line, x, cy); line = ''; cy += lineHeight;
    }
    line += word + ' ';
  }
  ctx.fillText(line, x, cy);
}
function drawDebrief() {
  drawFlight();
  ctx.fillStyle = 'rgba(6,14,24,0.74)'; ctx.fillRect(0, 0, W, H);
  game.buttons = [];
  const m = mission(), s = game.state;
  const medal = medalForScore(game.score, game.finished);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.finished ? '#ffd23e' : '#ff8a7a';
  ctx.font = 'bold 24px Arial';
  ctx.fillText(`MISSION ${m.n} — ${m.title.toUpperCase()}`, W / 2, 150);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 72px Arial';
  ctx.fillText(game.finished ? 'MISSION COMPLETE' : 'MISSION FAILED', W / 2, 228);
  if (game.finished) {
    ctx.fillStyle = medal === 'GOLD' ? '#ffd23e' : medal === 'SILVER' ? '#dfe7ee' : '#e09a5a';
    ctx.beginPath(); ctx.arc(W / 2, 330, 54, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241a04'; ctx.font = 'bold 21px Arial';
    ctx.fillText(medal, W / 2, 338);
  } else {
    ctx.fillStyle = '#ffd9d2'; ctx.font = 'bold 25px Arial';
    ctx.fillText(game.failReason, W / 2, 300);
  }
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 44px Arial';
  ctx.fillText(`SCORE  ${game.score}`, W / 2, 448);
  ctx.fillStyle = '#bcd9f5'; ctx.font = 'bold 21px Arial';
  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  ctx.fillText(
    `Time ${mins}:${String(secs).padStart(2, '0')} (par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')})` +
    ` · Distance ${(s.distanceFlown / 1000).toFixed(1)} km · Fuel ${Math.round(s.fuel)}% · Damage ${Math.round(s.damage)}%`,
    W / 2, 496);
  if (s.touchdown && s.touchdown.grade !== 'CRASH')
    ctx.fillText(`Touchdown: ${s.touchdown.grade} at ${Math.round(s.touchdown.sinkFpm)} ft/min`, W / 2, 534);
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 22px Arial';
  ctx.fillText('Enter — next mission · R — fly it again · Esc — mission select', W / 2, 618);
}

// --- screenshot scenes ----------------------------------------------------------
function setupShotScene(name) {
  const scenes = {
    cover: { mission: 1, aircraft: 0, camera: 'chase', progress: 1, score: 428,
      state: { x: 560, y: 185, z: 552, heading: 0.44, pitch: 0.045, roll: -0.2, speed: 64, throttle: 0.78, gear: false, flaps: 0 } },
    cockpit: { mission: 9, aircraft: 0, camera: 'cockpit', progress: 0, score: 356,
      state: { x: 16, y: -2420, z: 220, heading: 0.012, pitch: -0.055, roll: 0.03, speed: 50, throttle: 0.42, gear: true, flaps: 2 } },
    night: { mission: 3, aircraft: 0, camera: 'chase', progress: 0, score: 274,
      state: { x: -238, y: -2180, z: 302, heading: 0.1, pitch: -0.04, roll: 0.1, speed: 53, throttle: 0.46, gear: true, flaps: 2 } },
    formation: { mission: 6, aircraft: 0, camera: 'chase', progress: 6.4, score: 512,
      state: { x: -2820, y: -260, z: 726, heading: 0.14, pitch: 0.02, roll: 0.24, speed: 63, throttle: 0.76, gear: false, flaps: 0 },
      lead: { x: -2640, y: 190, z: 738, roll: 0.2, t: 4 } },
  };
  const scene = scenes[name] || scenes.cover;
  game.missionIndex = scene.mission;
  game.aircraftIndex = scene.aircraft;
  startMission();
  Object.assign(game.state, scene.state);
  game.state.onGround = false;
  game.state.time = 74;
  game.state.fuel = 82;
  game.camera = scene.camera;
  game.progress = scene.progress;
  game.score = scene.score;
  if (scene.lead) game.lead = scene.lead;
  game.toast = null;
}
if (shotName) setupShotScene(shotName);

// --- main loop ------------------------------------------------------------------
let lastTimestamp = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  game.time += rawDt;
  handlePresses();
  if (game.screen === 'flying') updateFlying(shotName ? rawDt * 0.22 : rawDt);
  game.buttons = [];
  if (game.screen === 'menu') drawMenu();
  else if (game.screen === 'briefing') drawBriefing();
  else if (game.screen === 'debrief') drawDebrief();
  else drawFlight();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
