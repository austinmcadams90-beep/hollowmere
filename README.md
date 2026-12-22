# Hollowmere

A first-person survival horror game that runs in the browser. Explore a rotting bayou farmhouse by flashlight, solve key, fuse and combination-lock puzzles, and evade Abel Grell, a stalker who can't be killed, to rescue your brother Eli.

![A crawler sinking into its puddle as the risen form draws up behind it, and the risen form close up](screenshots/monsters.png)

The game is built with [three.js](https://threejs.org/) and has the following graphics features:
- physically based materials
- real-time shadows from your flashlight and the moon
- bloom, film grain and fog
- motion-captured characters: Abel drags a spade with a limp, breaks into a sprint when he sees you, and swings overhead
- silt-born crawlers: many-limbed, toothed things that skitter along the floor, then sink into a black puddle and draw themselves up out of it as tall, dripping figures that lurch at you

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

**Controls:** WASD move · Mouse look · Shift run · Q quick turn · E interact · F flashlight · Click attack/fire · R reload · 1/2 knife/pistol · H tincture · Tab inventory · Esc pause

`classic.html` is the original lightweight 2.5D raycaster version of the same game. `reference/` holds screenshots taken from the gameplay video that inspired it.

## Layout

| Path | Contents |
|---|---|
| `index.html` | UI shell and HUD |
| `js/game.js` | the whole game: world building, AI, puzzles, audio (procedural Web Audio), save/load |
| `assets/models/` | glTF models (meshopt-compressed, WebP textures) |
| `assets/tex/` | PBR texture sets (diffuse / normal / roughness, WebP) |
| `lib/` | three.js r170 and the addons used |

## Credits

- **Textures and props:** [Poly Haven](https://polyhaven.com/) (CC0). The props include furniture, barrels, crates, lamps, trees, the rat, the bolt cutters, the rowboat shed shutter and the car.
- **Crawlers, knife and pistol:** 3D models generated with [Tripo 3D](https://www.tripo3d.ai/) from concept art made with [Runway](https://runwayml.com/) (see `concept/`); the crawler's walk cycle was rigged and animated with Tripo.
- **Characters and animations:** [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars and motion-capture clips (MIT, see `assets/models/LICENSE-rocketbox.md`). They were converted to glTF for this game. Abel is weathered and blood-stained in a shader, and the silt-born use a procedural wet-sludge material.
- **Engine:** [three.js](https://threejs.org/) (MIT, see `lib/LICENSE-three.txt`).
- Story, map, puzzles, sound and code are original to this project.
