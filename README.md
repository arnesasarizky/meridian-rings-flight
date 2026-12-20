# Meridian Rings — 10 Missions, 4 Aircraft, Cockpit + Chase Flight

![competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/arnesasarizky/meridian-rings-flight/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/arnesasarizky/meridian-rings-flight/reward.svg)

Entry for [Make the best flight game](https://make.fun/competitions/best-flight-game-20261220-1200)
on make.fun. A complete offline desktop flight game: chase and cockpit views over a
procedural valley — river, lake, patchwork fields, a lit town, a canyon, snow-capped
peaks and runway 36 — with ten scored missions and four flyable aircraft.
Everything is procedural canvas art and WebAudio sound; no network, no assets.

## The 10 missions

1. **First Climb** — take off from runway 36 and climb through 2,500 ft.
2. **Meridian Rings** — thread 8 glowing rings over the river and town.
3. **Canyon Run** — 6 low gates between the red canyon walls.
4. **Night Landing** — follow the runway lights home in the dark.
5. **Cargo Drop** — release the crate (B) over the farm target.
6. **Storm Front** — 6 rings in gusting wind and rain.
7. **Formation Join-Up** — hold station beside the lead aircraft.
8. **Water Landing** — set the bush plane down on the lake.
9. **Mountain Rescue** — drop supplies (B) to the stranded hikers.
10. **Final Approach ILS** — ride the glidepath needles to a graded touchdown.

## The 4 aircraft

- **Kestrel Trainer** — forgiving, slow stall, ideal first flight.
- **Bush Otter** — big flaps, floats for water, climbs like a lift.
- **Twin Heron** — fast cruise, heavy feel, long landing roll.
- **Jet Swift** — very fast, slippery, needs a long final.

## Flying

| Control | Action |
|---|---|
| ↑ ↓ / W S | pitch (nose down / up) |
| ← → / A D | roll and turn |
| Shift / Ctrl or + / − | throttle up / down |
| F | flaps |
| G | landing gear |
| Space | wheel brakes |
| B | drop cargo / supplies |
| C | chase ⇄ cockpit camera |
| Mouse hold + move | gentle steering |
| P pause · H help · M mute · R restart | |

Watch the HUD: altitude, speed and heading in large type, a compass tape,
minimap, throttle, fuel, wind, and STALL / GEAR / FUEL warning lights.
The cockpit view has a lit six-pack — airspeed, attitude, altimeter, turn
coordinator, heading gyro and vertical speed — with live needles.
Stall, spin, hard landings, terrain and water all bite; smooth flying earns
bronze, silver and gold medals per mission.

## Run it

Serve the `game/` folder with any static server and open `index.html`
(desktop Chrome, keyboard + mouse). To package the entry the way the grader
does: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Layout

`game/src/` holds one job per file: `terrain.js` (procedural valley),
`plane.js` (aircraft drawing), `physics.js` (flight model), `missions.js`
(the ten sorties), `hud.js`, `instruments.js` (six-pack gauges),
`render.js` (pseudo-3D scene), `input.js`, `audio.js` (procedural sound)
and `main.js` (game loop and screens).

MIT licensed — see `LICENSE`.
