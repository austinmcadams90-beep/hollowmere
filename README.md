# Hollowmere

A first-person survival horror game that runs in the browser. Explore a rotting bayou farmhouse by flashlight, solve key, fuse and combination-lock puzzles, and evade Abel Grell, a stalker who can't be killed, to rescue your brother Eli. The trail leads through the house, its locked upper floor, the Mire, a chapel and the crypt under it, then back again. A first playthrough is meant to take about 25 to 30 minutes.

![A chorister in the chapel, and a marsh hound mid-leap](screenshots/longer-night.jpg)

![A risen crawler limping down the hall, and Abel up close](screenshots/monsters.png)

The game is built with [three.js](https://threejs.org/) and has the following graphics features:
- physically based materials
- real-time shadows from your flashlight and the moon
- bloom, film grain and fog
- something lives on the ceilings of the Grell house. The Lodger scratches about overhead, stalks you, then drops. Hold the flashlight on him and he backs off; hurt him and he stays away for a while
- Abel Grell looks like any old farmer, and you don't meet him until the boathouse. He chases in bursts, loses interest, and stays down over a minute if you put him on his knees, but he always gets up.
- In the boathouse the Mire finishes what it started: Abel is torn into something else in front of you, the exits root over, and you have to kill it. Sidestep the charge and let him hit the wall.
- Every note, thought and line is voiced, and each note is its own tattered sheet in its writer's hand. Voices can be turned off in the pause menu.
- silt-born crawlers: many-limbed, toothed things that scuttle limb over limb, then sink into a black puddle and climb out of it as tall drowned figures that limp, stumble and claw their way toward you
- marsh hounds that lie under the water and circle before they jump, Guests that only move while you aren't looking, a blind choir that hunts by sound, and whatever is growing under the chapel
- five weapons: a pocket knife, a pistol (in the shed, before the house), a double-barrel shotgun (somewhere inside), a near-silent harpoon gun and a flare gun that sets things alight
- your own gloved hands on the flashlight and every weapon
- story cutscenes that follow Grace Grell and what her father did to bring her back

Other features:
- an adaptive score that builds as enemies close in: a low string cluster, a dissonant tremolo and a quickening pulse
- a heading-up proximity radar (bottom left) that shows nearby walls and doors, with enemies as pulsing red contacts
- a full map of explored rooms on the pause screen and in the inventory

It has no build step. Every library and asset is in the repository.

## Playing

The game uses ES modules, so it must be served over HTTP. Opening `index.html` straight from disk won't work.

- **GitHub Pages:** enable Pages for this repository (Settings → Pages → Deploy from branch → `main`, `/ (root)`).
- **Locally:** run `python3 -m http.server` in this folder, then open http://localhost:8000.

A desktop browser with a dedicated or modern integrated GPU is recommended. The pause menu has a render-quality slider and a toggle for flashlight shadows if the frame rate is low.

**Phones and tablets:** touch controls switch on automatically. Hold the device sideways, drag with your left thumb to move (push past the ring to run) and swipe with your right thumb to look. On-screen buttons handle attack, use, flashlight, reload, weapon swap, healing, quick turn, the bag and pause. Starting a game goes full screen where the browser allows it, and the default render resolution is lower to keep the frame rate up. Add `?touch=1` or `?touch=0` to the URL to force touch controls on or off.

**Controls:** WASD move · Mouse look · Shift run · Q quick turn · E interact · F flashlight · Click attack/fire · R reload · 1–5 knife/pistol/shotgun/harpoon/flare · H tincture · Tab inventory · Esc pause

`classic.html` is the original lightweight 2.5D raycaster version of the same game. `reference/` holds screenshots taken from the gameplay video that inspired it.

## Layout

| Path | Contents |
|---|---|
| `index.html` | UI shell and HUD |
| `js/game.js` | the core: world building, Abel and the crawlers, puzzles, audio (procedural Web Audio), save/load |
| `js/map.js` | the tile map, areas and stairs |
| `js/detail.js` | set dressing for every area |
| `js/foes.js` | the Lodger, hounds, Guests, the choir and the Heart |
| `js/hands.js` | first-person hands and weapon poses |
| `js/tale.js` | story: cutscenes, objectives, item placement and Grace |
| `js/notes.js` | paints the notes: paper, handwriting, stains and tears |
| `js/lake.js` | the closing scene on the lake |
| `tools/make_audio.py` | regenerates the narration and recorded effects (needs an ElevenLabs key) |
| `assets/models/` | glTF models (meshopt-compressed, WebP textures) |
| `assets/tex/` | PBR texture sets (diffuse / normal / roughness, WebP) |
| `lib/` | three.js r170 and the addons used |

## Credits

- **Textures and props:** [Poly Haven](https://polyhaven.com/) (CC0). The props include furniture, barrels, crates, lamps, trees, the rat, the bolt cutters, the rowboat shed shutter and the car.
- **Abel, the Lodger, the crawlers, the hounds, the Guests, the choir, Grace and the weapons:** 3D models generated with [Tripo 3D](https://www.tripo3d.ai/) from concept art made with [Runway](https://runwayml.com/) and, for the shotgun, [ElevenLabs](https://elevenlabs.io/) (see `concept/`). Abel's and the risen crawler's skeletons and base animations were made with Tripo; the crawling gait and the grasping, stumbling and head movement are code.
- **Eli and his animations:** [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars and motion-capture clips (MIT, see `assets/models/LICENSE-rocketbox.md`). They were converted to glTF for this game.
- **First-person hand:** the generic hand from [webxr-input-profiles](https://github.com/immersive-web/webxr-input-profiles) (see `assets/models/LICENSE-webxr-hand.md`), re-rigged and retextured for this game.
- **Engine:** [three.js](https://threejs.org/) (MIT, see `lib/LICENSE-three.txt`).
- **Narration, gunshots and creature sounds:** generated with [ElevenLabs](https://elevenlabs.io/).
- **Handwriting:** Reenie Beanie, Homemade Apple, Schoolbell and Covered By Your Grace (licences in `assets/fonts/`).
- Story, map, puzzles, sound and code are original to this project.
