# Hollowmere

A first-person survival horror game that runs in the browser. Explore a rotting bayou farmhouse by flashlight, solve key, fuse and combination-lock puzzles, and evade Abel Grell, a stalker who can't be killed, to rescue your brother Eli.

The game is built with [three.js](https://threejs.org/) and has the following graphics features:
- physically based materials
- real-time shadows from your flashlight and the moon
- bloom, film grain and fog

It has no build step. Every library and asset is in the repository.

## Playing

The game uses ES modules, so it must be served over HTTP. Opening `index.html` straight from disk won't work.

- **GitHub Pages:** enable Pages for this repository (Settings → Pages → Deploy from branch → `main`, `/ (root)`).
- **Locally:** run `python3 -m http.server` in this folder, then open http://localhost:8000.

A desktop browser with a dedicated or modern integrated GPU is recommended. The pause menu has a render-quality slider and a toggle for flashlight shadows if the frame rate is low.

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

- **Textures and props:** [Poly Haven](https://polyhaven.com/) (CC0). The props include furniture, barrels, crates, lamps, trees, the rat, the pistol, the bolt cutters, the rowboat shed shutter and the car.
- **Character rig:** "Cesium Man" by [Cesium](https://cesium.com/), from the [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is recoloured in a shader for Abel and Eli.
- **Engine:** [three.js](https://threejs.org/) (MIT, see `lib/LICENSE-three.txt`).
- Story, map, puzzles, sound and code are original to this project.
