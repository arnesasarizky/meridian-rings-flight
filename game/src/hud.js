// hud.js — the big readable flight HUD: altitude / speed / heading in large
// type, compass tape, mission banner, minimap, score and warning lights.
import { airspeedKt, altitudeFt, headingDeg, surfaceHeightAt } from './physics.js';
import { RUNWAY, TOWN, LAKE, CANYON, placeNameNear } from './terrain.js';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,18,30,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,240,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function bigReadout(ctx, x, y, label, value, unit, colour = '#ffffff') {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 15px Arial';
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour; ctx.font = 'bold 46px Arial';
  ctx.fillText(value, x, y + 46);
  const w = ctx.measureText(value).width;
  ctx.fillStyle = '#cfe6ff'; ctx.font = 'bold 17px Arial';
  ctx.fillText(unit, x + w + 7, y + 46);
}

export function drawCompassTape(ctx, W, state) {
  const cx = W / 2, y = 58, halfW = 250;
  panel(ctx, cx - halfW, y - 24, halfW * 2, 48, 0.55);
  const hdg = headingDeg(state);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - halfW + 4, y - 20, halfW * 2 - 8, 40, 10); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (hdg % 5)) * 3.4;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffffff' : 'rgba(200,225,250,0.6)';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x, y - (major ? 2 : 9)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
      ctx.fillStyle = deg === 0 ? '#ff8a7a' : '#ffffff';
      ctx.font = 'bold 19px Arial';
      ctx.fillText(label, x, y + 17);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(cx, y - 30); ctx.lineTo(cx - 9, y - 44); ctx.lineTo(cx + 9, y - 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0a1626'; ctx.font = 'bold 14px Arial'; ctx.textAlign = 'center';
  // heading readout sits in the pointer tab
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.roundRect(cx - 34, y + 26, 68, 26, 8); ctx.fill();
  ctx.fillStyle = '#14100a'; ctx.font = 'bold 18px Arial';
  ctx.fillText(String(Math.round(hdg)).padStart(3, '0') + '°', cx, y + 45);
}

export function drawMissionBanner(ctx, W, mission, objective, score, timeLeft) {
  panel(ctx, 18, 18, 430, 76, 0.8);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 15px Arial';
  ctx.fillText(`MISSION ${mission.n} / 10`, 36, 44);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 27px Arial';
  ctx.fillText(mission.title, 36, 74);
  // objective strip under the banner
  panel(ctx, 18, 104, 430, 40, 0.72);
  ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 16.5px Arial';
  ctx.fillText('▸ ' + objective, 34, 130);
  // score + clock, top right
  panel(ctx, W - 252, 18, 234, 76, 0.93); // near-opaque: score must survive white clouds
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 14px Arial';
  ctx.fillText('SCORE', W - 238, 42);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 36px Arial';
  ctx.fillText(String(Math.round(score)), W - 238, 80);
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 14px Arial';
  ctx.fillText('TIME', W - 128, 42);
  const mm = Math.floor(Math.abs(timeLeft) / 60), ss = Math.floor(Math.abs(timeLeft) % 60);
  ctx.fillStyle = timeLeft < 0 ? '#ff8a7a' : '#ffffff'; ctx.font = 'bold 36px Arial';
  ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, W - 36, 80);
}

export function drawFlightReadouts(ctx, W, H, state, weather) {
  const aglFt = Math.max(0, (state.z - surfaceHeightAt(state.x, state.y)) * 3.28084);
  // left stack: altitude + speed, huge
  panel(ctx, 18, H - 276, 252, 196, 0.72);
  bigReadout(ctx, 38, H - 240, 'ALTITUDE', String(Math.round(altitudeFt(state)).toLocaleString()), 'FT');
  bigReadout(ctx, 38, H - 158, 'AIRSPEED', String(Math.round(airspeedKt(state))), 'KT',
    state.stalled ? '#ff6b5e' : '#ffffff');
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'left';
  ctx.fillText(`AGL ${Math.round(aglFt).toLocaleString()} FT · V/S ${Math.round(state.verticalSpeed * 196.85)} FPM`, 38, H - 96);
  // right stack: heading / throttle / fuel / wind
  panel(ctx, W - 270, H - 276, 252, 196, 0.72);
  bigReadout(ctx, W - 250, H - 240, 'HEADING', String(Math.round(headingDeg(state))).padStart(3, '0') + '°', '');
  ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 14.5px Arial';
  ctx.fillText(`THR ${Math.round(state.throttle * 100)}% · FLAP ${state.flaps} · GEAR ${state.gear ? 'DN' : 'UP'}`, W - 250, H - 166);
  bar(ctx, W - 250, H - 156, 212, state.throttle, '#ffb347');
  ctx.fillStyle = '#9fd0ff';
  ctx.fillText(`FUEL ${Math.round(state.fuel)}%`, W - 250, H - 128);
  bar(ctx, W - 250, H - 118, 212, state.fuel / 100, state.fuel < 22 ? '#ff6b5e' : '#39d353');
  ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 14.5px Arial';
  ctx.fillText(`WIND ${String(weather.windFrom).padStart(3, '0')}°/${weather.windKt}KT · ${placeNameNear(state.x, state.y)}`, W - 250, H - 92);
  // warnings, centre screen, impossible to miss
  const warnings = [];
  if (state.stalled) warnings.push(['⚠ STALL — nose down, add power', '#ff4747']);
  if (state.spinning) warnings.push(['⚠ SPIN', '#ff4747']);
  if (!state.gear && aglFt < 700 && !state.onGround) warnings.push(['GEAR UP', '#ffd23e']);
  if (state.fuel < 22) warnings.push(['LOW FUEL', '#ff9f2e']);
  if (state.damage > 35) warnings.push([`DAMAGE ${Math.round(state.damage)}%`, '#ff9f2e']);
  warnings.slice(0, 2).forEach(([text, colour], i) => {
    const y = 196 + i * 52;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(W / 2 - 210, y - 32, 420, 44, 12); ctx.fill();
    ctx.fillStyle = '#180f08'; ctx.font = 'bold 24px Arial'; ctx.textAlign = 'center';
    ctx.fillText(text, W / 2, y);
  });
}
function bar(ctx, x, y, w, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, Math.min(1, frac)) * w, 10, 5); ctx.fill();
}

// North-up minimap with runway, town, lake, canyon, objective and the plane.
export function drawMinimap(ctx, W, H, state, target) {
  const cx = W - 144, cy = 232, r = 104, range = 9500;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#274d33'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const px = (x) => cx + (x - state.x) / range * r;
  const py = (y) => cy - (y - state.y) / range * r;
  // lake + river hint + canyon band + town
  ctx.fillStyle = '#2e6f9e';
  ctx.beginPath(); ctx.arc(px(LAKE.x), py(LAKE.y), LAKE.radius / range * r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(176,106,66,0.85)';
  ctx.fillRect(px(CANYON.x) - 9, cy - r, 18, r * 2);
  ctx.fillStyle = '#c9c2b4';
  ctx.beginPath(); ctx.arc(px(TOWN.x), py(TOWN.y), TOWN.radius / range * r, 0, Math.PI * 2); ctx.fill();
  // runway strip
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(px(RUNWAY.x) - 3, py(RUNWAY.y) - 16, 6, 32);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
  ctx.fillText('36', px(RUNWAY.x), py(RUNWAY.y) - 20);
  // objective marker with pulse
  if (target) {
    const tx = Math.max(cx - r + 12, Math.min(cx + r - 12, px(target.x)));
    const ty = Math.max(cy - r + 12, Math.min(cy + r - 12, py(target.y)));
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(tx, ty, 9 + Math.sin(performance.now() / 240) * 2.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(150,200,240,0.7)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // own aircraft arrow
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.heading);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(10, 11); ctx.lineTo(0, 5); ctx.lineTo(-10, 11);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 18);
}

// ILS glidepath / localiser needles for the final-approach mission.
export function drawIlsNeedles(ctx, W, H, state) {
  const cx = W / 2 + 322, cy = H / 2 - 64;
  const distToThreshold = Math.max(1, -950 - state.y);
  const idealZ = 120 + Math.tan(3 * Math.PI / 180) * distToThreshold;
  const glideErr = Math.max(-1, Math.min(1, (state.z - idealZ) / 90));
  const locErr = Math.max(-1, Math.min(1, state.x / 160));
  panel(ctx, cx - 86, cy - 86, 172, 172, 0.45);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 62, 0, Math.PI * 2); ctx.stroke();
  for (const d of [-40, -20, 20, 40]) {
    ctx.beginPath(); ctx.arc(cx + d, cy, 4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + d, 4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx + locErr * 52, cy - 58); ctx.lineTo(cx + locErr * 52, cy + 58); ctx.stroke();
  ctx.strokeStyle = '#39d353';
  ctx.beginPath(); ctx.moveTo(cx - 58, cy - glideErr * 52); ctx.lineTo(cx + 58, cy - glideErr * 52); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px Arial'; ctx.textAlign = 'center';
  ctx.fillText('ILS 36', cx, cy + 80);
  return { glideErr, locErr };
}
export function drawToast(ctx, W, text, sub) {
  panel(ctx, W / 2 - 270, 150, 540, sub ? 86 : 58, 0.78);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 30px Arial'; ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, 192);
  if (sub) { ctx.fillStyle = '#dff1ff'; ctx.font = 'bold 17px Arial'; ctx.fillText(sub, W / 2, 220); }
}
