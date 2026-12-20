// missions.js — the four aircraft and the ten sorties of Meridian Rings.
// Starts are world metres / knots; objectives are checked in main.js.

export const AIRCRAFT = [
  { id: 'kestrel', name: 'Kestrel Trainer', blurb: 'Forgiving trainer · gentle stall',
    cruiseKt: 118, maxKt: 168, stallKt: 48, climb: 7.5, agility: 1.0, drag: 1.0,
    body: '#e8eef4', accent: '#d94f30', wing: '#c7d3de', floats: false, jet: false, twin: false },
  { id: 'otter', name: 'Bush Otter', blurb: 'Floats + big flaps · water landings',
    cruiseKt: 104, maxKt: 146, stallKt: 42, climb: 8.6, agility: 0.92, drag: 1.12,
    body: '#f2c14e', accent: '#24506e', wing: '#e0aa35', floats: true, jet: false, twin: false },
  { id: 'heron', name: 'Twin Heron', blurb: 'Fast twin · heavy, long roll-out',
    cruiseKt: 172, maxKt: 228, stallKt: 64, climb: 9.4, agility: 0.78, drag: 0.86,
    body: '#dfe7ee', accent: '#1f7a6d', wing: '#b9c9d6', floats: false, jet: false, twin: true },
  { id: 'swift', name: 'Jet Swift', blurb: 'Jet trainer · very fast, slippery',
    cruiseKt: 262, maxKt: 360, stallKt: 88, climb: 16, agility: 0.85, drag: 0.62,
    body: '#cfd8e2', accent: '#31456e', wing: '#aebccb', floats: false, jet: true, twin: false },
];

const ring = (x, y, z) => ({ x, y, z, r: 62 });
// A start is: x, y, altitude metres, heading degrees, speed knots, throttle.
const air = (x, y, z, hdg, kt, thr) => ({ x, y, z, hdg, kt, thr, gear: false, flaps: 0, ground: false });
const strip = () => ({ x: 0, y: -760, z: 123, hdg: 0, kt: 0, thr: 0, gear: true, flaps: 1, ground: true });

export const MISSIONS = [
  { n: 1, title: 'First Climb', kind: 'climb', par: 150, targetFt: 2500,
    brief: 'Take off from runway 36, gear up with G, and climb through 2,500 ft.',
    start: strip(), weather: { windKt: 6, windFrom: 340 } },
  { n: 2, title: 'Meridian Rings', kind: 'rings', par: 210,
    brief: 'Thread all 8 glowing rings over the river, town and lake shore.',
    start: air(0, -1400, 520, 0, 112, 0.72), weather: { windKt: 8, windFrom: 300 },
    rings: [ring(300, -300, 540), ring(850, 800, 560), ring(1200, 1900, 600),
      ring(300, 2900, 640), ring(-900, 3300, 660), ring(-1900, 3000, 700),
      ring(-600, 4200, 760), ring(900, 4800, 820)] },
  { n: 3, title: 'Canyon Run', kind: 'rings', par: 200,
    brief: 'Six low gates down Red Canyon. Walls are unforgiving — stay centred.',
    start: air(-3600, -1100, 430, 0, 118, 0.7), weather: { windKt: 10, windFrom: 270 },
    rings: [ring(-3600, 200, 400), ring(-3550, 1200, 420), ring(-3650, 2200, 450),
      ring(-3580, 3200, 500), ring(-3620, 4200, 580), ring(-3400, 5200, 760)] },
  { n: 4, title: 'Night Landing', kind: 'land', par: 240,
    brief: 'Night over Meridian Town. Follow the runway lights and land on 36.',
    start: air(0, -5200, 760, 0, 104, 0.5), weather: { night: true, windKt: 5, windFrom: 360 } },
  { n: 5, title: 'Cargo Drop', kind: 'drop', par: 180,
    brief: 'Release the crate with B over the orange target at Hallow Farm.',
    start: air(-1600, -600, 620, 45, 108, 0.68), weather: { windKt: 12, windFrom: 250 },
    zone: { x: 1500, y: 1500, r: 260, label: 'HALLOW FARM' } },
  { n: 6, title: 'Storm Front', kind: 'rings', par: 220,
    brief: 'Six rings through the storm front. Expect gusts, rain and turbulence.',
    start: air(0, -1600, 700, 0, 126, 0.78), weather: { storm: true, windKt: 28, windFrom: 290 },
    rings: [ring(200, -200, 700), ring(900, 900, 740), ring(1500, 2000, 780),
      ring(600, 3100, 820), ring(-700, 3800, 860), ring(-1600, 4700, 920)] },
  { n: 7, title: 'Formation Join-Up', kind: 'formation', par: 200,
    brief: 'Join the lead Kestrel and hold station within 160 m for 10 seconds.',
    start: air(-420, -1900, 640, 0, 122, 0.74), weather: { windKt: 7, windFrom: 320 } },
  { n: 8, title: 'Water Landing', kind: 'water', par: 200, aircraftHint: 1,
    brief: 'Set the Bush Otter down gently on Glass Lake and slow to a stop.',
    start: air(3000, 600, 560, 0, 96, 0.5), weather: { windKt: 6, windFrom: 350 } },
  { n: 9, title: 'Mountain Rescue', kind: 'drop', par: 230,
    brief: 'Drop rescue supplies with B onto Rescue Ridge, high in the range.',
    start: air(-800, 2600, 1250, 0, 116, 0.8), weather: { windKt: 16, windFrom: 300 },
    zone: { x: -800, y: 7200, r: 300, label: 'RESCUE RIDGE' } },
  { n: 10, title: 'Final Approach ILS', kind: 'ils', par: 210,
    brief: 'Ride the glidepath to runway 36. Smooth, centred, on speed = gold.',
    start: air(0, -6400, 880, 0, 112, 0.46), weather: { dusk: true, windKt: 9, windFrom: 330 } },
];

export function medalForScore(score, finished) {
  if (!finished) return '—';
  if (score >= 850) return 'GOLD';
  if (score >= 620) return 'SILVER';
  if (score >= 380) return 'BRONZE';
  return 'COMPLETE';
}
export function objectiveTextFor(mission, progress) {
  switch (mission.kind) {
    case 'climb': return `Climb through ${mission.targetFt.toLocaleString()} ft`;
    case 'rings': return `Ring ${Math.min(progress + 1, mission.rings.length)} of ${mission.rings.length} — fly through the glowing ring`;
    case 'land': return 'Land on runway 36 and roll to a stop';
    case 'ils': return 'Follow the ILS needles · land on runway 36';
    case 'water': return 'Land on Glass Lake and slow below 15 kt';
    case 'drop': return `Press B to drop over ${mission.zone.label}`;
    case 'formation': return `Hold formation — ${Math.floor(progress)} / 10 s on station`;
    default: return mission.brief;
  }
}
