// plane.js — drawing the aircraft themselves: a detailed chase-view plane
// (fuselage, wings, tail, spinning prop, nav lights, gear, floats) and the
// smaller lead aircraft you formate on. All procedural canvas shapes.

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Chase view: we sit behind and slightly above the aircraft, so we see the
// top of the wings, the tailplane nearest us and the nose pointing away.
export function drawChasePlane(ctx, cx, cy, scale, state, time) {
  const ac = state.aircraft;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.82);
  ctx.scale(scale, scale);
  const bob = Math.sin(time * 2.1) * 1.6;
  ctx.translate(0, bob);
  // soft shadow blob under the aircraft (reads as height above ground)
  ctx.fillStyle = 'rgba(10,25,40,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 86, 150, 20, 0, 0, Math.PI * 2); ctx.fill();

  // main wing (behind fuselage, swept slightly, accent tips)
  const wingSpan = ac.jet ? 300 : 340;
  const wing = ctx.createLinearGradient(-wingSpan / 2, 0, wingSpan / 2, 0);
  wing.addColorStop(0, ac.accent); wing.addColorStop(0.14, ac.wing);
  wing.addColorStop(0.5, '#eef4f9'); wing.addColorStop(0.86, ac.wing);
  wing.addColorStop(1, ac.accent);
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-wingSpan / 2, 26); ctx.lineTo(-46, -6); ctx.lineTo(46, -6);
  ctx.lineTo(wingSpan / 2, 26); ctx.lineTo(wingSpan / 2 - 14, 44);
  ctx.lineTo(40, 26); ctx.lineTo(-40, 26); ctx.lineTo(-wingSpan / 2 + 14, 44);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // aileron hinge lines
  ctx.strokeStyle = 'rgba(20,40,60,0.25)';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 78, 24); ctx.lineTo(s * (wingSpan / 2 - 22), 40); ctx.stroke();
  }
  // twin engine nacelles
  if (ac.twin) for (const s of [-1, 1]) drawNacelle(ctx, s * 88, 4, ac, time, state.throttle);
  // floats for the bush plane
  if (ac.floats) for (const s of [-1, 1]) {
    ctx.fillStyle = '#24506e';
    roundedRect(ctx, s * 52 - 13, 34, 26, 92, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(15,35,55,0.6)'; ctx.stroke();
    ctx.strokeStyle = '#3a4a58'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s * 34, 18); ctx.lineTo(s * 52, 44); ctx.stroke();
  }
  // landing gear legs + wheels
  if (state.gear && !ac.floats) for (const s of [-1, 1]) {
    ctx.strokeStyle = '#33414f'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(s * 30, 30); ctx.lineTo(s * 44, 66); ctx.stroke();
    ctx.fillStyle = '#161c22';
    ctx.beginPath(); ctx.ellipse(s * 46, 74, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fa3b5';
    ctx.beginPath(); ctx.ellipse(s * 46, 74, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
  }
  // fuselage: tapered body running away from us to the nose
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, shade(ac.body, 0.72)); body.addColorStop(0.38, ac.body);
  body.addColorStop(0.55, '#ffffff'); body.addColorStop(1, shade(ac.body, 0.8));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);                                   // nose tip
  ctx.bezierCurveTo(26, -104, 34, -52, 32, 6);
  ctx.bezierCurveTo(30, 52, 20, 84, 9, 104);             // tapering tail cone
  ctx.lineTo(-9, 104);
  ctx.bezierCurveTo(-20, 84, -30, 52, -32, 6);
  ctx.bezierCurveTo(-34, -52, -26, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  // accent cheatline
  ctx.fillStyle = ac.accent;
  ctx.beginPath();
  ctx.moveTo(-31, 18); ctx.quadraticCurveTo(0, 30, 31, 18);
  ctx.lineTo(29, 34); ctx.quadraticCurveTo(0, 46, -29, 34);
  ctx.closePath(); ctx.fill();
  // canopy glass with a sky reflection streak
  const glass = ctx.createLinearGradient(0, -92, 0, -18);
  glass.addColorStop(0, '#bfe3f5'); glass.addColorStop(0.5, '#3d6f92'); glass.addColorStop(1, '#1d3d55');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -94);
  ctx.bezierCurveTo(19, -88, 23, -46, 18, -16);
  ctx.quadraticCurveTo(0, -6, -18, -16);
  ctx.bezierCurveTo(-23, -46, -19, -88, 0, -94);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-7, -66, 5, 22, 0.25, 0, Math.PI * 2); ctx.fill();
  // cabin windows row
  ctx.fillStyle = '#274b66';
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    roundedRect(ctx, s * 24 - 5, -2 + i * 17, 10, 11, 4); ctx.fill();
  }
  // vertical fin + rudder stripes
  ctx.fillStyle = ac.accent;
  ctx.beginPath();
  ctx.moveTo(-4, 58); ctx.lineTo(0, 6); ctx.lineTo(7, 58); ctx.lineTo(7, 96); ctx.lineTo(-5, 96);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
  ctx.fillText('MR', 1, 52);
  // tailplane
  ctx.fillStyle = ac.wing;
  ctx.beginPath();
  ctx.moveTo(-92, 96); ctx.lineTo(-16, 82); ctx.lineTo(16, 82); ctx.lineTo(92, 96);
  ctx.lineTo(84, 110); ctx.lineTo(-84, 110); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.35)'; ctx.stroke();
  // propeller blur disc (or jet intake glow) at the nose
  if (ac.jet) {
    ctx.fillStyle = 'rgba(255,170,80,0.75)';
    ctx.beginPath(); ctx.ellipse(0, -116, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
  } else if (!ac.twin) {
    drawPropDisc(ctx, 0, -114, 58, time, state.throttle);
  }
  // navigation lights: red left, green right, white strobe tail
  drawNavLight(ctx, -wingSpan / 2 + 6, 34, '#ff3b30', time, 0);
  drawNavLight(ctx, wingSpan / 2 - 6, 34, '#2ee66b', time, 0.5);
  if (Math.sin(time * 6) > 0.82) drawNavLight(ctx, 0, 106, '#ffffff', time, 0);
  ctx.restore();
}
function drawNacelle(ctx, x, y, ac, time, throttle) {
  ctx.fillStyle = ac.body;
  roundedRect(ctx, x - 17, y - 52, 34, 86, 15); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = ac.accent; roundedRect(ctx, x - 17, y - 8, 34, 12, 5); ctx.fill();
  drawPropDisc(ctx, x, y - 54, 44, time, throttle);
}
function drawPropDisc(ctx, x, y, r, time, throttle) {
  ctx.save(); ctx.translate(x, y);
  const blur = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
  blur.addColorStop(0, 'rgba(30,40,50,0.10)');
  blur.addColorStop(0.8, 'rgba(30,40,50,0.20)');
  blur.addColorStop(1, 'rgba(30,40,50,0.02)');
  ctx.fillStyle = blur;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * (6 + throttle * 30)) * 0.5);
  ctx.fillStyle = 'rgba(25,32,40,0.75)';
  for (const s of [-1, 1]) { roundedRect(ctx, s * r - (s > 0 ? r - 6 : 6), -4, r - 6, 8, 4); ctx.fill(); }
  ctx.fillStyle = '#20262e';
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawNavLight(ctx, x, y, colour, time, phase) {
  const glow = 0.65 + 0.35 * Math.sin(time * 4 + phase * 6);
  const g = ctx.createRadialGradient(x, y, 1, x, y, 17);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = glow; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`;
}

// The lead aircraft for the formation mission, drawn at a projected point.
export function drawLeadPlane(ctx, x, y, scale, roll, time) {
  const ghost = {
    aircraft: { body: '#f4f7fa', accent: '#7a3fa0', wing: '#ccd8e4', floats: false, jet: false, twin: false },
    roll, gear: false, throttle: 0.72,
  };
  drawChasePlane(ctx, x, y, Math.max(0.12, scale), ghost, time);
  ctx.save();
  ctx.fillStyle = 'rgba(20,30,50,0.72)';
  roundedRect(ctx, x - 44, y - 118 * scale - 30, 88, 22, 7); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center';
  ctx.fillText('LEAD · MR-1', x, y - 118 * scale - 15);
  ctx.restore();
}
