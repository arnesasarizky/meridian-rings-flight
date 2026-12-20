// instruments.js — the lit cockpit six-pack: airspeed, attitude, altimeter,
// turn coordinator, heading gyro and vertical speed, all with live needles,
// plus the throttle quadrant and warning lamps. Backlit amber on black.
import { airspeedKt, altitudeFt, headingDeg, stallSpeedKt } from './physics.js';

function dialFace(ctx, cx, cy, r, label) {
  const g = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.2, cx, cy, r);
  g.addColorStop(0, '#2b3440'); g.addColorStop(1, '#0c1118');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#57636f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,196,86,0.55)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffcf7a'; ctx.font = `bold ${Math.max(9, r * 0.17)}px Arial`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
}
function ticks(ctx, cx, cy, r, count, from, to, colour = '#e8eef4') {
  ctx.strokeStyle = colour;
  for (let i = 0; i <= count; i++) {
    const a = from + (to - from) * i / count;
    const big = i % 5 === 0;
    ctx.lineWidth = big ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (r - (big ? 13 : 8)), cy - Math.cos(a) * (r - (big ? 13 : 8)));
    ctx.lineTo(cx + Math.sin(a) * (r - 5), cy - Math.cos(a) * (r - 5));
    ctx.stroke();
  }
}
function needle(ctx, cx, cy, r, angle, colour = '#ffb347', width = 4) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-width / 2, r * 0.22); ctx.lineTo(0, -r * 0.82); ctx.lineTo(width / 2, r * 0.22);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d7dee6';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
}
const sweep = (value, max) => -Math.PI * 0.75 + Math.min(1, Math.max(0, value / max)) * Math.PI * 1.5;

export function drawAirspeedGauge(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'KNOTS');
  // coloured arcs: white flap range, green normal, yellow caution, red line
  const arc = (fromKt, toKt, colour) => {
    ctx.strokeStyle = colour; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 10, sweep(fromKt, 220) - Math.PI / 2, sweep(toKt, 220) - Math.PI / 2);
    ctx.stroke();
  };
  arc(40, 85, '#e8eef4'); arc(stallSpeedKt(state), 165, '#39d353');
  arc(165, 200, '#ffd23e'); arc(200, 205, '#ff4747');
  ticks(ctx, cx, cy, r, 22, -Math.PI * 0.75, Math.PI * 0.75);
  ctx.fillStyle = '#e8eef4'; ctx.font = `bold ${r * 0.2}px Arial`; ctx.textAlign = 'center';
  for (const kt of [40, 80, 120, 160, 200]) {
    const a = sweep(kt, 220);
    ctx.fillText(String(kt), cx + Math.sin(a) * (r - 26), cy - Math.cos(a) * (r - 26) + 5);
  }
  needle(ctx, cx, cy, r, sweep(airspeedKt(state), 220));
}
export function drawAttitudeGauge(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-state.roll);
  const pitchPx = state.pitch * r * 1.5;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, pitchPx - 2, r * 3.2, 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  for (const d of [-20, -10, 10, 20]) {
    const w = d % 20 === 0 ? r * 0.5 : r * 0.3;
    ctx.beginPath(); ctx.moveTo(-w / 2, pitchPx - d * r / 45); ctx.lineTo(w / 2, pitchPx - d * r / 45); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#57636f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // fixed aircraft symbol
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + 8);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + 8);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  // bank pointer
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-state.roll);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -r + 4); ctx.lineTo(-7, -r + 17); ctx.lineTo(7, -r + 17);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
export function drawAltimeterGauge(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'ALTITUDE');
  ticks(ctx, cx, cy, r, 50, 0, Math.PI * 2);
  ctx.fillStyle = '#e8eef4'; ctx.font = `bold ${r * 0.22}px Arial`; ctx.textAlign = 'center';
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    ctx.fillText(String(i), cx + Math.sin(a) * (r - 24), cy - Math.cos(a) * (r - 24) + 6);
  }
  const ft = altitudeFt(state);
  needle(ctx, cx, cy, r * 0.62, (ft / 1000 % 10) / 10 * Math.PI * 2, '#e8eef4', 7); // 1000s
  needle(ctx, cx, cy, r, (ft % 1000) / 1000 * Math.PI * 2);                          // 100s
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(cx - 30, cy + r * 0.3, 60, 20);
  ctx.strokeStyle = '#57636f'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - 30, cy + r * 0.3, 60, 20);
  ctx.fillStyle = '#ffcf7a'; ctx.font = 'bold 14px Arial';
  ctx.fillText(String(Math.round(ft)).padStart(4, '0'), cx, cy + r * 0.3 + 15);
}
export function drawTurnGauge(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'TURN');
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.roll * 0.85);
  ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.58, 6); ctx.lineTo(0, -4); ctx.lineTo(r * 0.58, 6); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx + s * r * 0.62, cy - r * 0.42); ctx.lineTo(cx + s * r * 0.62, cy - r * 0.2); ctx.stroke();
  }
  // slip ball
  ctx.strokeStyle = '#8fa3b5'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.45, r * 0.42, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  const ballX = cx + Math.sin(state.roll) * r * 0.3;
  ctx.fillStyle = '#11161d'; ctx.strokeStyle = '#e8eef4';
  ctx.beginPath(); ctx.arc(ballX, cy + r * 0.78, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
export function drawHeadingGauge(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'HEADING');
  const hdg = headingDeg(state);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-hdg * Math.PI / 180);
  const labels = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  ctx.fillStyle = '#e8eef4'; ctx.textAlign = 'center';
  labels.forEach((label, i) => {
    const a = i * Math.PI / 6;
    ctx.save(); ctx.rotate(a); ctx.translate(0, -(r - 24));
    ctx.font = `bold ${label.length === 1 ? r * 0.3 : r * 0.2}px Arial`;
    ctx.fillStyle = label === 'N' ? '#ff6b5e' : '#e8eef4';
    ctx.fillText(label, 0, 6); ctx.restore();
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * (r - 8), -Math.cos(a) * (r - 8));
    ctx.lineTo(Math.sin(a) * (r - 15), -Math.cos(a) * (r - 15));
    ctx.stroke();
  });
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(cx, cy - r + 3); ctx.lineTo(cx - 8, cy - r + 18); ctx.lineTo(cx + 8, cy - r + 18);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx - 22, cy); ctx.lineTo(cx + 22, cy);
  ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy + 20); ctx.stroke();
}
export function drawVerticalSpeedGauge(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'VERT SPD');
  const fpm = state.verticalSpeed * 196.85;
  const angle = Math.max(-1, Math.min(1, fpm / 2000)) * Math.PI * 0.78;
  ticks(ctx, cx, cy, r, 16, -Math.PI * 0.78, Math.PI * 0.78);
  ctx.fillStyle = '#e8eef4'; ctx.font = `bold ${r * 0.2}px Arial`; ctx.textAlign = 'center';
  ctx.fillText('UP', cx, cy - r * 0.52); ctx.fillText('DN', cx, cy + r * 0.34);
  ctx.fillText('0', cx - r * 0.72, cy + 5);
  needle(ctx, cx, cy, r, -Math.PI / 2 + angle, '#ffb347');
}

// The whole panel: dashboard slab, six-pack, throttle, lamps, yoke.
export function drawCockpitPanel(ctx, W, H, state, time) {
  const panelY = H - 248;
  // glareshield + panel
  const panel = ctx.createLinearGradient(0, panelY, 0, H);
  panel.addColorStop(0, '#39434f'); panel.addColorStop(0.12, '#232b34'); panel.addColorStop(1, '#12181f');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 34);
  ctx.quadraticCurveTo(W / 2, panelY - 26, W, panelY + 34);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,196,86,0.16)';
  ctx.fillRect(0, panelY + 30, W, 3);
  // windshield pillars
  ctx.fillStyle = '#1a2129';
  for (const [x, tilt] of [[26, -0.1], [W - 26, 0.1]]) {
    ctx.save(); ctx.translate(x, panelY + 40); ctx.rotate(tilt);
    ctx.fillRect(-17, -panelY - 60, 34, panelY + 70); ctx.restore();
  }
  ctx.fillRect(W / 2 - 7, 0, 14, panelY - 6);
  // nose cowl visible ahead
  ctx.fillStyle = state.aircraft.accent;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 150, panelY + 38);
  ctx.quadraticCurveTo(W / 2, panelY - 58, W / 2 + 150, panelY + 38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.ellipse(W / 2 - 42, panelY - 8, 56, 13, -0.18, 0, Math.PI * 2); ctx.fill();

  const r = 62, gap = 140, cy1 = panelY + 96, cy2 = panelY + 96 + 0; // single row of six
  const startX = W / 2 - gap * 2.5;
  const gauges = [drawAirspeedGauge, drawAttitudeGauge, drawAltimeterGauge,
    drawTurnGauge, drawHeadingGauge, drawVerticalSpeedGauge];
  gauges.forEach((draw, i) => draw(ctx, startX + i * gap, cy1 + 44, r, state));

  // throttle quadrant at right of the panel
  const tx = W - 108, ty = panelY + 66;
  ctx.fillStyle = '#0c1118';
  ctx.beginPath(); ctx.roundRect(tx - 30, ty - 14, 60, 168, 12); ctx.fill();
  ctx.strokeStyle = '#57636f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffcf7a'; ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center';
  ctx.fillText('THR', tx, ty + 2);
  ctx.strokeStyle = '#3a4552'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx, ty + 18); ctx.lineTo(tx, ty + 132); ctx.stroke();
  const leverY = ty + 132 - state.throttle * 114;
  ctx.fillStyle = '#d94f30';
  ctx.beginPath(); ctx.roundRect(tx - 21, leverY - 11, 42, 22, 9); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Arial';
  ctx.fillText(Math.round(state.throttle * 100) + '%', tx, ty + 152);

  // warning lamps row, left of panel
  const lamps = [
    ['STALL', state.stalled, '#ff4747'],
    ['GEAR', !state.gear && state.z < 420, '#ffd23e'],
    ['FUEL', state.fuel < 22, '#ff9f2e'],
    ['FLAP ' + state.flaps, state.flaps > 0, '#39d353'],
  ];
  lamps.forEach(([label, lit, colour], i) => {
    const lx = 92, ly = panelY + 74 + i * 42;
    ctx.fillStyle = lit ? colour : '#1c242e';
    ctx.beginPath(); ctx.roundRect(lx - 52, ly - 15, 104, 30, 8); ctx.fill();
    ctx.strokeStyle = '#57636f'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = lit ? '#14100a' : '#5d6b7a';
    ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 5);
  });
  // yoke, bottom centre, tilting with roll
  ctx.save();
  ctx.translate(W / 2, H - 26); ctx.rotate(state.roll * 0.55);
  ctx.strokeStyle = '#0e1319'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-104, -34); ctx.quadraticCurveTo(0, 14, 104, -34); ctx.stroke();
  ctx.strokeStyle = '#2b3540'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-104, -34); ctx.quadraticCurveTo(0, 14, 104, -34); ctx.stroke();
  ctx.fillStyle = '#1a2129';
  ctx.beginPath(); ctx.roundRect(-34, -22, 68, 34, 10); ctx.fill();
  ctx.fillStyle = '#ffcf7a'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center';
  ctx.fillText('MR', 0, 0);
  ctx.restore();
  void time; void cy2;
}
