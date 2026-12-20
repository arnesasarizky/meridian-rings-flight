// physics.js — a friendly but honest flight model: thrust, drag, gravity
// along the flight path, banked turns, stall/spin, wind, fuel, and graded
// touchdowns (smooth / firm / hard / crash) on runway, water or terrain.
import { terrainHeightAt, isOverWater, isOnRunway, LAKE } from './terrain.js';

export const KT = 0.514444;          // knots -> m/s
export const FT = 3.28084;           // metres -> feet
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createFlightState(mission, aircraft) {
  const s = mission.start;
  return {
    x: s.x, y: s.y, z: s.z,
    heading: s.hdg * Math.PI / 180, pitch: 0, roll: 0,
    speed: s.kt * KT, throttle: s.thr,
    flaps: s.flaps, gear: s.gear, brakes: false,
    fuel: 100, damage: 0, verticalSpeed: 0,
    onGround: s.ground, crashed: false, crashReason: '',
    stalled: false, spinning: false, time: 0, distanceFlown: 0,
    touchdown: null, gustPhase: Math.random() * 10,
    aircraft, mission,
  };
}
export function airspeedKt(state) { return state.speed / KT; }
export function altitudeFt(state) { return state.z * FT; }
export function headingDeg(state) {
  return ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function stallSpeedKt(state) {
  const flapHelp = state.flaps * 6;
  const bankLoad = 1 + Math.abs(Math.sin(state.roll)) * 0.35;
  return Math.max(30, (state.aircraft.stallKt - flapHelp) * bankLoad);
}

// Advance one step. input = {pitch, roll, throttleDelta, brakes, steerX, steerY}
// Returns an events object the caller turns into sound / score / messages.
export function stepFlight(state, input, dt, weather) {
  const events = {};
  if (state.crashed) return events;
  const ac = state.aircraft;
  state.time += dt;
  state.throttle = clamp(state.throttle + input.throttleDelta * dt, 0, 1);
  state.brakes = input.brakes;

  // --- attitude: controls ease toward the pilot's demand -----------------
  const authority = clamp(state.speed / (55 * KT), 0.15, 1);
  const pitchDemand = clamp(input.pitch + input.steerY, -1, 1) * 0.42;
  const rollDemand = clamp(input.roll + input.steerX, -1, 1) * 1.05;
  state.pitch += (pitchDemand - state.pitch) * Math.min(1, dt * 2.6 * authority + dt);
  state.roll += (rollDemand - state.roll) * Math.min(1, dt * 3.2 * authority + dt);
  if (state.onGround) { state.roll *= 0.8; state.pitch = clamp(state.pitch, -0.02, 0.3); }

  // --- stall and spin -----------------------------------------------------
  const kt = airspeedKt(state);
  const wasStalled = state.stalled;
  state.stalled = !state.onGround && kt < stallSpeedKt(state);
  state.spinning = state.stalled && Math.abs(state.roll) > 0.55;
  if (state.stalled && !wasStalled) events.stallStart = true;
  if (state.stalled) {
    state.pitch -= dt * 0.55;                       // nose drops
    if (state.spinning) state.heading += dt * Math.sign(state.roll) * 1.5;
  }

  // --- speed: thrust vs drag vs gravity along the path --------------------
  const maxSpeed = ac.maxKt * KT;
  const thrust = state.throttle * (maxSpeed * 0.16) * (ac.jet ? 1.35 : 1);
  const parasite = (state.speed * state.speed) / maxSpeed * 0.16 * ac.drag;
  const flapDrag = state.flaps * state.speed * 0.012;
  const gearDrag = state.gear && !state.onGround ? state.speed * 0.008 : 0;
  const gravityAlongPath = Math.sin(state.pitch) * 9.81 * 0.92;
  let accel = thrust - parasite - flapDrag - gearDrag - gravityAlongPath;
  if (state.onGround) {
    accel -= state.speed * 0.02;                    // rolling resistance
    if (state.brakes) accel -= 4.2;
    if (state.throttle < 0.05 && state.speed < 2) accel = Math.max(accel, -state.speed);
  }
  state.speed = clamp(state.speed + accel * dt, 0, maxSpeed * 1.25);

  // --- turn, climb, wind ---------------------------------------------------
  if (!state.onGround) {
    const turnRate = Math.tan(clamp(state.roll, -1.1, 1.1)) * 9.81 / Math.max(28, state.speed);
    state.heading += turnRate * dt * ac.agility;
  }
  const liftFactor = clamp(kt / Math.max(40, ac.stallKt), 0, 1.15);
  let climb = Math.sin(state.pitch) * state.speed * liftFactor;
  if (state.stalled) climb = Math.min(climb, -6 - (stallSpeedKt(state) - kt) * 0.25);
  if (weather.storm && !state.onGround) {
    state.gustPhase += dt * 2.3;
    climb += Math.sin(state.gustPhase * 3.1) * 2.6;
    state.roll += Math.sin(state.gustPhase * 4.3) * dt * 0.35;
  }
  state.verticalSpeed = state.onGround ? 0 : climb;

  const windRad = (weather.windFrom + 180) * Math.PI / 180; // blowing toward
  const windSpeed = weather.windKt * KT * (weather.storm ? 1 + 0.35 * Math.sin(state.gustPhase) : 1);
  const vx = Math.sin(state.heading) * state.speed + Math.sin(windRad) * windSpeed * (state.onGround ? 0.15 : 1);
  const vy = Math.cos(state.heading) * state.speed + Math.cos(windRad) * windSpeed * (state.onGround ? 0.15 : 1);
  state.x += vx * dt;
  state.y += vy * dt;
  state.distanceFlown += state.speed * dt;
  if (!state.onGround) state.z += climb * dt;

  // --- fuel -----------------------------------------------------------------
  state.fuel = clamp(state.fuel - dt * (0.12 + state.throttle * (ac.jet ? 0.85 : 0.5)), 0, 100);
  if (state.fuel <= 0 && state.throttle > 0) { state.throttle = 0; events.fuelEmpty = true; }

  // --- ground contact ---------------------------------------------------------
  const groundZ = surfaceHeightAt(state.x, state.y);
  const gearHeight = state.gear || state.aircraft.floats ? 2.2 : 1.1;
  if (state.z <= groundZ + gearHeight) {
    if (!state.onGround) {
      events.touchdown = gradeTouchdown(state, groundZ);
      state.touchdown = events.touchdown;
      if (events.touchdown.grade === 'CRASH') {
        state.crashed = true;
        state.crashReason = events.touchdown.reason;
        events.crashed = true;
      }
    }
    state.z = groundZ + gearHeight;
    state.onGround = true;
    if (state.speed < 1.2 && state.throttle < 0.08) state.speed = 0;
  } else if (state.z > groundZ + gearHeight + 1.5) {
    if (state.onGround && state.speed > stallSpeedKt(state) * KT * 0.92) events.liftoff = true;
    state.onGround = false;
  }
  // Rolling fast into rough terrain still hurts.
  if (state.onGround && !isOnRunway(state.x, state.y) && !isOverWater(state.x, state.y)
      && state.speed > 26 * KT && Math.abs(terrainHeightAt(state.x, state.y) - groundZ) < 1) {
    state.damage = clamp(state.damage + dt * 14, 0, 100);
    if (state.damage >= 100 && !state.crashed) {
      state.crashed = true; state.crashReason = 'Airframe broke up on rough ground'; events.crashed = true;
    }
  }
  return events;
}

export function surfaceHeightAt(x, y) {
  if (isOnRunway(x, y)) return 120;
  if (Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.radius) return LAKE.elevation;
  if (isOverWater(x, y)) return 94;
  return terrainHeightAt(x, y);
}

export function gradeTouchdown(state, groundZ) {
  const sinkFpm = -state.verticalSpeed * FT * 60;
  const kt = airspeedKt(state);
  const onStrip = isOnRunway(state.x, state.y);
  const onWater = isOverWater(state.x, state.y);
  const bankDeg = Math.abs(state.roll * 180 / Math.PI);
  if (!state.gear && !state.aircraft.floats && !onWater)
    return { grade: 'CRASH', sinkFpm, reason: 'Belly landing with the gear up' };
  if (onWater && !state.aircraft.floats && kt > 45)
    return { grade: 'CRASH', sinkFpm, reason: 'Ditched at speed without floats' };
  if (sinkFpm > 950) return { grade: 'CRASH', sinkFpm, reason: `Slammed in at ${Math.round(sinkFpm)} ft/min` };
  if (bankDeg > 24) return { grade: 'CRASH', sinkFpm, reason: 'Wingtip strike on touchdown' };
  if (!onStrip && !onWater && kt > 85)
    return { grade: 'CRASH', sinkFpm, reason: 'Hit rough terrain far too fast' };
  const where = onStrip ? 'runway' : onWater ? 'water' : 'field';
  if (sinkFpm < 180) return { grade: 'SMOOTH', sinkFpm, where, points: 300 };
  if (sinkFpm < 420) return { grade: 'FIRM', sinkFpm, where, points: 210 };
  return { grade: 'HARD', sinkFpm, where, points: 90 };
}
