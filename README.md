# Beutsche Dahn

[Play Beutsche Dahn](https://beutsche-dahn.netlify.app/) and select **Reise starten**.

For offline play, download [Beutsche Dahn.html](<Beutsche Dahn.html>) and open it in Chrome. The build also generates an identical `dist/index.html`. Both files include the 3D world, fonts, sound effects and ambience. German speech comes from the browser. Install a local German system voice for offline speech. The German subtitles work independently of the voice.

## At Dortmund Hbf

You're the passenger in yellow. The ticket gives your service and target platform. The small map shows your actual location, a yellow route and a destination dot. The eastern hall has stairs to all three platforms, plus an information desk, ticket machine and the bus stop. The western passage has ramps. The station is a fictional layout.

1. Choose an objective to run to it, or move yourself. Follow the arrow and watch the signs. The game recognizes your arrival at the main platforms.
2. When a button reads **Aktion**, press it again or use the indicated key. Staff, ticket machines, bus queues and separate carriage doors each have their own locations.
3. Answer optional **Reisegruppe Köln** messages on the move. A correct answer saves one in-game minute. Ignoring a message leaves the journey playable.
4. On board, use the clues, choices and timing indicators. A missed timing window or a wrong document still leaves a way forward. The result shows your decisions, delay, walking distance, play time and seed.

| Action | Controls |
| --- | --- |
| Walk freely | WASD, arrow keys, or tap the ground |
| Sprint | Hold Shift while moving or following a route |
| Follow a route or act nearby | E, Space, a yellow arrow or an objective button |
| Choose an option | Number keys 1–9 or tap the option |
| Answer a passenger | Q or R or tap a reply |
| Pause and resume | Esc or the pause button |
| Hide or restore the display | H |
| Save a photo without the display | P or the camera button |

Manual movement cancels an active route. The game waits at important decisions. You can take a bus, organize a substitute driver, try the next train, or accept an unexpected destination when those options arise. The timetable is accelerated. **Spielzeit** counts seconds in play, excluding time spent paused.

## Collection and saves

Use the same browser profile and file location to keep the existing collection. The original journal key `beutsche-dahn:journeys:v1`, backup and discovery format remain in use. Clearing site data, private browsing or moving a local HTML file can make a collection unavailable. The development server has its own storage.

A discovery is recorded when witnessed. Its final stats are added when the journey ends. Leaving a journey discards the active simulation. In **Sammlung** choose an unlocked discovery to replay it or download a PNG card. Replays and developer previews do not award discoveries or update statistics. **Statistik** counts completed normal trips. **Einstellungen** includes subtitles, audio and a lower graphics load setting.

## Reproduce a normal journey

Run `npm run director` from this folder. In **Regie** enter a seed, select **Normaler Reiseverlauf**, review the chain and choose **Reise selbst spielen**. Use **Esc → Regie** to change it. The preview shows the default rail route. Choosing an alternate ending can bypass later stages.

| Seed | Route to try |
| --- | --- |
| `00000093` | Gleis 6 → 4 → 7. Take the replacement connection at 6. At 4 choose the ICE, ask for help with the sick driver, or go to the bus. |
| `00000005` | Gleis 6 → 7 → Bussteig B. Ask for the second bus. |
| `00000004` | Gleis 6 → 7 → 4. Check the conflicting destination and the missing carriage. The rear train section offers an extra trip via Hamm. |
| `00000009` | Gleis 4 → 6 → 7. Trade in the receipt and use the rear door. In Wuppertal, stay or change from 4 to 6. |

The dropdown can force any of 19 ordinary incidents in its appropriate stage. Follow the rail connection if the scenario is on board. A separate gallery plays the 14 rare scenes. The menu is available only through the Vite development server at `/?director`. The shipped HTML ignores that flag. Ordinary practice always suppresses the rare roll.

## Build and verification

Use Node.js 24 or later. Dependencies are present here. For a fresh install run `npm ci`. In PowerShell, use `npm.cmd` if script execution for npm is disabled.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local game. |
| `npm run director` | Start the local game with the developer menu. This reveals story details. |
| `npm test` | Run navigation, incident, branching, timing and save tests, including 128 complete ordinary seeds. |
| `npm run build` | Type-check and create both portable HTML files with third-party notices. |
| `npm run test:browser` | Verify collection, cards, replay, production exclusion and developer previews in a temporary Chrome profile. |
| `npm run test:journeys` | Play four ordinary trips through the offline production file in Chrome. Save screenshots and JSON in `evidence/`. |
| `node tests/play.mjs 00000093 --realtime` | Play just the reference trip on Chrome's native clock. Append other supported seeds to include them. |
| `node scripts/report.mjs` | After `npm run test:journeys`, generate the illustrated report at `evidence/Playtest.html` from the Chrome logs and screenshots. |

The Chrome journey harness sets the external random number used for a new trip in an isolated profile, then presses the regular start button. It drives visible controls without importing game internals. By default the first trip uses the native clock and the others use 240 ms per animation frame. Pass `--realtime` for all native runs or `--fast` for all accelerated runs. Touch input uses Chrome emulation.

## Implementation

- `src/systems.ts` holds the train clock, seeded random streams, rarity weights and journal. Each eligible rare story gets an independent draw. The five default denominators are 20, 100, 500, 1,000 and 10,000. One story keeps its 1 in 5,000 override.
- `src/RareEventManager.ts` chooses a single story when multiple rare draws succeed. Its exclusive timeline prevents other incidents from interrupting it. The repeated platform change now requires physical crossings.
- `src/scenarios.ts` plans the route and incidents. `src/EventDirector.ts` tracks choices, active goals, physical triggers, cooldowns and consequences. `src/companions.ts` handles optional passenger questions. `src/onboard.ts` drives seven carriage challenges.
- `src/journey.ts` advances the simulation and motion. `src/navigation.ts` routes across surfaces and around closures, and `src/walking.ts` handles legacy platform furniture.
- `src/scene.ts`, `src/terminal.ts`, `src/station*.ts` and `src/people*.ts` render the moving crowd, trains, environments and incidents. `src/audio.ts` handles local sound and browser voices.
- `src/main.ts`, `src/wayfinding.ts` and `src/rideUI.ts` handle controls, objectives, captions and the map. `src/cards.ts` creates shareable PNGs locally.
