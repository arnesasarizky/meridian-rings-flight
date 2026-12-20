// input.js — keyboard + mouse flight controls. Held keys drive the flight
// model; one-shot presses (flaps, gear, camera...) queue for the main loop.

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  const mouse = { down: false, x: 0, y: 0 };
  const FLIGHT_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (event) => {
    if (FLIGHT_KEYS.includes(event.code)) event.preventDefault();
    if (!event.repeat) pressedQueue.push(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true; updateMouse(event);
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('pointermove', updateMouse);
  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  }

  const any = (...codes) => codes.some((c) => held.has(c));
  return {
    // Continuous control demand for physics.stepFlight.
    readFlightControls() {
      return {
        pitch: (any('ArrowDown', 'KeyS') ? 1 : 0) - (any('ArrowUp', 'KeyW') ? 1 : 0),
        roll: (any('ArrowRight', 'KeyD') ? 1 : 0) - (any('ArrowLeft', 'KeyA') ? 1 : 0),
        throttleDelta:
          (any('ShiftLeft', 'ShiftRight', 'Equal', 'NumpadAdd') ? 0.55 : 0) -
          (any('ControlLeft', 'ControlRight', 'Minus', 'NumpadSubtract') ? 0.55 : 0),
        brakes: any('Space'),
        steerX: mouse.down ? clamp(mouse.x, -1, 1) * 0.85 : 0,
        steerY: mouse.down ? clamp(-mouse.y, -1, 1) * 0.7 : 0,
      };
    },
    // One-shot presses since the last frame, e.g. 'KeyF', 'KeyG', 'KeyC'.
    drainPresses() {
      const out = pressedQueue.slice();
      pressedQueue.length = 0;
      return out;
    },
    mouse,
  };
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export const CONTROL_HELP = [
  ['↑ ↓ / W S', 'pitch — nose down / up'],
  ['← → / A D', 'roll and turn'],
  ['Shift / Ctrl · + / −', 'throttle up / down'],
  ['F', 'flaps (0 → 1 → 2)'],
  ['G', 'landing gear'],
  ['Space', 'wheel brakes'],
  ['B', 'drop cargo / supplies'],
  ['C', 'chase ⇄ cockpit camera'],
  ['Mouse hold + move', 'gentle steering'],
  ['P pause · H help · M mute · R restart', ''],
];
