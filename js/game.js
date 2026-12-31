// Hollowmere — 3D survival horror (three.js)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TS = 2, WH = 3, TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
import { paintNote, loadNoteFonts } from './notes.js';
import { buildLake } from './lake.js';
import { PROPN, CHAPEL_H, trimWorld, dressWorld, stepDetail } from './detail.js';
import { buildFoes } from './foes.js';
import { buildHands } from './hands.js';
import { buildTale } from './tale.js';
import { RAW, MW, MH, AREAS, areaAt } from './map.js';

const $ = id => document.getElementById(id);
function rng(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(1234);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ===================================================================== MAP
const STAIRC = "LlUVXYZQ", WALLC = "T#WSMJPB" + STAIRC, DOORC = "D123456", FLOORC = ".,=_+%";
const map = [], markers = [];
let exitTile = null;
function floorFor(x, y){ const c = {}; let best = '.', bn = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const ch = (RAW[y + dy] || '')[x + dx]; if (ch && FLOORC.includes(ch)){ c[ch] = (c[ch] || 0) + 1; if (c[ch] > bn){ bn = c[ch]; best = ch; } } }
  return best; }
for (let y = 0; y < MH; y++){ const row = []; for (let x = 0; x < MW; x++){ let c = RAW[y][x];
  if (!WALLC.includes(c) && !DOORC.includes(c) && !FLOORC.includes(c) && c !== '~'){ markers.push({ ch: c, x, y }); if (c === 'E') exitTile = [x, y]; c = c === 'E' ? '+' : floorFor(x, y); }
  row.push(c); } map.push(row); }
const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 'T' : map[y][x];
const isOut = c => c === ',' || c === '~' || c === '+' || c === '%';
const outdoorTile = (x, y) => isOut(at(x, y));
const mk = ch => markers.filter(m => m.ch === ch);
const mk1 = ch => markers.find(m => m.ch === ch);

// ===================================================================== RENDERER
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
// phones and tablets get touch controls and a lighter default render resolution (?touch=1 forces them on, ?touch=0 off)
const TOUCH = /[?&]touch=1/.test(location.search) || (!/[?&]touch=0/.test(location.search) && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
const tMove = { x: 0, y: 0, run: false }; let touchReset = () => {};
let quality = TOUCH ? .75 : 1; try { quality = +(localStorage.getItem('hm3_q') || quality); } catch (e) {}
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070b);
scene.fog = new THREE.FogExp2(0x070a0e, 0.05);
const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 140); camera.rotation.order = 'YXZ'; scene.add(camera);
const vScene = new THREE.Scene(), vCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.01, 10);
const composer = new EffectComposer(renderer);
const mainPass = new RenderPass(scene, camera); composer.addPass(mainPass);
const vPass = new RenderPass(vScene, vCam); vPass.clear = false; vPass.clearDepth = true; composer.addPass(vPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.5, 1.05); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uAspect: { value: 1.7 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uHurt,uLow,uFade,uFlash,uAspect; varying vec2 vUv;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){ vec2 c = vUv - .5; float r = dot(c * vec2(uAspect/1.7,1.), c * vec2(uAspect/1.7,1.));
      float ca = .0015 + uHurt * .012;
      vec3 col = vec3(texture2D(tDiffuse, vUv + c*ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - c*ca).b);
      float l = dot(col, vec3(.299,.587,.114));
      col = mix(vec3(l), col, .8) * vec3(1.0, 1.0, .9) + vec3(.006,.008,.006);
      col *= mix(1., (1. - smoothstep(.05, .62, r)), .85);
      float edge = smoothstep(.06, .42, r) * clamp(uHurt * .9 + uLow, 0., 1.);
      col = mix(col, vec3(.28,.0,.0) + col * .25, edge * .9);
      col += (h(floor(gl_FragCoord.xy) + floor(fract(uTime * .37) * 60.) * 61.7) - .5) * .05;
      col *= 1. - uFade; col += uFlash * vec3(1., .85, .6);
      gl_FragColor = vec4(col, 1.); }`
}); composer.addPass(grade);
function resize(){ const dpr = Math.min(devicePixelRatio || 1, TOUCH ? 1.6 : 2); renderer.setPixelRatio(dpr * quality * (dpr > 1.25 ? .7 : 1)); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = vCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vCam.updateProjectionMatrix(); grade.uniforms.uAspect.value = camera.aspect; }
addEventListener('resize', resize); resize();

// ===================================================================== ASSETS
const TEXN = ['decrepit_wallpaper', 'weathered_planks', 'weathered_plank_siding', 'old_wood_floor', 'dark_wooden_planks', 'mossy_stone_wall', 'mossy_cobblestone', 'rusty_corrugated_iron', 'garage_floor', 'brown_mud_leaves_01', 'rough_pine_door', 'rusted_shutter', 'bark_willow', 'weathered_brown_planks', 'worn_mossy_plasterwall', 'mossy_brick', 'dirty_carpet', 'wood_peeling_paint_weathered', 'fabric_leather_02', 'denim_fabric'];
const MODN = ['Lantern_01', 'vintage_oil_lamp', 'caged_hanging_light', 'bolt_cutters_01', 'pistol', 'knife', 'shotgun', 'ammo_box', 'power_box_01', 'dining_table', 'dining_chair_02', 'Rockingchair_01', 'GothicCabinet_01', 'wooden_bookshelf_worn', 'vintage_grandfather_clock_01', 'old_bed_frame', 'covered_car', 'dead_tree_trunk', 'dead_tree_trunk_02', 'tree_stump_01', 'wooden_crate_01', 'Barrel_01', 'metal_tool_chest', 'rusted_spade_01', 'street_rat', 'drawer_cabinet', 'ArmChair_01', 'abel', 'eli', 'stalker', 'stalker_man', 'lodger', 'crawler', 'silt_risen', 'choir', 'guest', 'grace', 'hound', 'harpoon', 'flaregun', 'hand_r', ...PROPN];
const TEX = {}, MOD = {};
const texLoader = new THREE.TextureLoader(), gltfLoader = new GLTFLoader(); gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
async function loadAll(){
  const jobs = []; let done = 0; const total = TEXN.length * 3 + MODN.length;
  const tick = () => { done++; $('loadbar').firstChild.style.width = (done / total * 100) + '%'; $('load').textContent = 'Loading the bayou… ' + Math.round(done / total * 100) + '%'; };
  for (const n of TEXN){ TEX[n] = {}; for (const k of ['diff', 'nor', 'rough']) jobs.push(texLoader.loadAsync(`assets/tex/${n}/${k}.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (k === 'diff') t.colorSpace = THREE.SRGBColorSpace; TEX[n][k] = t; tick(); })); }
  for (const n of MODN) jobs.push(gltfLoader.loadAsync(`assets/models/${n}.glb`).then(g => { MOD[n] = g; g.scene.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); tick(); }));
  await Promise.all(jobs); if (!TOUCH) return;
  // phones: half-size textures, a quarter of the memory
  const seen = new Set(), half = t => { const i = t && t.image; if (!i || seen.has(t.source.uuid)) return; seen.add(t.source.uuid); if (i.width < 900) return; const c = document.createElement('canvas'); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.source.data = c; t.needsUpdate = true; if (i.close) i.close(); };
  for (const n in TEX) for (const k in TEX[n]) half(TEX[n][k]); for (const n in MOD) MOD[n].scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k] && m[k].isTexture) half(m[k]); });
}
const MATS = {};
function pbr(name, opt = {}){
  const key = name + JSON.stringify(opt); if (MATS[key]) return MATS[key]; const t = TEX[name];
  const m = new THREE.MeshStandardMaterial({ map: t.diff, normalMap: t.nor, roughnessMap: t.rough, roughness: opt.rough ?? 1, metalness: opt.metal ?? 0, color: opt.color ?? 0xffffff, side: opt.side ?? THREE.FrontSide });
  m.normalScale.set(opt.ns ?? 1, opt.ns ?? 1); return MATS[key] = m;
}

// ===================================================================== CANVAS TEXTURES
function canvasTex(w, h, fn){ const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
const mossTex = canvasTex(128, 256, (g, w, h) => { for (let i = 0; i < 70; i++){ const x = Math.random() * w, len = h * (.3 + Math.random() * .7); g.strokeStyle = `rgba(${120 + Math.random() * 40|0},${130 + Math.random() * 40|0},${105 + Math.random() * 25|0},${.5 + Math.random() * .5})`; g.lineWidth = .8 + Math.random() * 1.8; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < len; y += 6) g.lineTo(x + Math.sin(y * .05 + i) * 6 + (Math.random() - .5) * 3, y); g.stroke(); } });
const grassTex = canvasTex(128, 128, (g, w, h) => { for (let i = 0; i < 40; i++){ const x = 10 + Math.random() * 108, hh = 40 + Math.random() * 85; g.strokeStyle = `rgba(${60 + Math.random() * 50|0},${75 + Math.random() * 50|0},${30 + Math.random() * 20|0},1)`; g.lineWidth = 1.5 + Math.random() * 2; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (Math.random() - .5) * 20, h - hh * .6, x + (Math.random() - .5) * 40, h - hh); g.stroke(); } });
const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.25, 'rgba(255,200,120,.45)'); gr.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
const paperTex = canvasTex(256, 256, (g) => { g.fillStyle = '#d9ccaa'; g.fillRect(0, 0, 256, 256); const gr = g.createRadialGradient(80, 60, 10, 128, 128, 200); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(90,60,20,.45)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(40,30,25,.75)'; g.lineWidth = 2; for (let y = 30; y < 230; y += 16){ g.beginPath(); let x = 24; g.moveTo(x, y); while (x < 220 - Math.random() * 60){ x += 4 + Math.random() * 6; g.lineTo(x, y + (Math.random() - .5) * 4); } g.stroke(); } });
const heronTex = canvasTex(256, 256, (g) => { g.fillStyle = '#5a4615'; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill(); g.fillStyle = '#b8923c'; g.beginPath(); g.arc(128, 128, 112, 0, TAU); g.fill();
  g.strokeStyle = '#3a2a08'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(95, 200); g.lineTo(110, 140); g.quadraticCurveTo(92, 80, 140, 62); g.lineTo(186, 70); g.moveTo(110, 140); g.quadraticCurveTo(170, 160, 165, 108); g.moveTo(112, 200); g.lineTo(118, 150); g.stroke(); });
const cellarTex = canvasTex(256, 128, (g) => { g.font = 'bold 60px Georgia'; g.fillStyle = 'rgba(140,18,10,.9)'; g.translate(128, 64); g.rotate(-.06); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CELLAR', 0, 0); });
const waterNorm = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const id = g.createImageData(256, 256);
  const hgt = (x, y) => Math.sin(x * .1) * Math.cos(y * .13) + Math.sin((x + y) * .07) * .6 + Math.sin(x * .31 - y * .17) * .25;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++){ const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1), i = (y * 256 + x) * 4; id.data[i] = 128 + dx * 60; id.data[i + 1] = 128 + dy * 60; id.data[i + 2] = 255; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();

// ===================================================================== WORLD GEOMETRY
const statics = new THREE.Group(); scene.add(statics);
const obstacles = []; // AABBs in tile units {x0,y0,x1,y1}
class GeoBuf { constructor(){ this.p = []; this.n = []; this.u = []; this.i = []; }
  quad(a, b, c, d, n, uv){ const o = this.p.length / 3; for (const v of [a, b, c, d]){ this.p.push(...v); this.n.push(...n); } this.u.push(...uv); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  geo(){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; } }
const bufs = {}, CH = 12; let chunk = '0,0'; // geometry is merged per 12 x 12 tile block, so what the fog hides is never drawn
const chunkAt = (x, y) => chunk = Math.floor(x / CH) + ',' + Math.floor(y / CH);
const buf = k => { const id = chunk + '|' + k; return bufs[id] || (bufs[id] = new GeoBuf()); };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function wallMatKey(c, outside){
  if (c === 'S' || c === 'l' || c === 'Q') return 'mossy_stone_wall';
  if (c === 'B' || c === 'Y' || c === 'Z') return 'mossy_brick';
  if (c === 'P' || c === 'X') return outside ? 'wood_peeling_paint_weathered' : 'worn_mossy_plasterwall';
  if (c === 'M' || c === 'J') return 'rusty_corrugated_iron';
  if (outside) return 'weathered_plank_siding';
  return 'WLUV'.includes(c) ? 'decrepit_wallpaper' : 'weathered_planks';
}
// a vertical rectangle on the face of cell (x,y) toward direction d, spanning [s0,s1] along the face (0..1) and [h0,h1] in meters
function wallFace(x, y, d, key, s0 = 0, s1 = 1, h0 = 0, h1 = WH){
  const [dx, dy] = DIRS[d]; const B = buf(key);
  const cx = (x + .5) * TS, cz = (y + .5) * TS, fx = cx + dx * TS / 2, fz = cz + dy * TS / 2;
  const tx = dy, tz = -dx; // tangent so the quad faces outward
  const a0 = (s0 - .5) * TS, a1 = (s1 - .5) * TS;
  const P = (a, h) => [fx + tx * a, h, fz + tz * a];
  const wx = x * TS + y * TS; // uv offset continuity
  const ua = (a0 + (dx !== 0 ? cz : cx)) / 2, ub = (a1 + (dx !== 0 ? cz : cx)) / 2;
  const sgn = (dx + dy) > 0 ? 1 : -1;
  B.quad(P(a0, h0), P(a1, h0), P(a1, h1), P(a0, h1), [dx, 0, dy], [ua * sgn, h0 / 2, ub * sgn, h0 / 2, ub * sgn, h1 / 2, ua * sgn, h1 / 2]);
}
function floorQuad(key, x0, z0, x1, z1, y, down, us = 2){
  const B = buf(key); const n = down ? [0, -1, 0] : [0, 1, 0];
  const uv = [x0 / us, z0 / us, x1 / us, z0 / us, x1 / us, z1 / us, x0 / us, z1 / us];
  if (down) B.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], n, uv); else B.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], n, [x0 / us, z1 / us, x1 / us, z1 / us, x1 / us, z0 / us, x0 / us, z0 / us]);
}
const ROOFS = [ // tile rects + style
  { x0: 12, y0: 2, x1: 30, y1: 18, pitch: 3.2, key: 'dark_wooden_planks' },
  { x0: 2, y0: 19, x1: 9, y1: 24, pitch: 1.6, key: 'dark_wooden_planks' },
  { x0: 32, y0: 2, x1: 45, y1: 10, pitch: 0, key: 'rusty_corrugated_iron' },
  { x0: 30, y0: 5, x1: 32, y1: 8, pitch: 0, key: 'rusty_corrugated_iron' },
  { x0: 32, y0: 12, x1: 45, y1: 19, pitch: 2.4, key: 'dark_wooden_planks' },
  { x0: 57, y0: 21, x1: 64, y1: 26, pitch: 1.8, key: 'dark_wooden_planks' },
  { x0: 78, y0: 4, x1: 94, y1: 13, pitch: 6.4, key: 'dark_wooden_planks', h: CHAPEL_H },
];
function buildWorld(){
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++){
    const c = at(x, y); chunkAt(x, y);
    if (STAIRC.includes(c)) continue; // stair doorways: built with the doors
    if (WALLC.includes(c) && c !== 'T'){
      for (let d = 0; d < 4; d++){ const n = at(x + DIRS[d][0], y + DIRS[d][1]); if (!STAIRC.includes(n) && WALLC.includes(n) && n !== 'T') continue; if (DOORC.includes(n) || STAIRC.includes(n)) continue;
        const outside = isOut(n) || n === 'T'; const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; wallFace(x, y, d, wallMatKey(c, outside), 0, 1, 0, c === 'P' && !(nx > 89 && nx < 93 && ny < 8 && ny > 4) ? CHAPEL_H : WH); }
      continue;
    }
    if (c === 'T'){ floorQuad('brown_mud_leaves_01', x * TS, y * TS, (x + 1) * TS, (y + 1) * TS, 0, false, 3); continue; }
    // floors
    const fl = DOORC.includes(c) ? floorFor(x, y) : c;
    if (c === '~' || c === '%'){ continue; }
    const fk = fl === ',' ? 'brown_mud_leaves_01' : fl === '=' ? 'garage_floor' : fl === '_' ? 'mossy_cobblestone' : fl === '+' ? 'weathered_brown_planks' : y > 33 && x < 24 && !(x > 11 && y > 42) ? 'dirty_carpet' : 'old_wood_floor';
    floorQuad(fk, x * TS, y * TS, (x + 1) * TS, (y + 1) * TS, fl === '+' ? .08 : 0, false, fl === ',' ? 3 : 2);
    const indoor = !isOut(fl) || (DOORC.includes(c) && [0, 1, 2, 3].some(d => { const n = at(x + DIRS[d][0], y + DIRS[d][1]); return FLOORC.includes(n) && !isOut(n); }));
    if (indoor && !isOut(c)){ const ck = fl === '_' ? (y > 32 ? 'mossy_brick' : 'mossy_stone_wall') : fl === '=' ? 'rusty_corrugated_iron' : 'dark_wooden_planks'; floorQuad(ck, x * TS, y * TS, (x + 1) * TS, (y + 1) * TS, x > 78 && x < 93 && y > 4 && y < 12 && !(x > 89 && y < 8) ? CHAPEL_H : WH, true); }
    // water banks
    for (let d = 0; d < 4; d++){ if ('~%'.includes(at(x + DIRS[d][0], y + DIRS[d][1])) && fl !== '+') wallFace(x, y, d, 'brown_mud_leaves_01', 0, 1, -.6, 0); }
  }
  for (let y = -8; y < MH + 8; y++) for (let x = -8; x < MW + 8; x++) if (x < 0 || y < 0 || x >= MW || y >= MH) chunkAt(x, y), floorQuad('brown_mud_leaves_01', x * TS, y * TS, (x + 1) * TS, (y + 1) * TS, 0, false, 3);
  for (const [x, y] of [[78, 8], [89, 6], [89, 10], [89, 8]]){ chunkAt(x, y); for (let d = 0; d < 2; d++) wallFace(x, y, d, x === 78 && d === 1 ? 'wood_peeling_paint_weathered' : 'worn_mossy_plasterwall', 0, 1, WH, CHAPEL_H); } // the wall above the chapel's doors
  trimWorld(X);
  const matFor = k => k === 'brown_mud_leaves_01' ? pbr(k, { color: 0x9a9080 }) : k === 'old_wood_floor' ? pbr(k, { color: 0xb8a890 }) : k === 'decrepit_wallpaper' ? pbr(k, { color: 0xc8c0b0 }) : k === 'dirty_carpet' ? pbr(k, { color: 0x8a6a5c }) : k === 'worn_mossy_plasterwall' ? pbr(k, { color: 0xb0aa9c }) : k === 'mossy_brick' ? pbr(k, { color: 0x8c8880 }) : pbr(k);
  for (const id in bufs){ const [ch, k] = id.split('|'), m = new THREE.Mesh(bufs[id].geo(), matFor(k)); m.receiveShadow = true; m.castShadow = true; statics.add(m); cull(m, ...ch.split(',').map(v => (+v + .5) * CH), CH * .75); }
  // roofs (exterior shells): flat slab + optional gable
  for (const r of ROOFS){
    const w = (r.x1 - r.x0) * TS + .6, d = (r.y1 - r.y0) * TS + .6, cx = (r.x0 + r.x1) / 2 * TS, cz = (r.y0 + r.y1) / 2 * TS;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, .25, d), pbr(r.key, { color: 0x605850 })); slab.position.set(cx, (r.h || WH) + .13, cz); slab.castShadow = slab.receiveShadow = true; statics.add(slab);
    if (r.pitch){ const sh = new THREE.Shape(); sh.moveTo(-d / 2 - .3, 0); sh.lineTo(0, r.pitch); sh.lineTo(d / 2 + .3, 0); sh.lineTo(-d / 2 - .3, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: w + .4, bevelEnabled: false }); g.translate(0, 0, -(w + .4) / 2); g.rotateY(Math.PI / 2);
      const uvs = g.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) / 2, uvs.getY(i) / 2);
      const m = new THREE.Mesh(g, pbr('dark_wooden_planks', { color: 0x4a423a })); m.position.set(cx, (r.h || WH) + .25, cz); m.castShadow = m.receiveShadow = true; statics.add(m); }
  }
  // water
  const wg = new THREE.PlaneGeometry(MW * TS, MH * TS, 1, 1); wg.rotateX(-Math.PI / 2);
  waterMat = new THREE.MeshPhysicalMaterial({ color: 0x07100e, roughness: .08, metalness: 0, normalMap: waterNorm, normalScale: new THREE.Vector2(.35, .35), clearcoat: 1, clearcoatRoughness: .05 });
  waterNorm.repeat.set(MW / 2, MH / 2);
  const water = new THREE.Mesh(wg, waterMat); water.position.set(MW * TS / 2, -.32, MH * TS / 2); water.receiveShadow = true; statics.add(water);
  // far ground
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x0b0a07, roughness: 1 })); fg.rotation.x = -Math.PI / 2; fg.position.set(MW, -1.4, MH); statics.add(fg);
}
let waterMat;
// anything registered here is only drawn while the player is near enough to see it through the fog
const culls = []; function cull(o, x, y, r = 1){ culls.push({ o, x, y, r }); return o; }
let cullT = 0; function stepCull(dt){ cullT -= dt; if (cullT > 0) return; cullT = state === 'play' ? .2 : 0; const [px, py] = state === 'title' || state === 'cine' ? [camera.position.x / TS, camera.position.z / TS] : [player.x, player.y], far = 25; for (const c of culls) c.o.visible = Math.hypot(c.x - px, c.y - py) - c.r < far; }

// ---------------------------------------------------------------- bayou trees
const sky = new THREE.Group(); // stars and moon travel with the eye
function buildTrees(){
  const near = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++){ if (at(x, y) !== 'T') continue; let dmin = 9;
    for (let yy = y - 4; yy <= y + 4; yy++) for (let xx = x - 4; xx <= x + 4; xx++){ const c = at(xx, yy); if (isOut(c) && (xx !== x || yy !== y)) dmin = Math.min(dmin, Math.max(Math.abs(xx - x), Math.abs(yy - y))); }
    if (dmin <= 4) near.push([x, y, dmin]); }
  // also a ring outside the map edges
  for (let x = -3; x < MW + 3; x += 1) for (const y of [-1, -2]) near.push([x, y, 3]);
  for (let y = 0; y < 32; y++) for (const x of [-1, -2, MW, MW + 1]) near.push([x, y, 3]);
  const prof = []; for (let i = 0; i <= 12; i++){ const t = i / 12; const r = t < .12 ? lerp(2.4, 1.15, t / .12) : lerp(1.0, .35, (t - .12) / .88); prof.push(new THREE.Vector2(r, t)); }
  const trunkG = new THREE.LatheGeometry(prof, 9); const tu = trunkG.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * 6);
  const branchG = new THREE.CylinderGeometry(.04, .1, 1, 5); branchG.translate(0, .5, 0);
  const mossG = new THREE.PlaneGeometry(1, 1); mossG.translate(0, -.5, 0);
  const canG = new THREE.IcosahedronGeometry(1, 1);
  const bark = pbr('bark_willow', { color: 0x6a6258 });
  const mossM = new THREE.MeshStandardMaterial({ map: mossTex, alphaTest: .35, side: THREE.DoubleSide, roughness: 1, color: 0x8a9078 });
  const canM = new THREE.MeshStandardMaterial({ color: 0x0c120c, roughness: 1, flatShading: true });
  const T = [], Bm = [], Mo = [], Ca = []; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (const [x, y, dm] of near){
    const n = dm <= 1 ? 1 : (R() < .7 ? 1 : 0); for (let k = 0; k < n; k++){
      const wx = (x + .5 + (R() - .5) * .6) * TS, wz = (y + .5 + (R() - .5) * .6) * TS, rr = .28 + R() * .28, hh = 9 + R() * 8;
      p.set(wx, 0, wz); q.setFromEuler(e.set(0, R() * TAU, (R() - .5) * .06)); s.set(rr, hh, rr); m4.compose(p, q, s); T.push(m4.clone());
      const nb = 3 + (R() * 4 | 0); for (let b = 0; b < nb; b++){ const by = hh * (.45 + R() * .45), ba = R() * TAU, bl = 1.5 + R() * 3; p.set(wx, by, wz); q.setFromEuler(e.set(.9 + R() * .5, ba, 0, 'YXZ')); s.set(1, bl, 1); m4.compose(p, q, s); Bm.push(m4.clone());
        const ex = wx + Math.sin(ba) * Math.sin(1.1) * bl, ez = wz + Math.cos(ba) * Math.sin(1.1) * bl, ey = by + Math.cos(1.1) * bl;
        if (dm <= 3) for (let mm = 0; mm < 3; mm++){ const t = .3 + R() * .7; p.set(lerp(wx, ex, t), lerp(by, ey, t), lerp(wz, ez, t)); q.setFromEuler(e.set(0, R() * TAU, 0)); s.set(.6 + R() * .6, 1.4 + R() * 2.6, 1); m4.compose(p, q, s); Mo.push(m4.clone()); }
        p.set(ex, ey + .3, ez); q.setFromEuler(e.set(R(), R(), R())); const cs = 1 + R() * 1.4; s.set(cs * 1.4, cs * .55, cs * 1.4); m4.compose(p, q, s); Ca.push(m4.clone()); }
    } }
  const inst = (g, m, all, sh) => { const by = {}; for (const mm of all){ const k = Math.floor(mm.elements[12] / TS / CH) + ',' + Math.floor(mm.elements[14] / TS / CH); (by[k] = by[k] || []).push(mm); }
    for (const k in by){ const arr = by[k], im = new THREE.InstancedMesh(g, m, arr.length); arr.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = sh; im.receiveShadow = true; im.computeBoundingSphere(); statics.add(im); cull(im, ...k.split(',').map(v => (+v + .5) * CH), CH * .75); } };
  inst(trunkG, bark, T, true); inst(branchG, bark, Bm, true); inst(mossG, mossM, Mo, true); inst(canG, canM, Ca, true);
  // grass & reeds on mud
  const G = []; const gGeo = new THREE.PlaneGeometry(1, 1); gGeo.translate(0, .5, 0);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++){ const c = at(x, y); if (c !== ',' && c !== 'T') continue; const nearW = DIRS.some(([dx, dy]) => at(x + dx, y + dy) === '~');
    const cnt = (c === 'T' ? 2 : 3) + (nearW ? 5 : 0); for (let k = 0; k < cnt; k++){ p.set((x + R()) * TS, 0, (y + R()) * TS); const big = nearW && R() < .6; q.setFromEuler(e.set(0, R() * Math.PI, 0)); s.set(big ? .9 : .5 + R() * .4, big ? 1.2 + R() * .8 : .3 + R() * .4, 1); m4.compose(p, q, s); G.push(m4.clone()); q.setFromEuler(e.set(0, R() * Math.PI + 1.57, 0)); m4.compose(p, q, s); G.push(m4.clone()); } }
  const gm = new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: .4, side: THREE.DoubleSide, roughness: 1, color: 0x777058 }); inst(gGeo, gm, G, false);
  // stars + moon
  const sp = []; for (let i = 0; i < 900; i++){ const a = R() * TAU, el = .15 + R() * 1.3; sp.push(Math.cos(a) * Math.cos(el) * 120, Math.sin(el) * 120, Math.sin(a) * Math.cos(el) * 120); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(sky); sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9aa4b8, size: .35, fog: false, sizeAttenuation: true })));
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xc8d4ff, fog: false, depthWrite: false })); moon.scale.set(30, 30, 1); moon.position.set(-60, 70, -80); sky.add(moon);
  const moonD = new THREE.Mesh(new THREE.CircleGeometry(3, 24), new THREE.MeshBasicMaterial({ color: 0xdde4f0, fog: false })); moonD.position.copy(moon.position); moonD.lookAt(0, 0, 0); sky.add(moonD);
}

// ===================================================================== LIGHTS
const hemi = new THREE.HemisphereLight(0x34405e, 0x0a0806, .26); scene.add(hemi);
const moonL = new THREE.DirectionalLight(0x9fb4e8, 1.5); 
moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048); Object.assign(moonL.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 220 }); moonL.shadow.bias = -.0008; moonL.shadow.autoUpdate = false;
scene.add(moonL, moonL.target);
const flash = new THREE.SpotLight(0xfff0d8, 40, 36, .52, .85, 1.0); flash.castShadow = true; flash.shadow.mapSize.set(1024, 1024); flash.shadow.camera.near = .2; flash.shadow.camera.far = 32; flash.shadow.bias = -.0004; flash.shadow.normalBias = .02;
const flashRig = new THREE.Object3D(); scene.add(flashRig); flashRig.add(flash); flash.position.set(.22, -.18, 0); flash.target.position.set(0, 0, -6); flashRig.add(flash.target);
const bounce = new THREE.PointLight(0xffe8c8, .9, 5, 2); scene.add(bounce);
const muzzleL = new THREE.PointLight(0xffc070, 0, 12, 2); scene.add(muzzleL);
// the moon's shadow map covers the 100 m around you and is redrawn when you have walked far enough
const moonC = [-999, -999]; function moonFollow(x, z){ sky.position.set(x, 0, z); if (Math.hypot(x - moonC[0], z - moonC[1]) < 22) return; moonC[0] = x; moonC[1] = z; moonL.target.position.set(x, 0, z); moonL.position.set(x - 40, 60, z - 50); moonL.target.updateMatrixWorld(); moonL.shadow.needsUpdate = true; }
// lamps are descriptions; a fixed handful of real lights is handed to whichever are nearest, so the parish can have as many as it likes
const lamps = [], POOL = TOUCH ? 5 : 8, pool = []; for (let i = 0; i < POOL; i++){ const L = new THREE.PointLight(0xffffff, 0, 10, 1.5); scene.add(L); pool.push(L); }
function poolLamps(){ const c = camera.position; for (const L of lamps) L.d = L.I > .001 ? L.pos.distanceTo(c) - (L.near || 0) : 1e9; lamps.sort((a, b) => a.d - b.d); const cut = Math.min(34, lamps[POOL] ? lamps[POOL].d : 34);
  for (let i = 0; i < POOL; i++){ const L = pool[i], S = lamps[i]; if (!S || S.d > cut){ L.intensity = 0; continue; } L.position.copy(S.pos); L.color.copy(S.col); L.distance = S.dist; L.intensity = S.I * clamp((cut - S.d) / 3.5, 0, 1); } }
function addLamp(x, y, h, color, inten, dist, opt = {}){ inten *= .6; const o = { pos: new THREE.Vector3(x * TS, h, y * TS), col: new THREE.Color(color), dist, I: 0, base: inten, flicker: opt.flicker ?? .05, power: !!opt.power, ph: R() * 100 }; lamps.push(o); return o; }

// ===================================================================== MODEL HELPERS
const box3 = new THREE.Box3(), v3 = new THREE.Vector3();
function place(name, x, y, rotDeg = 0, opt = {}){
  const src = MOD[name].scene; const o = opt.skinned ? SkeletonUtils.clone(src) : src.clone(true);
  const g = new THREE.Group(); g.add(o);
  box3.setFromObject(o); const size = box3.getSize(new THREE.Vector3());
  let sc = opt.scale ?? 1; if (opt.h) sc = opt.h / size.y; if (opt.len) sc = opt.len / Math.max(size.x, size.z);
  o.scale.setScalar(sc); box3.setFromObject(o); const c = box3.getCenter(new THREE.Vector3());
  o.position.set(-c.x, -box3.min.y, -c.z); // centered, standing on floor
  g.position.set(x * TS, opt.y ?? 0, y * TS); g.rotation.y = rotDeg * D2R; if (opt.tilt) g.rotation.z = opt.tilt;
  (opt.parent || scene).add(g); if (!opt.parent && opt.cull !== false) cull(g, x, y, 2);
  if (opt.solid !== false && !opt.parent){ g.updateMatrixWorld(true); box3.setFromObject(g); const pad = opt.pad ?? .02; obstacles.push({ x0: box3.min.x / TS - pad, y0: box3.min.z / TS - pad, x1: box3.max.x / TS + pad, y1: box3.max.z / TS + pad, o: g }); }
  if (opt.noShadow) g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  return g;
}

// ===================================================================== DOORS
const doors = {}; const dkey = (x, y) => x + ',' + y;
const OPEN_HALF = .34; // tiles
function buildDoor(x, y, ch){
  const stair = STAIRC.includes(ch), sd = stair ? DIRS.findIndex(([dx, dy]) => FLOORC.includes(at(x + dx, y + dy)) && !isOut(at(x + dx, y + dy))) : -1; // a stair faces the one room it opens on
  const ns = stair ? sd > 1 : WALLC.includes(at(x - 1, y)) || DOORC.includes(at(x - 1, y)); // walls left/right -> passage runs N-S
  const g = new THREE.Group(); g.position.set((x + .5) * TS, 0, (y + .5) * TS); if (stair) g.rotation.y = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][sd]; else if (!ns) g.rotation.y = Math.PI / 2; scene.add(g); cull(g, x + .5, y + .5, 2);
  // which side is outside?
  const sideA = stair ? '.' : ns ? at(x, y - 1) : at(x + 1, y), sideB = stair ? '.' : ns ? at(x, y + 1) : at(x - 1, y);
  if (ch === '5') return buildGate(x, y, g);
  const nbWall = ns ? at(x - 1, y) : at(x, y - 1);
  const mA = pbr(wallMatKey(nbWall === '1' ? '#' : nbWall, isOut(sideA))), mB = pbr(wallMatKey(nbWall, isOut(sideB)));
  const ow = ch === '3' ? 1.86 : 1.25, oh = ch === '3' ? 2.7 : 2.25; const pw = (TS - ow) / 2;
  // pillars and lintel as boxes (face materials: +x,-x,+y,-y,+z,-z) ; local z- faces sideA (north / east)
  const mats = [mA, mA, mA, mA, mB, mA];
  const mkBox = (w, h, px, py) => { const bg = new THREE.BoxGeometry(w, h, TS); const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * h / 2); const m = new THREE.Mesh(bg, mats); m.position.set(px, py, 0); m.castShadow = m.receiveShadow = true; g.add(m); };
  mkBox(pw, WH, -TS / 2 + pw / 2, WH / 2); mkBox(pw, WH, TS / 2 - pw / 2, WH / 2); mkBox(ow, WH - oh, 0, oh + (WH - oh) / 2);
  // painted casing around both faces of the opening, so a doorway reads as a door from either room
  const trimM = pbr('weathered_planks', { color: ch === '3' ? 0x4a4038 : 0x7a6650 }); const tw = .11, td = .05;
  for (const zs of stair ? [-1] : [-1, 1]){ const z = zs * (TS / 2 + td / 2 - .005);
    for (const sx of [-1, 1]){ const m = new THREE.Mesh(new THREE.BoxGeometry(tw, oh + tw, td), trimM); m.position.set(sx * (ow / 2 + tw / 2), (oh + tw) / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(ow + tw * 2 + .06, tw * 1.3, td + .015), trimM); top.position.set(0, oh + tw * .65, z); top.castShadow = top.receiveShadow = true; g.add(top); }
  const d = { x, y, ch, ns, g, open: false, t: 0, target: 0, locked: ch !== 'D', stair, sd };
  if (ch === '3'){
    buildShutter(d, g, ow, oh);
    d.light = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010 })); d.light.position.set(ow / 2 + .15, 2.2, .95); g.add(d.light);
  } else {
    // the door hangs at the face of the doorway it swings toward, so it opens out into the room and stays in view
    const sw = ch === '1' ? -1 : 1, face = TS / 2 - .045; d.sw = sw;
    const hinge = new THREE.Group(); hinge.position.set(-ow / 2, 0, -sw * face); g.add(hinge);
    const dm = pbr('rough_pine_door', { color: ch === '2' ? 0x6a5040 : ch === 'L' ? 0x907060 : ch === '6' ? 0xc8a8a0 : 'QYZ'.includes(ch) ? 0x5a5448 : ch === 'X' ? 0x60564a : 0xb0a090 });
    const pg = new THREE.BoxGeometry(ow - .04, oh - .02, .07); const pm = new THREE.Mesh(pg, [pbr('weathered_planks', { color: 0x504030 }), pbr('weathered_planks', { color: 0x504030 }), pbr('weathered_planks', { color: 0x504030 }), pbr('weathered_planks', { color: 0x504030 }), dm, dm]);
    pm.position.set(ow / 2, oh / 2, 0); pm.castShadow = pm.receiveShadow = true; hinge.add(pm);
    const knobM = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: .9, roughness: .35 });
    for (const zs of [-1, 1]){ const k = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), knobM); k.position.set(ow - .12, 1.0, zs * .06); hinge.add(k); }
    if (ch === '2'){ for (const zs of [-1, 1]){ const em = new THREE.Mesh(new THREE.CircleGeometry(.2, 32), new THREE.MeshStandardMaterial({ map: heronTex, metalness: .8, roughness: .4 })); em.position.set(ow / 2, 1.45, zs * .037); if (zs < 0) em.rotation.y = Math.PI; hinge.add(em); } }
    if (ch === 'L'){ const sgn = new THREE.Mesh(new THREE.PlaneGeometry(.9, .45), new THREE.MeshStandardMaterial({ map: cellarTex, transparent: true, roughness: 1 })); sgn.position.set(ow / 2, 1.6, -.037); sgn.rotation.y = Math.PI; hinge.add(sgn); }
    if (stair) buildStairs(g, ow, 'lUYQ'.includes(ch), mB);
    if (ch === '1') buildChain(d, g, ow, face); // on the outside (local +z = south)
    if (ch === '4'){ const lk = new THREE.Group(); const bm = new THREE.MeshStandardMaterial({ color: 0x9a7a30, metalness: .85, roughness: .4 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(.14, .16, .05), bm); lk.add(body); for (let i = 0; i < 3; i++){ const dl = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .03, 12), new THREE.MeshStandardMaterial({ color: 0x2a2a28, metalness: .7, roughness: .4 })); dl.rotation.z = Math.PI / 2; dl.position.set(-.035 + i * .035, -.02, .03); lk.add(dl); }
      const sh = new THREE.Mesh(new THREE.TorusGeometry(.045, .01, 6, 12, Math.PI), bm); sh.position.y = .08; lk.add(sh); lk.position.set(ow - .1, 1.1, -.08); hinge.add(lk); d.lock = lk; }
    d.panel = hinge; d.kind = 'swing';
  }
  doors[dkey(x, y)] = d;
}
// a steel roller shutter: interlocking slats in side rails, winding up into a box behind the lintel
function buildShutter(d, g, ow, oh){
  const st = pbr('rusted_shutter', { color: 0x8d8a84 }).clone(); st.metalness = .25; st.roughness = .82; st.side = THREE.DoubleSide; const dk = new THREE.MeshStandardMaterial({ color: 0x24211e, metalness: .5, roughness: .7 });
  const n = 24, sh = oh / n, prof = [[0, 0], [.1, .016], [.3, .03], [.5, .034], [.7, .03], [.88, .014], [.94, -.006], [1, 0]], p = [], u = [], ix = []; // one slat's curl, repeated up the curtain
  for (let i = 0; i < n; i++) for (const [t, z] of prof){ const y = (i + t) * sh; for (const sx of [0, 1]){ p.push((sx - .5) * (ow - .05), y, z); u.push(sx * ow / 2.2, y / 2.2); } }
  for (let k = 0; k < n * prof.length - 1; k++){ const o = k * 2; ix.push(o, o + 1, o + 3, o, o + 3, o + 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const cur = new THREE.Mesh(geo, st); cur.castShadow = cur.receiveShadow = true; const bar = new THREE.Mesh(new THREE.BoxGeometry(ow - .04, .09, .07), dk); bar.position.y = .045; bar.castShadow = true;
  for (const zs of [-1, 1]){ const h = new THREE.Mesh(new THREE.TorusGeometry(.07, .012, 6, 14, Math.PI), dk); h.position.set(0, .3, zs * .04); bar.add(h); h.position.y = .12; }
  const pan = new THREE.Group(); pan.position.z = .55; pan.add(cur, bar); g.add(pan); d.panel = pan; d.kind = 'roll'; d.curtain = cur; d.bar = bar; d.oh = oh;
  for (const sx of [-1, 1]){ const rail = new THREE.Mesh(new THREE.BoxGeometry(.07, oh, .13), dk); rail.position.set(sx * (ow / 2 - .03), oh / 2, .55); rail.castShadow = rail.receiveShadow = true; g.add(rail); }
  const box = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, ow, 14), st); box.rotation.z = Math.PI / 2; box.position.set(0, oh - .06, .55); box.castShadow = true; g.add(box);
}
// welded steel links threaded through one another, crossing the front door twice and meeting at a padlock
function linkGeometry(){ const hw = .021, hl = .026; class Oval extends THREE.Curve { getPoint(t, v = new THREE.Vector3()){ const L = 4 * hl + 2 * Math.PI * hw; let s = t * L; // straight, bend, straight, bend
      if (s < 2 * hl) return v.set(-hl + s, hw, 0); s -= 2 * hl; if (s < Math.PI * hw){ const a = Math.PI / 2 - s / hw; return v.set(hl + Math.cos(a) * hw, Math.sin(a) * hw, 0); } s -= Math.PI * hw;
      if (s < 2 * hl) return v.set(hl - s, -hw, 0); s -= 2 * hl; const a = -Math.PI / 2 - s / hw; return v.set(-hl + Math.cos(a) * hw, Math.sin(a) * hw, 0); } }
  return new THREE.TubeGeometry(new Oval(), 28, .0085, 7, true); }
const rustTex = canvasTex(256, 256, (g) => { g.fillStyle = '#5d5751'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++){ const r = 1 + Math.random() ** 3 * 22, x = Math.random() * 256, y = Math.random() * 256; g.fillStyle = ['rgba(96,46,20,.22)', 'rgba(128,66,26,.18)', 'rgba(38,30,26,.22)', 'rgba(140,136,128,.12)'][i & 3]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
function buildChain(d, g, ow, face){
  const steel = new THREE.MeshStandardMaterial({ map: rustTex, metalness: .72, roughness: .5, bumpMap: rustTex, bumpScale: .6 }), brass = new THREE.MeshStandardMaterial({ map: rustTex, color: 0xd8b060, metalness: .7, roughness: .45 }), iron = new THREE.MeshStandardMaterial({ map: rustTex, color: 0x8a8078, metalness: .55, roughness: .7 });
  const chain = new THREE.Group(); chain.position.z = face; const sx = ow / 2 + .16, M = [], pitch = .073, mid = new THREE.Vector3(0, 1.2, .1);
  // each run hangs in a shallow curve from an eye bolt on the jamb to the padlock
  const runs = [[-1, 1.86], [1, 1.82], [-1, .66], [1, .7]].map(([s, y], k) => { const a = new THREE.Vector3(s * sx, y, .085), b = mid.clone().add(new THREE.Vector3(s * .028, k < 2 ? .045 : .02, 0)), c = a.clone().lerp(b, .5); c.y -= k < 2 ? .13 : .2; c.z += .035; return new THREE.QuadraticBezierCurve3(a, c, b); });
  runs.push(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.03, 1.18, .12), new THREE.Vector3(-.075, .96, .15), new THREE.Vector3(-.05, .74, .11))); // a loose tail
  const X = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion(), tw = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  runs.forEach((c, ri) => { const n = Math.round(c.getLength() / pitch); for (let i = 0; i < n; i++){ const t = (i + .5) / n, p = c.getPointAt(t), dir = c.getTangentAt(t); q.setFromUnitVectors(X, dir); tw.setFromAxisAngle(X, (i % 2 ? Math.PI / 2 : 0) + .35 + Math.sin(i * 2.1 + ri) * .2); M.push(new THREE.Matrix4().compose(p, q.clone().multiply(tw), one)); } });
  const im = new THREE.InstancedMesh(linkGeometry(), steel, M.length); M.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; chain.add(im);
  for (const [s, y] of [[-1, 1.86], [1, 1.82], [-1, .66], [1, .7]]){ const pl = new THREE.Mesh(new THREE.BoxGeometry(.1, .15, .012), iron); pl.position.set(s * (sx + .015), y, .052); pl.castShadow = true; chain.add(pl); const ey = new THREE.Mesh(new THREE.TorusGeometry(.026, .009, 8, 16), iron); ey.position.set(s * (sx + .004), y, .08); ey.rotation.y = Math.PI / 2; chain.add(ey);
    for (const b of [-1, 1]){ const bo = new THREE.Mesh(new THREE.CylinderGeometry(.011, .012, .01, 6), iron); bo.rotation.x = Math.PI / 2; bo.position.set(s * (sx + .015), y + b * .055, .062); chain.add(bo); } }
  // the padlock: a bevelled brass body, steel shackle and a keyhole plate
  const lock = new THREE.Group(), sp = new THREE.Shape(), w = .05, h = .05, rr = .016; sp.moveTo(-w + rr, -h); sp.lineTo(w - rr, -h); sp.quadraticCurveTo(w, -h, w, -h + rr); sp.lineTo(w, h - rr); sp.quadraticCurveTo(w, h, w - rr, h); sp.lineTo(-w + rr, h); sp.quadraticCurveTo(-w, h, -w, h - rr); sp.lineTo(-w, -h + rr); sp.quadraticCurveTo(-w, -h, -w + rr, -h);
  const bg = new THREE.ExtrudeGeometry(sp, { depth: .026, bevelEnabled: true, bevelThickness: .005, bevelSize: .005, bevelSegments: 2 }); bg.translate(0, 0, -.013); { const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5 + .5, uv.getY(i) * 5 + .5); } const body = new THREE.Mesh(bg, brass);
  const shk = new THREE.Mesh(new THREE.TorusGeometry(.031, .0085, 8, 18, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8c8a86, metalness: .9, roughness: .35 })); shk.position.y = .078; const legs = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.0085, .0085, .034, 8), shk.material); l.position.set(s * .031, .063, 0); return l; });
  const blk = new THREE.MeshBasicMaterial({ color: 0x050403 }), plate = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .004, 18), iron); plate.rotation.x = Math.PI / 2; plate.position.set(0, -.008, .019); const kh = new THREE.Mesh(new THREE.CircleGeometry(.0055, 12), blk); kh.position.set(0, -.004, .0215); const ks = new THREE.Mesh(new THREE.PlaneGeometry(.0045, .014), blk); ks.position.set(0, -.012, .0215);
  lock.add(body, shk, ...legs, plate, kh, ks); lock.traverse(o => { if (o.isMesh) o.castShadow = true; }); lock.position.set(0, 1.125, .125); lock.rotation.set(.08, .12, -.1); chain.add(lock);
  g.add(chain); d.chain = chain; d.links = { im, rest: M, lock, y0: lock.position.clone(), r0: lock.rotation.clone(), fall: null };
}
function resetChain(d){ const L = d.links; L.fall = null; L.rest.forEach((m, i) => L.im.setMatrixAt(i, m)); L.im.instanceMatrix.needsUpdate = true; L.lock.position.copy(L.y0); L.lock.rotation.copy(L.r0); }
// cut: every link drops, bounces once and comes to rest in a heap on the boards
function dropChain(d){ const L = d.links, p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let seg = null; L.fall = L.rest.map((m, i) => { m.decompose(p, q, s); if (i % 7 === 0) seg = { v: new THREE.Vector3((Math.random() - .5) * .4, -.2, .4 + Math.random() * .5), d: Math.abs(p.x) * .2 + Math.random() * .1 }; /* it comes away in lengths */ return { p: p.clone(), q: q.clone(), v: seg.v.clone().add(new THREE.Vector3((Math.random() - .5) * .12, 0, (Math.random() - .5) * .12)), w: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(5), d: seg.d, f: .012 + Math.random() * .035 }; }); L.lockV = .1; }
const _m = new THREE.Matrix4(), _dq = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
function stepChain(d, dt){ const L = d.links; if (!L || !L.fall) return; let live = 0;
  L.fall.forEach((k, i) => { if (k.done) return; live = 1; k.d -= dt; if (k.d > 0) return; k.v.y -= 9.8 * dt; k.p.addScaledVector(k.v, dt); const a = k.w.length() * dt; if (a > 1e-4) k.q.premultiply(_dq.setFromAxisAngle(v3.copy(k.w).normalize(), a));
    if (k.p.y < k.f){ k.p.y = k.f; if (k.v.y < -1.2){ k.v.y *= -.22; k.v.x *= .6; k.v.z *= .6; k.w.multiplyScalar(.5); } else { k.done = 1; const n = v3.set(0, 0, 1).applyQuaternion(k.q); k.q.premultiply(_dq.setFromUnitVectors(n.clone(), new THREE.Vector3((i % 3 - 1) * .25, n.y < 0 ? -1 : 1, .1).normalize())); } }
    L.im.setMatrixAt(i, _m.compose(k.p, k.q, _one)); }); L.im.instanceMatrix.needsUpdate = true;
  if (L.lock.position.y > .03){ L.lockV += 9.8 * dt; L.lock.position.y = Math.max(.028, L.lock.position.y - L.lockV * dt); L.lock.position.z += dt * .5; L.lock.rotation.x = Math.max(-Math.PI / 2, L.lock.rotation.x - dt * 5); } else { L.lock.rotation.x = -Math.PI / 2; if (!live) L.fall = null; } }
// a flight of steps inside a cellar doorway tile; the room is on local -z, the flight runs toward +z
function buildStairs(g, ow, up, outM){
  const st = pbr('mossy_stone_wall', { color: 0x8a8478 }), wd = pbr('weathered_planks', { color: up ? 0x8a7a62 : 0x6a5c4a }), dark = new THREE.MeshBasicMaterial({ color: 0x010101 });
  const n = 7, run = (TS - .1) / n, rise = .24;
  for (let i = 0; i < n; i++){ const h = up ? (i + 1) * rise : .3, top = up ? h : -(i + 1) * rise * .9; const m = new THREE.Mesh(new THREE.BoxGeometry(ow, h, run + .03), up ? st : wd); m.position.set(0, top - h / 2, -TS / 2 + .1 + (i + .5) * run); m.castShadow = m.receiveShadow = true; g.add(m); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(TS, WH + 2.4), dark); back.position.set(0, WH / 2 - 1.2, TS / 2 - .02); back.rotation.y = Math.PI; g.add(back);
  // the outside face of the tile is solid wall, so the stairwell can't be seen from the yard
  if (!up){ const wg = new THREE.BoxGeometry(TS, WH, .06), uv = wg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * WH / 2); const w = new THREE.Mesh(wg, outM); w.position.set(0, WH / 2, TS / 2 + .02); w.castShadow = w.receiveShadow = true; g.add(w);
    for (const sx of [-1, 1]){ const side = new THREE.Mesh(new THREE.BoxGeometry(.05, 2.2, TS), st); side.position.set(sx * (ow / 2 + .02), -1.1, 0); g.add(side); } }
}
// two leaves of rusted iron between brick posts
function buildGate(x, y, g){ const iron = new THREE.MeshStandardMaterial({ color: 0x2b2622, metalness: .75, roughness: .62 }), d = { x, y, ch: '5', ns: false, g, open: false, t: 0, target: 0, locked: true, kind: 'gate', leaves: [] };
  const bx = (w, h, dp, m, px, py, pz, par = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
  for (const s of [-1, 1]){ bx(.42, 2.3, .42, pbr('mossy_brick', { color: 0x9a9488 }), s * .98, 1.15, 0); bx(.54, .1, .54, pbr('mossy_stone_wall'), s * .98, 2.34, 0); const leaf = new THREE.Group(); leaf.position.set(s * .78, 0, 0); g.add(leaf); d.leaves.push([leaf, s]);
    for (let i = 0; i < 6; i++){ const h = 1.7 + (i / 5) ** 2 * .42, px = -s * (.04 + i * .138), b = bx(.028, h, .028, iron, px, h / 2 + .08, 0, leaf); const tip = new THREE.Mesh(new THREE.ConeGeometry(.03, .12, 5), iron); tip.position.set(px, h + .14, 0); leaf.add(tip); if (i === 3) b.rotation.z = .05 * s; }
    for (const h of [.25, 1.05, 1.62]) bx(.75, .045, .022, iron, -s * .385, h, 0, leaf); }
  const ch = bx(.2, .16, .07, new THREE.MeshStandardMaterial({ color: 0x4a3a28, metalness: .7, roughness: .5 }), 0, 1.05, 0); d.lock = ch; doors[dkey(x, y)] = d; animDoor(d); }
function setDoor(d, open, instant){ d.open = open; d.target = open ? 1 : 0; if (instant){ d.t = d.target; animDoor(d); }  }
function animDoor(d){ if (d.kind === 'gate'){ for (const [l, s] of d.leaves) l.rotation.y = s * d.t * 1.5; return; } if (d.kind === 'roll'){ const k = 1 - d.t * .93; d.curtain.scale.y = k; d.curtain.position.y = d.oh * (1 - k); d.bar.position.y = .045 + d.oh * (1 - k); } else d.panel.rotation.y = d.sw * d.t * 1.62; }

// ===================================================================== ENTITIES / PROPS
let ents = [];
const glintMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2d0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 });
function itemMesh(it, note){
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: .9, roughness: .35 });
  switch (it){
    case 'cutters': place('bolt_cutters_01', 0, 0, 0, { parent: g, h: .62, solid: false }); g.children[0].rotation.x = Math.PI / 2; g.children[0].position.set(0, .016, -.31); return g; // the model stands on its jaws: lay it flat
    case 'pistol': place('pistol', 0, 0, 0, { parent: g, len: .24, solid: false }); g.children[0].rotation.z = Math.PI / 2; g.children[0].position.y = .02; return g;
    case 'shotgun': place('shotgun', 0, 0, 0, { parent: g, len: .82, solid: false }); g.children[0].rotation.z = Math.PI / 2; g.children[0].position.y = .04; return g;
    case 'shells': { const red = new THREE.MeshStandardMaterial({ color: 0x7a1a12, roughness: .6 }), br = new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: .85, roughness: .35 });
      [[0, .014, 0, .2], [.035, .014, .01, .5], [-.036, .014, .012, -.2], [.015, .039, .006, .35]].forEach(([x, y, z, r]) => { const k = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(.0125, .0125, .062, 12), red), c = new THREE.Mesh(new THREE.CylinderGeometry(.0135, .0135, .018, 12), br); c.position.y = -.034; k.add(b, c); k.rotation.set(Math.PI / 2, 0, r); k.position.set(x, y, z); k.traverse(o => o.castShadow = true); g.add(k); }); g.scale.setScalar(1.7); return g; }
    case 'harpoon': place('harpoon', 0, 0, 0, { parent: g, len: .9, solid: false }); g.children[0].rotation.z = Math.PI / 2; g.children[0].position.y = .05; return g;
    case 'flare': place('flaregun', 0, 0, 0, { parent: g, len: .26, solid: false }); g.children[0].rotation.z = Math.PI / 2; g.children[0].position.y = .03; return g;
    case 'bolt1': case 'bolts': { const st = new THREE.MeshStandardMaterial({ color: 0x77706a, metalness: .85, roughness: .4 }); for (let i = 0; i < (it === 'bolts' ? 3 : 1); i++){ const k = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .46, 8), st), t = new THREE.Mesh(new THREE.ConeGeometry(.017, .07, 6), st); b.rotation.x = Math.PI / 2; t.rotation.x = -Math.PI / 2; t.position.z = -.26; k.add(b, t); for (const s of [-1, 1]){ const h = new THREE.Mesh(new THREE.ConeGeometry(.006, .06, 5), st); h.position.set(s * .016, 0, -.21); h.rotation.set(Math.PI / 2, 0, s * -.4); k.add(h); } k.position.set((i - 1) * .035 * (it === 'bolts'), .018 + (i === 1) * .012, i * .02); k.rotation.y = it === 'bolts' ? (i - 1) * .12 : 0; g.add(k); } g.traverse(o => o.castShadow = true); return g; }
    case 'flares': { const or = new THREE.MeshStandardMaterial({ color: 0xa8481a, roughness: .55 }), cap = new THREE.MeshStandardMaterial({ color: 0xa08a50, metalness: .8, roughness: .4 }); for (let i = 0; i < 2; i++){ const k = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .085, 12), or), c = new THREE.Mesh(new THREE.CylinderGeometry(.0185, .0185, .02, 12), cap); c.position.y = -.05; k.add(b, c); k.rotation.set(Math.PI / 2, 0, i * .7 - .2); k.position.set(i * .06 - .03, .019, 0); g.add(k); } g.scale.setScalar(1.5); g.traverse(o => o.castShadow = true); return g; }
    case 'upkey': case 'nurkey': case 'gatekey': case 'cagekey': { const m = it === 'gatekey' || it === 'cagekey' ? new THREE.MeshStandardMaterial({ color: 0x3e3630, metalness: .8, roughness: .55 }) : brass, L = it === 'cagekey' ? 1.5 : 1.1, w = new THREE.Group(); const a = new THREE.Mesh(new THREE.TorusGeometry(.028, .007, 8, 18), m); a.position.x = -.05 * L; const sh = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .11 * L, 8), m); sh.rotation.z = Math.PI / 2; sh.position.x = .02 * L; w.add(a, sh); for (const o of [.045, .062]){ const t = new THREE.Mesh(new THREE.BoxGeometry(.009, .028, .008), m); t.position.set(o * L, -.015, 0); w.add(t); } if (it === 'cagekey') for (const [ww, hh] of [[.016, .05], [.05, .016]]){ const c = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, .008), m); c.position.x = -.05 * L; w.add(c); }
      if (it === 'nurkey'){ const rb = new THREE.Mesh(new THREE.TorusGeometry(.034, .006, 6, 16), new THREE.MeshStandardMaterial({ color: 0x3a5a9a, roughness: .9 })); rb.position.set(-.1, .01, 0); rb.scale.set(1.4, .7, 1); w.add(rb); } w.rotation.x = -Math.PI / 2; w.position.y = .012; w.traverse(c => c.castShadow = true); const o = new THREE.Group(); o.add(w); return o; }
    case 'winch': { const m = new THREE.MeshStandardMaterial({ map: rustTex, metalness: .7, roughness: .6 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .4, 8), m); a.rotation.z = Math.PI / 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .16, 8), pbr('weathered_planks')); b.rotation.x = Math.PI / 2; b.position.set(.2, 0, .08); g.add(a, b); g.traverse(o => { o.castShadow = true; }); const w = new THREE.Group(); g.position.y = .02; w.add(g); return w; }
    case 'ammo': place('ammo_box', 0, 0, 0, { parent: g, len: .28, solid: false }); return g;
    case 'heron': { const r = new THREE.Mesh(new THREE.TorusGeometry(.04, .012, 8, 16), brass); r.position.x = -.06; const sh = new THREE.Mesh(new THREE.BoxGeometry(.13, .016, .016), brass); sh.position.x = .04; const t1 = new THREE.Mesh(new THREE.BoxGeometry(.016, .03, .016), brass); t1.position.set(.09, -.02, 0); const t2 = t1.clone(); t2.position.x = .065;
      g.add(r, sh, t1, t2); g.children.forEach(c => c.rotation.x = Math.PI / 2); g.position.y = .02; const w = new THREE.Group(); w.add(g); g.traverse(c => c.castShadow = true); return w; }
    case 'fuse': { const b = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .12, 16), new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: .5 })); b.rotation.z = Math.PI / 2; const c1 = new THREE.Mesh(new THREE.CylinderGeometry(.033, .033, .025, 16), brass); c1.rotation.z = Math.PI / 2; c1.position.x = .06; const c2 = c1.clone(); c2.position.x = -.06;
      const w = new THREE.Group(); w.add(b, c1, c2); w.position.y = .035; const o = new THREE.Group(); o.add(w); return o; }
    case 'tincture': { const glass = new THREE.MeshPhysicalMaterial({ color: 0x2a6a3a, roughness: .15, transmission: .2, thickness: .2, metalness: 0 });
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, .14, 16), glass); b.position.y = .07; const n = new THREE.Mesh(new THREE.CylinderGeometry(.015, .02, .05, 12), glass); n.position.y = .165; const c = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .025, 10), new THREE.MeshStandardMaterial({ color: 0x6a4a2a })); c.position.y = .2;
      const lb = new THREE.Mesh(new THREE.CylinderGeometry(.046, .046, .05, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8cfb2, roughness: 1 })); lb.position.y = .07; g.add(b, n, c, lb); g.traverse(o => o.castShadow = true); return g; }
    case 'note': { // the very sheet you will read, curling a little off the floor (its code digit left blank)
      const keep = codeDigits; codeDigits = ['', '', '']; const cv = paintNote(note, NOTE_TEXT[note]()[1]); codeDigits = keep; const sm = document.createElement('canvas'); sm.width = 256; sm.height = Math.round(256 * cv.height / cv.width); sm.getContext('2d').drawImage(cv, 0, 0, sm.width, sm.height); const tx = new THREE.CanvasTexture(sm); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const h = .26 * cv.height / cv.width, pg = new THREE.PlaneGeometry(.26, h, 10, 10), P = pg.attributes.position; for (let i = 0; i < P.count; i++){ const u = P.getX(i) / .13, v = P.getY(i) / (h / 2); P.setZ(i, .004 + Math.max(0, u * v) ** 2 * .035 + Math.max(0, -u * .8 - .2) ** 2 * .02 + Math.abs(Math.sin(v * 3.1)) * .004); } pg.computeVertexNormals();
      const p = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: tx, color: 0x4b463d, alphaTest: .5, roughness: 1, side: THREE.DoubleSide })); p.rotation.x = -Math.PI / 2; p.rotation.z = R() * 2; p.castShadow = true; g.add(p); return g; }
    case 'knife': { // worn folding knife (Tripo 3D): blade toward -z, the bolster at the origin where the hand grips
      const o = MOD.knife.scene.clone(true); box3.setFromObject(o); const sz = box3.getSize(new THREE.Vector3()), sc = .3 / sz.z; o.scale.setScalar(sc); box3.setFromObject(o); o.position.sub(box3.getCenter(new THREE.Vector3()));
      o.traverse(m => { if (m.isMesh) m.castShadow = true; }); const k = new THREE.Group(); k.add(o); k.rotation.y = Math.PI; k.position.z = .03; g.add(k); return g; }
  }
  return g;
}
function addUse(id, x, y, r, label, act){ const e = { id, type: 'use', x, y, r, label, act }; ents.push(e); return e; }
function addItem(m, it, extra = {}){
  const x = extra.x ?? m.x + .5, y = extra.y ?? m.y + .5, h = extra.h ?? 0;
  const mesh = itemMesh(it, extra.note); mesh.position.set(x * TS, h, y * TS); mesh.rotation.y = extra.rot ?? R() * TAU; scene.add(mesh);
  const gl = new THREE.Sprite(glintMat.clone()); gl.scale.set(.35, .35, .35); gl.position.set(x * TS, h + .12, y * TS); scene.add(gl);
  const e = { id: m.x * 100 + m.y, type: it === 'note' ? 'note' : 'pick', it, note: extra.note, n: extra.n ?? (it === 'ammo' ? 8 : undefined), x, y, mesh, glint: gl, h };
  ents.push(e); return e;
}
let lantern, eli, cage, cageDoor, fuseLight, rocker, clock, candle;
const rats = [];
function buildProps(){
  // ---------- doors
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++){ const c = at(x, y); if (DOORC.includes(c) || STAIRC.includes(c)) buildDoor(x, y, c); }
  // ---------- lamps (y markers)
  for (const m of mk('y')){ const outdoorLamp = outdoorTile(m.x, m.y);
    if (outdoorLamp){ // porch roof + lamp
      const pr = new THREE.Mesh(new THREE.BoxGeometry(6, .15, 2.2), pbr('dark_wooden_planks', { color: 0x605850 })); pr.position.set((m.x + .5) * TS - 2, 2.75, m.y * TS + 1.1 - .1); pr.castShadow = true; scene.add(pr);
      for (const px of [-4.8, .8]){ const post = new THREE.Mesh(new THREE.BoxGeometry(.14, 2.75, .14), pbr('weathered_planks')); post.position.set((m.x + .5) * TS + px, 1.37, m.y * TS + 2.05); post.castShadow = true; scene.add(post); obstacles.push({ x0: post.position.x / TS - .05, y0: post.position.z / TS - .05, x1: post.position.x / TS + .05, y1: post.position.z / TS + .05 }); }
      place('caged_hanging_light', m.x + .2, m.y + .5, 0, { y: 2.68 - .5, h: .5, solid: false, noShadow: true }); addLamp(m.x + .2, m.y + .5, 2.0, 0xffb060, 14, 11, { flicker: .08 });
    } else { place('caged_hanging_light', m.x + .5, m.y + .5, 0, { y: WH - .55, h: .55, solid: false, noShadow: true }); addLamp(m.x + .5, m.y + .5, WH - .5, 0xffb870, 11, 10, { flicker: .06 }); }
  }
  // garage lights (powered)
  for (const [x, y] of [[35, 4], [41, 4], [38, 7], [31, 6]]){ place('caged_hanging_light', x + .5, y + .5, 0, { y: WH - .55, h: .55, solid: false, noShadow: true }); addLamp(x + .5, y + .5, WH - .65, 0xc8dcff, 13, 11, { power: true, flicker: .03 }); }
  // ---------- saferoom
  const lm = mk1('o'); place('Barrel_01', lm.x + .5, lm.y + .5, 0, { h: .85 });
  lantern = place('Lantern_01', lm.x + .5, lm.y + .5, 30, { y: .85, h: .32, solid: false });
  const homeL = addLamp(lm.x + .5, lm.y + .5, 1.25, 0xff9a40, 9, 9, { flicker: .18 }); homeL.lantern = 1;
  const lg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); lg.scale.set(.6, .6, .6); lg.position.set((lm.x + .5) * TS, 1.0, (lm.y + .5) * TS); scene.add(lg);
  ents.push({ id: 9001, type: 'lantern', x: lm.x + .5, y: lm.y + .5, mesh: lantern });
  [[6.6, 35.4], [60.9, 24.55], [91.75, 5.4]].forEach(([x, y], i) => { if (i === 2){ place('Lantern_01', x - .35, y, 30, { y: .96, h: .32, solid: false }); addLamp(x - .35, y + .1, 1.4, 0xff9a40, 8, 8, { flicker: .18 }); } ents.push({ id: 9003 + i, type: 'lantern', x: i === 2 ? x - .35 : x, y }); });
  place('GothicCabinet_01', 17.3, 4.32, 0, { h: 2.3 });
  place('ArmChair_01', 17.8, 6.9, 210, { h: 1.0 });
  rocker = place('Rockingchair_01', 14.6, 7.3, 60, { h: 1.05 });
  place('wooden_bookshelf_worn', 14.18, 5.2, 90, { h: 2.0 });
  const gm = mk1('g'); place('wooden_crate_01', gm.x + .5, gm.y + .5, 10, { h: .42 });
  // ---------- hall
  clock = place('vintage_grandfather_clock_01', 13.15, 9.6, 90, { h: 2.15 });
  place('drawer_cabinet', 18.6, 10.84, 180, { h: 1.6 });
  place('wooden_bookshelf_worn', 27.4, 10.84, 180, { h: 2.0 });
  // ---------- east wing / study
  place('wooden_bookshelf_worn', 22.4, 3.16, 0, { h: 2.0 }); place('wooden_bookshelf_worn', 27.2, 3.16, 0, { h: 2.0 });
  place('dining_table', 25.5, 5.5, 0, { len: 2.0 }); place('dining_chair_02', 25.5, 6.25, 180, { h: .95 }); place('GothicCabinet_01', 28.82, 4.1, -90, { h: 2.1 });
  // ---------- kitchen
  place('Barrel_01', 13.35, 12.35, 0, { h: .85 }); place('Barrel_01', 13.35, 13.0, 40, { h: .85 }); place('wooden_crate_01', 19.5, 16.6, -90, { h: .4 }); place('wooden_crate_01', 19.5, 16.6, -80, { y: .4, h: .4, solid: false });
  place('dining_table', 17.0, 13.6, 90, { len: 1.6 }); place('dining_chair_02', 16.45, 13.4, 90, { h: .95 }); place('drawer_cabinet', 19.82, 13.0, -90, { h: 1.7 });
  // ---------- dining room
  place('dining_table', 26.5, 13.5, 0, { len: 2.5 });
  place('dining_chair_02', 26.0, 12.92, 0, { h: 1.0 }); place('dining_chair_02', 27.0, 12.92, 0, { h: 1.0 }); place('dining_chair_02', 26.0, 14.08, 180, { h: 1.0 }); place('dining_chair_02', 27.0, 14.08, 180, { h: 1.0 });
  place('dining_chair_02', 25.65, 13.5, 90, { h: 1.0 }); place('dining_chair_02', 27.38, 13.5, -90, { h: 1.0 });
  place('GothicCabinet_01', 28.82, 15.6, -90, { h: 2.2 });
  { // plates of rot + candle
    const pm = new THREE.MeshStandardMaterial({ color: 0xb8b2a2, roughness: .4 }), fm = [0x2a1c0c, 0x3a3a1a, 0x4a0c08, 0x1c1a10].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .35 }));
    const ty = .97; [[26, 13.2], [27, 13.2], [26, 13.8], [27, 13.8], [25.9, 13.5], [27.1, 13.5]].forEach(([x, y], i) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .02, 20), pm); p.position.set(x * TS, ty, y * TS); p.castShadow = p.receiveShadow = true; scene.add(p);
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.07, 1), fm[i % 4]); f.scale.set(1.2, .5, 1); f.position.set(x * TS, ty + .03, y * TS); f.castShadow = true; scene.add(f); });
    const cnd = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .18, 10), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: .6 })); cnd.position.set(26.5 * TS, ty + .09, 13.5 * TS); scene.add(cnd);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); fl.scale.set(.16, .25, 1); fl.position.set(26.5 * TS, ty + .22, 13.5 * TS); scene.add(fl);
    candle = addLamp(26.5, 13.5, ty + .35, 0xff9a50, 3.5, 6, { flicker: .25 });
  }
  // ---------- shed
  { const b = mk1('b'); place('wooden_crate_01', b.x + .5, b.y + .5, 0, { h: .42 }); place('Barrel_01', 3.35, 20.35, 0, { h: .85 }); place('metal_tool_chest', 7.6, 20.4, -90, { h: .65 }); place('rusted_spade_01', 3.1, 23.3, 90, { h: 1.1, tilt: .25, solid: false }); }
  // ---------- cellar
  place('old_bed_frame', 5.3, 3.55, 90, { h: 1.1 }); place('wooden_crate_01', 1.4, 7.4, 90, { h: .42 }); place('Barrel_01', 7.6, 1.4, 0, { h: .85 }); place('Barrel_01', 1.4, 1.35, 0, { h: .85 });
  {addLamp(7.2, 9.5, WH - .3, 0xffc27a, 3.4, 7, { flicker: .06 }); }
  // ---------- garage
  place('covered_car', 41.3, 6.2, 90, { len: 4.2 }); place('metal_tool_chest', 34.2, 3.25, 0, { h: .75 }); place('Barrel_01', 43.5, 8.5, 0, { h: .85 }); place('Barrel_01', 43.6, 7.8, 0, { h: .85 }); place('wooden_crate_01', 34.0, 8.6, 0, { h: .45 }); place('rusted_spade_01', 44.85, 4.0, -90, { h: 1.15, tilt: .2, solid: false });
  { const pb = place('power_box_01', 38.5, 3.0 + .02, 0, { y: 1.15, h: .55, solid: false }); fuseLight = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010 })); fuseLight.position.set(38.5 * TS + .35, 1.55, 3 * TS + .08); scene.add(fuseLight); }
  // ---------- boathouse
  place('wooden_crate_01', 33.5, 13.4, 0, { h: .45 }); place('Barrel_01', 33.4, 17.5, 0, { h: .85 }); place('Barrel_01', 43.6, 13.4, 0, { h: .85 }); place('wooden_crate_01', 43.4, 17.4, 30, { h: .45 });
  { const em = mk1('e'); const cg = new THREE.Group(); const barM = new THREE.MeshStandardMaterial({ color: 0x2a2826, metalness: .8, roughness: .6 }); const S = 1.7;
    for (let i = 0; i <= 8; i++){ for (const side of [0, 1, 2]){ const b = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 2.1, 6), barM); const t = i / 8 * S - S / 2; if (side === 0) b.position.set(t, 1.05, -S / 2); else if (side === 1) b.position.set(-S / 2, 1.05, t); else b.position.set(S / 2, 1.05, t); b.castShadow = true; cg.add(b); } }
    for (const yy of [.02, 2.1]){ const fr = new THREE.Mesh(new THREE.BoxGeometry(S, .05, S), barM); fr.position.y = yy; cg.add(fr); }
    cageDoor = new THREE.Group(); cageDoor.position.set(-S / 2, 0, S / 2); for (let i = 0; i <= 8; i++){ const b = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 2.1, 6), barM); b.position.set(i / 8 * S, 1.05, 0); b.castShadow = true; cageDoor.add(b); } cg.add(cageDoor);
    cg.position.set((em.x + .5) * TS, 0, (em.y + .5) * TS); cg.rotation.y = -Math.PI / 2; scene.add(cg); cage = cg;
    obstacles.push({ x0: em.x + .5 - .45, y0: em.y + .5 - .45, x1: em.x + .5 + .45, y1: em.y + .5 + .45, cage: 1 });
    eli = makeEli(); eli.root.position.set((em.x + .5) * TS, 0, (em.y + .5) * TS); eli.root.rotation.y = -Math.PI / 2; scene.add(eli.root);
    ents.push({ id: 9002, type: 'eli', x: em.x + .5, y: em.y + .5 }); }
  // rowboat at the exit
  { const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, TAU, Math.PI / 2, Math.PI / 2), pbr('weathered_brown_planks', { side: THREE.DoubleSide, color: 0x8a7a68 })); hull.scale.set(.75, .45, 1.9); hull.position.set((exitTile[0] + .5) * TS + 1.25, .05, (exitTile[1] + .5) * TS); hull.castShadow = true; scene.add(hull);
    for (const [dx, dz] of [[-.95, -.95], [.95, -.95], [-.95, .95], [.95, .95]]){ const post = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, 1.6, 8), pbr('weathered_planks', { color: 0x5a4a3a })); post.position.set((38.5) * TS + dx, -.1, 19.5 * TS + dz * 2); post.castShadow = true; scene.add(post); } }
  // ---------- yard
  const q = mk1('q'); place('tree_stump_01', q.x + .5, q.y + .5, 0, { len: 1.3 });
  place('dead_tree_trunk', 18.5, 25.6, 25, { len: 5.5 }); place('dead_tree_trunk_02', 25.2, 21.0, -30, { len: 5.0 }); place('tree_stump_01', 28.5, 27.3, 70, { len: 1.1 }); place('tree_stump_01', 11.5, 23.6, 140, { len: .9 });
  place('dead_tree_trunk', 40.5, 10.7, 5, { len: 4.5 });
  // ---------- items
  for (const m of markers){
    const top = (h) => ({ h });
    switch (m.ch){
      case 'b': addItem(m, 'cutters', { h: .43, rot: 1.35 }); break;
      case 'g': addItem(m, 'shotgun', { h: .44, rot: .5 }); break;
      case 'a': addItem(m, 'ammo', {}); break;
      case 'm': addItem(m, 'tincture', {}); break;
      case 'f': addItem(m, 'fuse', { h: .78 }); break;
      case 'h': addItem(m, 'heron', {}); break;
      case 'q': addItem(m, 'note', { note: 'q', h: .48 }); break;
      case 'r': case 'u': case 'v': case 'w': case 'n': addItem(m, 'note', { note: m.ch }); break;
    }
  }
  addItem({ x: 7, y: 20 }, 'pistol', { x: 7.5, y: 20.4, h: .44, rot: .5 }); // on the shed's tool chest, before the house
  addItem({ x: 17, y: 7 }, 'shells', { n: 4 }); addItem({ x: 1, y: 7 }, 'shells', { x: 1.45, y: 7.4, h: .43, n: 4 }); addItem({ x: 34, y: 8 }, 'shells', { x: 34.05, y: 8.55, h: .46, n: 6 });
  for (const e of ents) if (e.it === 'ammo') e.n = 8;
  // ---------- rats
  for (const [x, y, room] of [[4.5, 7.5, 'c'], [6.5, 1.5, 'c'], [15.5, 15.5, 'k'], [37, 13.6, 'b']]){ const r = place('street_rat', x, y, R() * 360, { len: .26, solid: false }); rats.push({ o: r, x, y, hx: x, hy: y, t: R() * 3, tx: x, ty: y }); }
}

// ===================================================================== CHARACTERS
// Humans are Microsoft Rocketbox avatars (MIT). All three share the Bip01 skeleton, so the clips stored in abel.glb drive every one of them.
const CLIP = {};
const CLIP_SPEED = { walk: .713, shamble: .816, walkslow: .821, walknorm: 1.012, run: 3.452, runfast: 5.839 }; // metres per second of the stripped root motion
const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
const NOISE_GLSL = `float hh3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hh3(i), hh3(i + vec3(1,0,0)), f.x), mix(hh3(i + vec3(0,1,0)), hh3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh3(i + vec3(0,0,1)), hh3(i + vec3(1,0,1)), f.x), mix(hh3(i + vec3(0,1,1)), hh3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
function makeHuman(key, height){
  const root = new THREE.Group(); const m = SkeletonUtils.clone(MOD[key].scene); root.add(m);
  const mixer = new THREE.AnimationMixer(m); const acts = {}; for (const n in CLIP) acts[n] = mixer.clipAction(CLIP[n]);
  acts.idle.play(); mixer.update(0); m.updateMatrixWorld(true);
  box3.setFromObject(m, true); m.scale.multiplyScalar(height / (box3.max.y - box3.min.y)); m.updateMatrixWorld(true); box3.setFromObject(m, true); m.position.y -= box3.min.y;
  const bones = {}, meshes = []; m.traverse(o => { if (o.name.startsWith('Bip01')) bones[o.name] = o; if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; meshes.push(o); } });
  return { root, model: m, mixer, acts, bones, meshes, cur: 'idle', baseY: m.position.y };
}
function playClip(h, name, fade = .35, ts = 1){ const a = h.acts[name]; if (!a) return; a.timeScale = ts; if (h.cur === name) return; const prev = h.acts[h.cur]; a.reset(); a.play(); if (prev) a.crossFadeFrom(prev, fade, false); h.cur = name; }
// add a rotation about a bone's local axis on top of whatever the animation set this frame
function boneAdd(h, name, axis, ang){ const b = h.bones[name]; if (!b || !ang) return; _ax.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0); b.quaternion.multiply(_q.setFromAxisAngle(_ax, ang)); }
function makeEli(){ const h = makeHuman('eli', 1.76); playClip(h, 'crouch', 0); h.mixer.update(.5); return h; }
let stalkerC;
// Tripo-rigged humans (models face +x, the game faces +z); clips: idle, walk, slash, fall and more
function makeRigged(key, height){
  const src = MOD[key], root = new THREE.Group(), m = SkeletonUtils.clone(src.scene), inner = new THREE.Group(); inner.rotation.y = -Math.PI / 2; inner.add(m); root.add(inner);
  const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of src.animations) acts[c.name] = mixer.clipAction(c);
  for (const n of ['fall', 'slash']) if (acts[n]){ acts[n].setLoop(THREE.LoopOnce); acts[n].clampWhenFinished = true; }
  acts.idle.play(); mixer.update(0); root.updateMatrixWorld(true);
  box3.setFromObject(inner, true); inner.scale.setScalar(height / (box3.max.y - box3.min.y)); root.updateMatrixWorld(true); box3.setFromObject(inner, true); inner.position.y = -box3.min.y; root.updateMatrixWorld(true);
  const bones = {}, meshes = []; m.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; meshes.push(o); } });
  const hp = bones.Hip.getWorldPosition(new THREE.Vector3()); root.worldToLocal(hp);
  return { root, model: inner, mixer, acts, bones, meshes, cur: 'idle', baseY: inner.position.y, hip: bones.Hip, hx: hp.x, hz: hp.z };
}
// keep the hips over the spot the body stands on (some clips drift)
function pinHips(R){ R.model.position.x = R.model.position.z = 0; R.root.updateMatrixWorld(true); R.hip.getWorldPosition(v3); R.root.worldToLocal(v3); R.model.position.x = R.hx - v3.x; R.model.position.z = R.hz - v3.z; }
// turn a bone about an axis given in the body's own frame (x = its left, y = up, z = forward), on top of the playing clip
const _qr = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qa = new THREE.Quaternion();
function bodyTurn(R, bone, x, y, z){ const b = R.bones[bone]; if (!b) return; const ang = Math.hypot(x, y, z); if (ang < 1e-4) return;
  R.root.getWorldQuaternion(_qr); b.parent.getWorldQuaternion(_qp); _ax.set(x / ang, y / ang, z / ang).applyQuaternion(_qr).applyQuaternion(_qp.invert()); b.quaternion.premultiply(_qa.setFromAxisAngle(_ax, ang)); }
// Abel has two bodies. For most of the night he could pass for a living man, until you look at how he stands; in the boathouse the Mire finishes the job.
// Both carry a dissolve so one can be eaten away from the feet up while the other stands revealed behind the same ragged line.
const FORMS = {}, dissolve = { man: { uCut: { value: -9 }, uSide: { value: 1 } }, beast: { uCut: { value: 99 }, uSide: { value: -1 } } };
const CUT_GLSL = `varying vec3 vDh; uniform float uCut, uSide;\n` + NOISE_GLSL + `float cutE(){ return vDh.y + vn3(vDh * 6.) * .5 + vn3(vDh * 19.) * .16 - uCut; }\n`;
function dissolving(mt, u){ mt.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = 'varying vec3 vDh;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vDh = (modelMatrix * vec4(transformed, 1.)).xyz;');
  sh.fragmentShader = CUT_GLSL + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float cE = cutE() * uSide; if (cE < 0.) discard; float cW = 1. - smoothstep(0., .22, cE); diffuseColor.rgb *= 1. - cW * .96;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .12, cW);'); }; mt.customProgramCacheKey = () => 'dissolve'; return mt; }
function makeAbel(key, height, look){
  const C = makeRigged(key, height), { root, bones } = C; C.height = height; C.speed = { walk: .33 * height, run: .85 * height }; C.look = look;
  for (const o of C.meshes){ const mt = o.material = o.material.clone(); mt.color.setRGB(...look.color); mt.roughness = look.rough; mt.metalness = 0; mt.metalnessMap = null; dissolving(mt, look.cut); }
  C.eyes = look.eyes ? ['L_Eye', 'R_Eye'].filter(n => bones[n]).map(n => { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xe8f0d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8, fog: false })); e.scale.setScalar(.085); const p = bones[n].getWorldPosition(new THREE.Vector3()); e.position.copy(p); e.position.z += .08; root.add(e); root.updateMatrixWorld(true); bones.Head.attach(e); return e; }) : [];
  if (look.spade){ // gripped near the top of the haft so the blade hangs by his feet
    const hand = bones.R_Hand, sp = MOD.rusted_spade_01.scene.clone(true); box3.setFromObject(sp); const len = box3.max.y - box3.min.y, sc = 1.05 / len, y0 = box3.min.y; sp.scale.setScalar(sc);
    const hw = hand.getWorldPosition(new THREE.Vector3()); sp.rotation.x = .18; sp.position.set(hw.x, hw.y - (y0 + len * .8) * sc, hw.z + .04); sp.traverse(o => { if (o.isMesh) o.castShadow = true; }); root.add(sp); root.updateMatrixWorld(true); hand.attach(sp); C.spade = sp; }
  root.visible = false; scene.add(root); return C;
}
function buildStalker(){
  FORMS.man = makeAbel('stalker_man', 1.95, { color: [.86, .82, .78], rough: .74, cut: dissolve.man, spade: 1, head: 0 });
  FORMS.beast = makeAbel('stalker', 2.62, { color: [.27, .285, .255], rough: .7, cut: dissolve.beast, eyes: 1, head: -.38 });
  stalkerC = FORMS.man;
}
function setForm(f){ stalkerC = FORMS[f]; dissolve.man.uCut.value = -9; dissolve.beast.uCut.value = 99; for (const k in FORMS){ FORMS[k].root.visible = false; FORMS[k].root.scale.setScalar(1); } if (FORMS.man.spade) FORMS.man.spade.visible = true; }
// silt-born: a many-limbed crawler (Tripo 3D) that scuttles until it notices you, sinks into a black puddle and climbs
// back out of it as a tall drowned figure (Tripo 3D, rigged) that lurches after you on its own two feet
const crawlers = [];
const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0x030303, roughness: .12, metalness: .1, clearcoat: 1, clearcoatRoughness: .05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
// The crawling form is walked in its vertex shader: every vertex knows which limb it belongs to (its place in the gait) and how far
// out along that limb it sits, so each arm lifts, reaches forward, plants and drags back in turn.
const LIMBS = [[-.40, -.34, .6], [-.15, -.32, 4.1], [.07, -.34, 0], [.39, -.19, 3.14], [.44, .22, 0], [.09, .31, 2.9], [-.15, .23, 1.2], [-.42, .34, 3.9]]; // x, z of the tip and gait phase
let crawlGeo = null, crawlSrcMat = null;
function crawlGeometry(){
  if (crawlGeo) return crawlGeo; MOD.crawler.scene.updateMatrixWorld(true); let me = null; MOD.crawler.scene.traverse(o => { if (o.isMesh) me = o; }); crawlSrcMat = me.material;
  const g = new THREE.BufferGeometry(), src = me.geometry, P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, n = P.count, nm = new THREE.Matrix3().getNormalMatrix(me.matrixWorld);
  const p = new Float32Array(n * 3), no = new Float32Array(n * 3), uv = new Float32Array(n * 2), limb = new Float32Array(n * 3); let lo = 9; const v = new THREE.Vector3();
  for (let i = 0; i < n; i++){ v.fromBufferAttribute(P, i).applyMatrix4(me.matrixWorld); v.toArray(p, i * 3); lo = Math.min(lo, v.y); const x = v.x - .02, z = v.z + .03, d = Math.hypot(x / .22, z / .19), a = Math.atan2(z, x);
    let ph = 0, bd = 9, lx = 0; for (const [tx, tz, q] of LIMBS){ const da = Math.abs(angDiff(a, Math.atan2(tz + .03, tx - .02))); if (da < bd){ bd = da; ph = q; lx = tx; } }
    const t = clamp((d - 1.02) / .95, 0, 1); limb[i * 3] = ph; limb[i * 3 + 1] = t * t * (3 - 2 * t); limb[i * 3 + 2] = lx;
    v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(no, i * 3); uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
  for (let i = 0; i < n; i++) p[i * 3 + 1] -= lo;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('limb', new THREE.BufferAttribute(limb, 3)); g.setIndex(src.index); return crawlGeo = g;
}
function crawlShader(mt, u){ mt.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
  sh.vertexShader = 'attribute vec3 limb; uniform float uG, uAmp, uT, uLunge;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = uG + limb.x, w = limb.y, body = 1. - w;
    transformed.x += sin(ph) * .1 * w * uAmp;                                             // reach forward, drag back
    transformed.y += max(0., cos(ph)) * .11 * w * uAmp;                                   // lifted only while it reaches
    transformed.z += sign(position.z) * max(0., cos(ph)) * .025 * w * uAmp;
    transformed.y += sin(uT * 2.3 + limb.x * 3.) * .006 * w;                              // restless even when still
    transformed.y += (abs(sin(uG)) * .022 * uAmp + sin(uT * 1.7) * .005) * body;          // the body heaves between steps
    transformed.z += sin(uG) * .016 * uAmp * body;
    float front = w * smoothstep(0., .25, limb.z); transformed.y += front * uLunge * .24; transformed.x += front * uLunge * .1; // front arms rear up to grab
    float maw = smoothstep(.13, .22, position.x) * (1. - smoothstep(.05, .11, abs(position.z + .02))) * body; transformed.z += (position.z + .02) * maw * (sin(uT * 3.1) * .22 + uLunge * .9);`); };
  mt.customProgramCacheKey = () => 'crawl' + mt.type; return mt; }
function makeCrawler(){
  const g = new THREE.Group(), geo = crawlGeometry(); const u = { uG: { value: Math.random() * 6 }, uAmp: { value: 0 }, uT: { value: Math.random() * 9 }, uLunge: { value: 0 } };
  const crawl = new THREE.Group(); g.add(crawl); const cm = new THREE.Mesh(geo, crawlShader(crawlSrcMat.clone(), u)); cm.customDepthMaterial = crawlShader(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), u);
  cm.castShadow = true; cm.receiveShadow = true; cm.frustumCulled = false; cm.rotation.y = -Math.PI / 2; cm.scale.setScalar(1.35); crawl.add(cm);
  const man = makeRigged('silt_risen', 1.9 + Math.random() * .18); g.add(man.root); man.root.visible = false; for (const o of man.meshes){ o.material = o.material.clone(); o.material.color.setRGB(.27, .28, .26); o.material.roughness = .55; o.material.roughnessMap = null; o.material.metalness = 0; o.material.metalnessMap = null; }
  man.acts.walk.time = Math.random() * 2; man.acts.idle.time = Math.random() * 10;
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(.55, 28), puddleMat.clone()); puddle.rotation.x = -Math.PI / 2; puddle.position.y = .012; puddle.visible = false; g.add(puddle);
  scene.add(g); return { g, crawl, u, man, puddle, side: Math.random() < .5 ? 1 : -1, gait: .85 + Math.random() * .3, tripT: 2 + Math.random() * 4, trip: 0 };
}

// ===================================================================== VIEWMODEL
const vAmb = new THREE.AmbientLight(0xffffff, .3); vScene.add(vAmb); const vDir = new THREE.DirectionalLight(0xfff0d8, 1.2); vDir.position.set(-.3, .7, .6); vScene.add(vDir, vCam);
// ===================================================================== GAME STATE
let player, stalker, flags, inv, notesFound, codeDigits, stats, msgs = [], objMsg = '', visited, state = 'title', time = 0;
const NOTE_TEXT = {
  q: () => ["A letter, read so many times it's gone soft", `Nora,

The truck died on the levee road outside Hollowmere. A family called the Grells took me in. Kind folks, I thought. Supper every night at seven, everyone at the table, nobody leaves till Mr. Grell says grace.

He never eats. He just watches us.

There's something in the walls of this house. Black and wet, like river silt. Sometimes I hear it breathing.

If I'm not home by the first, don't come looking.

I mean it.

— Eli

(The postmark is three weeks old.)`],
  r: () => ["Note pinned inside the shed", `I keep the bolt cutters out here now, where Abel can't find them.

Every night he chains the front door from the OUTSIDE so none of us can leave. Says the Mire told him to. Says the river gave him back after the flood, and now it wants a family to keep.

He used to be a gentle man.

If anyone finds this: cut the chain, and DON'T stay for supper.

— Mae Grell`],
  u: () => ["A child's drawing, crayon on butcher paper", `GRACE'S SUPPER RULES

1. Nobody leaves the table.
2. Papa sits at the head.
3. The boathouse is for Papa ONLY.
4. Don't look at the walls when they move.

I saw Papa's boathouse number written on his hand.
The FIRST number is  ${codeDigits[0]}

(A crayon drawing of a tall man standing beside a cage.)`],
  v: () => ["Scrawled on a feed sack, in something dark", `THE MIRE KEEPS WHAT IT LOVES

the new boy is strong. he will sit at our table forever.
the boathouse lock — SECOND turn is ${codeDigits[1]}
must not forget. silt eats the memory.
silt eats the memory.
silt eats the`],
  w: () => ["Greasy note, nailed above the workbench", `Abel changed the boathouse code again. He can't hold numbers in his head anymore, so he hides them round the house like a squirrel.

He scratched the LAST digit into the bench here:  ${codeDigits[2]}

Grace knows the first. God knows where the middle one went.

— M.`],
  l: () => ["Card tacked up in the hall", `House rules for boarders.

MR. PELL — room at the top of the stairs, paid through spring.

He went into the water with the rest, and he came home with the rest. But he won't use the floor any more. Says it's still wet.

Listen for his fingernails. He can't abide a light held on him. If he comes down, HURT him and he'll go back up.

I still leave his supper on top of the wardrobe.

— M.`],
  c: () => ["Folded note, slid under the stair door", `Whoever you are, the stairs are locked for your own good.

The key is where he won't look. Abel can't tell the time any more, not since the river. The only hour he knows is SUPPER.

Set the hall clock to it. Then keep quiet.

— Mae`],
  d: () => ["Mae's diary, the last pages", `We buried Grace at the chapel in March. Nine years old. The water had her two days.

Abel went down under the chapel that night and asked for her back.

Now there is a place laid for her every evening, and every evening it is EMPTY, and he talks to it.

But last night I heard small wet feet on the stairs.

She will not come near the lamp I lit for her. Nothing from the water will.`],
  e: () => ["Clipping from the Hollowmere Register", `LEVEE FAILS; SIX LOST

Among the missing are the pastor of Hollowmere Chapel and his choir, who would not leave the building.

Neighbors say the singing went on for an hour after the water closed over the roof.

Mr. A. Grell, farmer, was found alive after nine days. Asked how, he said that he had been KEPT.`],
  t: () => ["Tolliver's log, water-stained", `Don't shoot unless you got to. The hounds don't care, but them singers in the churchyard come to NOISE. Blind as roots.

The harpoon don't make no noise.

I wound the footbridge up and threw the handle in my old wreck, north of the walk. Whatever is over there can stay over there.

It can't swim. I hope to God it can't swim.`],
  p: () => ["Page torn from the chapel register", `The crypt floods by design. Three sluices hold the river back: one in the yard, one by the altar, one under the bell.

Our founders drowned it on purpose.

There is a thing down there with a pulse. It takes the dead and it sets them walking. While it beats, NOTHING buried in Hollowmere will stay buried.

Three roots feed it. God forgive us, we have been singing to it.`],
  k: () => ["Mae's last note", `I came to drain it and finish this. I only got as far as the vestry.

I can hear them through the door, and it is the loveliest thing. I have caught myself humming.

If you find a woman singing by herself in the dark, that will be me. Don't call my name. I might ANSWER.

The girl has the key to his cage. She only ever wanted him to stop.`],
  n: () => ["Note on the study desk", `Power to the garage has been out since the storm. Main fuse blew.

There's a spare in this room somewhere. The garage gate won't lift without power, and that gate's the only way down to the boathouse.

Abel goes down to the boathouse every night with a plate of food.

We don't have any animals.`],
};
const ITEM_INFO = {
  cutters: ['Bolt Cutters', 'Long-handled, red grips flaking. Strong enough to bite through a chain.'],
  heron: ['Heron Key', 'A heavy brass key. The bow is shaped like a heron with its wings folded. It smells of river water.'],
  fuse: ['Cartridge Fuse', 'A large ceramic cartridge fuse rated for the garage circuit.'],
  pistol: ['Pistol', 'A battered 9mm. It holds ten rounds. Gunfire carries far in a quiet house.'],
  ammo: ['Handgun Ammo', 'Loose 9mm rounds.'],
  shotgun: ['Shotgun', "The Grells' old side-by-side, its cracked stock bound up in twine. Two barrels. Devastating up close, and everything in the house will hear it."],
  shells: ['Shotgun Shells', 'Red paper-hulled buckshot shells, swollen with damp.'],
  tincture: ['Bitterroot Tincture', 'A home-brewed herbal remedy in a green bottle. Restores a good deal of health. Press H to use.'],
  harpoon: ['Harpoon Gun', "Tolliver's gar gun. One barbed bolt at a time, hard enough to go through a door, and it hardly makes a sound. Bolts can be pulled out and used again."],
  bolts: ['Harpoon Bolts', 'Barbed steel, a forearm long. Look for them where they land.'],
  flare: ['Flare Gun', 'A brass flare pistol from the bell room. What it hits goes on burning, and the light holds the Guests still.'],
  flares: ['Flares', 'Fat orange cartridges, still dry in their wax.'],
  upkey: ['Stair Key', 'It was hanging inside the hall clock. It opens the stairs at the back of the hall.'],
  nurkey: ["Grace's Key", 'A small brass key on a blue ribbon, left on a dinner plate.'],
  gatekey: ['Churchyard Key', "Black iron. Eli lifted it off Abel's belt."],
  winch: ['Winch Handle', 'A rusted crank. It fits something down by the water.'],
  cagekey: ['Cage Key', 'The bow is a cross. It is very cold, and slightly wet.'],
  knife: ['Pocket Knife', "Your father's old folding knife. Better than nothing. Barely."],
};

// ===================================================================== COLLISION
function opaque(x, y){ const c = at(x, y); if (WALLC.includes(c)) return true; if (DOORC.includes(c)) return !doors[dkey(x, y)].open; return false; }
const sealed = () => flags.boss && !flags.bossDead; // the Mire has closed the boathouse
function pointBlocked(px, py){
  const x = Math.floor(px), y = Math.floor(py), c = at(x, y);
  if (WALLC.includes(c) || c === '~' || (c === '%' && !flags.bridge) || (x === 38 && y === 18 && sealed())) return true;
  if (DOORC.includes(c)){ const d = doors[dkey(x, y)]; if (!d.open || d.t < .8) return true; const off = d.ns ? px - (x + .5) : py - (y + .5); return Math.abs(off) > (d.ch === '3' ? .45 : d.ch === '5' ? .36 : OPEN_HALF); }
  return false;
}
// what stands in or beside each tile, so a step only has to ask about its own corner of the parish
let obsN = -1; const obsGrid = [], NONE = []; function nearObs(x, y){ if (obsN !== obstacles.length){ obsN = obstacles.length; obsGrid.length = 0; for (const o of obstacles) for (let j = Math.floor(o.y0 - .35); j <= Math.floor(o.y1 + .35); j++) for (let i = Math.floor(o.x0 - .35); i <= Math.floor(o.x1 + .35); i++) (obsGrid[j * MW + i] = obsGrid[j * MW + i] || []).push(o); } return obsGrid[Math.floor(y) * MW + Math.floor(x)] || NONE; }
function canBe(x, y, r, obs){
  if (pointBlocked(x - r, y - r) || pointBlocked(x + r, y - r) || pointBlocked(x - r, y + r) || pointBlocked(x + r, y + r) || pointBlocked(x, y)) return false;
  if (obs) for (const o of nearObs(x, y)){ if ((o.cage && flags.bossDead) || (o.web && flags.heart)) continue; const cx = clamp(x, o.x0, o.x1), cy = clamp(y, o.y0, o.y1); if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return false; }
  return true;
}
function moveEnt(e, dx, dy, r, obs = true){ if (canBe(e.x + dx, e.y, r, obs)) e.x += dx; if (canBe(e.x, e.y + dy, r, obs)) e.y += dy; }
function los(x0, y0, x1, y1){ const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d * 6); for (let i = 1; i < n; i++){ const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (opaque(Math.floor(x), Math.floor(y))) return false; } return true; }
const safeT = new Uint8Array(MW * MH);
{ const lm = mk1('o'); const st = [[lm.x, lm.y], [6, 36], [60, 23], [91, 6]]; while (st.length){ const [x, y] = st.pop(); const i = y * MW + x; if (safeT[i] || WALLC.includes(at(x, y)) || DOORC.includes(at(x, y))) continue; safeT[i] = 1; for (const [dx, dy] of DIRS) st.push([x + dx, y + dy]); }
  for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) if (at(x, y) === 'D' && DIRS.some(([dx, dy]) => safeT[(y + dy) * MW + x + dx] === 1)) safeT[y * MW + x] = 2; }
const isSafe = (x, y) => safeT[Math.floor(y) * MW + Math.floor(x)];

// ===================================================================== AUDIO (procedural)
const AU = { ctx: null };
function audioInit(){
  if (AU.ctx) return; const C = AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
  AU.master = C.createGain(); AU.master.gain.value = .8; const comp = C.createDynamicsCompressor(); AU.master.connect(comp); comp.connect(C.destination); AU.voice = C.createGain(); AU.voice.gain.value = 1.15; AU.voice.connect(comp); loadClips();
  const len = C.sampleRate * 2, nb = AU.nb = C.createBuffer(1, len, C.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const bb = C.createBuffer(1, len, C.sampleRate), bd = bb.getChannelData(0); let last = 0; for (let i = 0; i < len; i++){ last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
  const loop = (buf, filt, f, q, gain) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; const fl = C.createBiquadFilter(); fl.type = filt; fl.frequency.value = f; fl.Q.value = q; const g = C.createGain(); g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(AU.master); s.start(); return { g, fl }; };
  AU.rumble = loop(bb, 'lowpass', 260, .7, .45); AU.bugs = loop(nb, 'bandpass', 4800, 9, 0); AU.wind = loop(nb, 'bandpass', 500, .6, 0);
  const o1 = C.createOscillator(), o2 = C.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 55.6;
  const df = C.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 180; const dg = C.createGain(); dg.gain.value = .03; o1.connect(df); o2.connect(df); df.connect(dg); dg.connect(AU.master); o1.start(); o2.start(); AU.drone = { g: dg, f: df };
  AU.musicT = 0; AU.musicI = 0; AU.beatT = 0; AU.creakT = 3; AU.tickT = 0; AU.frogT = 2;
  // threat score: a detuned low string cluster, a dissonant high tremolo and a pulse that quickens as enemies close in
  const bus = C.createGain(); bus.gain.value = 0; bus.connect(AU.master); const rv = C.createConvolver(); const rl = C.sampleRate * 3, rb = C.createBuffer(2, rl, C.sampleRate);
  for (let ch = 0; ch < 2; ch++){ const d = rb.getChannelData(ch); for (let i = 0; i < rl; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3); } rv.buffer = rb; const rg = C.createGain(); rg.gain.value = .55; rv.connect(rg); rg.connect(AU.master);
  const sf = C.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 300; sf.Q.value = 2; const sg = C.createGain(); sg.gain.value = .0; sf.connect(sg); sg.connect(bus); sg.connect(rv);
  for (const [f, dt] of [[36.7, 0], [73.4, -3], [73.4, 4], [77.8, 2], [110, -5], [116.5, 6]]){ const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; const l = C.createOscillator(), lg = C.createGain(); l.frequency.value = .07 + Math.random() * .1; lg.gain.value = 7; l.connect(lg); lg.connect(o.detune); o.connect(sf); o.start(); l.start(); }
  const tg = C.createGain(); tg.gain.value = 0; const tt = C.createGain(); tt.gain.value = 0; tg.connect(tt); tt.connect(bus); tt.connect(rv);
  for (const f of [1174.7, 1244.5, 1661]){ const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const og = C.createGain(); og.gain.value = f > 1500 ? .4 : 1; o.connect(og); og.connect(tg); o.start(); }
  const trem = C.createOscillator(), trg = C.createGain(); trem.frequency.value = 7; trg.gain.value = .5; trem.connect(trg); trg.connect(tg.gain); trem.start();
  AU.mus = { bus, sf, sg, tt, trem, rv, thr: 0, pulseT: 0, step: 0, braamT: 0 };
}
// one pulse of the chase ostinato: a muffled low pluck plus a ticking upper note
function musPulse(f, v, acc){ const C = AU.ctx, M = AU.mus, t = C.currentTime; const o = C.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 2, t); o.frequency.exponentialRampToValueAtTime(f, t + .05);
  const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 300 + v * 900; const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16 * v * (acc ? 1.5 : 1), t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
  o.connect(fl); fl.connect(g); g.connect(M.bus); g.connect(M.rv); o.start(t); o.stop(t + .55);
  if (acc && v > .5) nz(.6, 'lowpass', 140, 1, .35 * v, 0, .005, 50); }
function musBraam(){ const C = AU.ctx, M = AU.mus, t = C.currentTime; for (const [f, d] of [[36.7, 0], [73.4, 7], [77.8, -6], [55, 3]]){ const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d;
  const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(120, t); fl.frequency.linearRampToValueAtTime(900, t + .25); fl.frequency.exponentialRampToValueAtTime(140, t + 3.5);
  const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .12); g.gain.exponentialRampToValueAtTime(.0001, t + 4); o.connect(fl); fl.connect(g); g.connect(AU.master); g.connect(M.rv); o.start(t); o.stop(t + 4.1); }
  nz(2.5, 'lowpass', 90, 1, .5, 0, .01, 40); }
// how close the danger is, 0..1: the stalker and any awake silt-born nearby
function threatLevel(){ let th = 0;
  if (stalker.state !== 'dormant' && stalker.state !== 'down'){ const d = Math.hypot(stalker.x - player.x, stalker.y - player.y); th = clamp(1.15 - d / 9, 0, 1); if (hunting()) th = Math.max(th, .6 + clamp(1 - d / 6, 0, 1) * .4); else if (stalker.state === 'search' || stalker.state === 'investigate') th = Math.max(th * .9, .3); }
  if (F) for (const f of F.foes){ if (!f.active || f.gone || f.dead) continue; const d = Math.hypot(f.x - player.x, f.y - player.y); if (d > 13) continue; const near = clamp(1 - d / 11, 0, 1); th = Math.max(th, f.kind === 'hound' ? (f.state === 'lurk' ? near * .4 : f.state === 'circle' ? .45 + near * .3 : .9) : f.kind === 'choir' ? (f.state === 'sing' || f.state === 'return' ? near * .5 : .75 + near * .25) : f.kind === 'lodger' ? (f.state === 'roam' || f.state === 'flee' ? near * .4 : f.state === 'stalk' ? .4 + near * .35 : .95) : f.kind === 'guest' ? (f.awake && d < 9 ? (f.moved ? .85 : .4) * clamp(1.3 - d / 9, 0, 1) : 0) : f.closed ? .5 : .55 + near * .4); }
  for (const c of crawlers){ if (!c.active || c.dead) continue; const d = Math.hypot(c.x - player.x, c.y - player.y); if (d > 8) continue; th = Math.max(th, clamp(1 - d / 8, 0, 1) * (c.risen ? .95 : c.aware ? .8 : .45)); }
  return th; }
function nz(dur, type, f, q, gain, pan, att, f2){ const C = AU.ctx; if (!C) return; const t = C.currentTime, s = C.createBufferSource(); s.buffer = AU.nb; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
  const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + (att || .005)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  const p = C.createStereoPanner(); p.pan.value = pan || 0; s.connect(fl); fl.connect(g); g.connect(p); p.connect(AU.master); s.start(t, Math.random()); s.stop(t + dur + .05); }
function tone(f, dur, type, gain, f2, pan, att){ const C = AU.ctx; if (!C) return; const t = C.currentTime, o = C.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + (att || .01)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  const p = C.createStereoPanner(); p.pan.value = pan || 0; o.connect(g); g.connect(p); p.connect(AU.master); o.start(t); o.stop(t + dur + .05); }
const SFX = {
  step(s){ if (s === 'out') nz(.14, 'lowpass', 520, 1, .2); else if (s === '=' || s === '_') nz(.08, 'bandpass', 1400, 1.5, .12); else { nz(.1, 'lowpass', 900, 1, .2); if (Math.random() < .14) SFX.creak(.07); } },
  creak(v){ const C = AU.ctx; if (!C) return; const t = C.currentTime, o = C.createOscillator(); o.type = 'sawtooth'; const base = 140 + Math.random() * 120; o.frequency.setValueAtTime(base, t);
    for (let i = 1; i < 8; i++) o.frequency.linearRampToValueAtTime(base * (1 + (Math.random() - .4) * .35), t + i * .08);
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 12; const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v || .25, t + .08); g.gain.linearRampToValueAtTime(0, t + .65);
    o.connect(f); f.connect(g); g.connect(AU.master); o.start(t); o.stop(t + .7); },
  door(){ SFX.creak(.35); nz(.25, 'lowpass', 400, 1, .3); },
  shotgun(){ if (sample('shotgun', 1.5)){ tone(70, .5, 'sine', .7, 26); return; } nz(.55, 'lowpass', 2600, .6, 1.5, 0, .001, 160); tone(95, .4, 'sine', 1, 28); nz(1.8, 'lowpass', 500, .5, .22, 0, .06); },
  gun(){ if (sample('gun', 1.25)){ tone(120, .16, 'sine', .4, 42); return; } nz(.35, 'lowpass', 4000, .7, 1.1, 0, .001, 300); tone(140, .25, 'sine', .7, 40); nz(1.2, 'lowpass', 700, .5, .12, 0, .05); },
  click(){ tone(1800, .03, 'square', .08); },
  reload(sg){ if (sample(sg ? 'sgreload' : 'reload', .9)) return; tone(900, .04, 'square', .1); setTimeout(() => tone(600, .05, 'square', .12), 500); setTimeout(() => tone(1200, .04, 'square', .1), 1100); },
  swish(){ nz(.18, 'highpass', 1500, 1, .25, 0, .02, 5000); },
  hit(){ nz(.15, 'lowpass', 500, 1, .5); tone(80, .2, 'sine', .4, 50); },
  pick(){ tone(660, .5, 'sine', .12); setTimeout(() => tone(990, .6, 'sine', .1), 90); },
  hurt(){ nz(.3, 'lowpass', 300, 1, .9); tone(70, .4, 'sine', .7, 35); nz(.4, 'bandpass', 900, 3, .25, 0, .02, 400); },
  stinger(){ [196, 207.6, 293.6, 415.3].forEach((f, i) => tone(f, 2.2, i % 2 ? 'sawtooth' : 'sine', .07, f * .97, 0, .05)); nz(1.4, 'bandpass', 1200, 2, .35, 0, .8, 200); },
  heart(v){ tone(55, .14, 'sine', v); setTimeout(() => tone(50, .14, 'sine', v * .8), 170); },
  stomp(v, pan){ nz(.18, 'lowpass', 260, 1, v, pan); tone(50, .15, 'sine', v * .6, 35, pan); },
  gurgle(v, pan){ nz(.5, 'bandpass', 380, 6, v, pan, .05, 180); },
  clank(){ tone(220, .3, 'square', .08, 110); nz(.2, 'bandpass', 2500, 3, .2); },
  slam(){ nz(.5, 'lowpass', 300, .8, 1.2, 0, .002); tone(60, .5, 'sine', .8, 30); },
  growl(v, pan){ nz(1.0, 'bandpass', 160, 4, v, pan, .1, 90); tone(70, .9, 'sawtooth', v * .15, 55, pan, .1); },
  power(){ tone(60, 1.5, 'sawtooth', .1, 120); nz(1.5, 'bandpass', 3000, 8, .05); },
  save(){ [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 1.6, 'sine', .08), i * 160)); },
  arise(pan){ nz(2.2, 'bandpass', 220, 5, .45, pan, .4, 900); nz(1.6, 'lowpass', 300, 1, .35, pan, .8); tone(48, 2.4, 'sawtooth', .05, 72, pan, .6); setTimeout(() => SFX.gurgle(.5, pan), 900); },
  dry(){ if (!sample('dry', .8)) SFX.click(); },
  roar(v, pan){ if (sample('roar', v * 1.1, pan)){ tone(58, 1.8, 'sawtooth', v * .1, 32, pan, .15); return; } nz(2.4, 'bandpass', 210, 2.2, v * .9, pan, .18, 80); nz(1.9, 'lowpass', 900, .8, v * .5, pan, .1, 140); tone(92, 2.1, 'sawtooth', v * .22, 38, pan, .12); tone(61, 2.3, 'square', v * .12, 30, pan, .2); },
  transform(){ if (sample('transform', 1.2)){ tone(41, 6, 'sawtooth', .13, 82, 0, 2); return; } nz(5.5, 'bandpass', 300, 4, .5, 0, 1.4, 1300); tone(41, 6, 'sawtooth', .16, 82, 0, 2); for (let i = 0; i < 12; i++) setTimeout(() => { nz(.09, 'bandpass', 1300 + Math.random() * 1200, 4, .5, 0, .002, 300); SFX.gurgle(.45, 0); }, 500 + i * 390 + Math.random() * 200); },
  deep(){ tone(49, 3.4, 'sine', .3, 36, 0, .8); nz(2.6, 'lowpass', 240, 2, .3, 0, 1, 90); },
  row(){ if (sample('row', .75)) return; nz(.9, 'bandpass', 620, 1.1, .16, 0, .25, 260); nz(.5, 'highpass', 2400, .7, .035, 0, .1); setTimeout(() => SFX.creak(.05), 500); },
  splash(v, pan){ nz(.5, 'lowpass', 1400, .8, v, pan, .01, 300); nz(.9, 'bandpass', 700, 1, v * .5, pan, .08, 200); },
  straw(v, pan){ nz(.22, 'highpass', 2600, .8, v * .35, pan, .02); nz(.3, 'bandpass', 900, 2, v * .3, pan, .03); SFX.creak(v * .12); },
  guest(v, pan){ if (sample('guest', v, pan)) return; nz(.4, 'bandpass', 1700, 5, v * .5, pan, .02, 600); SFX.creak(v * .4); },
  harpoon(){ if (sample('harpoon', 1)) return; nz(.16, 'lowpass', 1900, 1, .7, 0, .002, 300); tone(190, .3, 'triangle', .25, 80); },
  thunk(pan){ nz(.12, 'lowpass', 900, 1, .7, pan, .002, 200); tone(420, .25, 'triangle', .08, 380, pan); },
  flare(){ if (sample('flare', 1.1)) return; nz(.25, 'lowpass', 1800, .8, .9, 0, .002, 300); nz(1.6, 'bandpass', 2600, 1.2, .35, 0, .08, 1100); },
  wheel(){ if (sample('wheel', .9)) return; SFX.creak(.5); tone(170, .9, 'sawtooth', .05, 130, 0, .2); },
  chime(v = 1){ for (const [f, g] of [[392, .12], [784, .05], [1046, .03], [1570, .015]]) tone(f, 2.6, 'sine', g * v, f * .997, 0, .003); },
  bell(v = 1){ if (sample('bell', v)) return; for (const [f, g] of [[110, .25], [221, .16], [262, .12], [329, .08], [440, .08], [662, .04]]) tone(f, 5, 'sine', g * v, f * .996, 0, .004); },
  whisper(v, pan){ if (sample('whisper', v * 1.3, pan)) return; for (let i = 0; i < 5; i++) setTimeout(() => nz(.16, 'bandpass', 2200 + Math.random() * 2600, 3, v * .22, pan, .05), i * 120); },
  lullaby(){ [659, 587, 523, 587, 659, 659, 659, 587, 523, 440].forEach((f, i) => setTimeout(() => { tone(f, 1.3, 'sine', .035, f * .99, .3, .06); tone(f * 2.01, .7, 'sine', .008, 0, .3, .02); }, i * 520)); },
  blow(){ nz(.5, 'bandpass', 700, .7, .35, 0, .12, 300); },
  drag(v, pan){ nz(.6, 'bandpass', 2300, 6, v * .25, pan, .15, 1700); },
  engine(){ tone(44, 5, 'sawtooth', .06, 26, 0, .05); nz(5, 'lowpass', 170, 1, .22, 0, .1, 50); setTimeout(() => { for (let i = 0; i < 5; i++) setTimeout(() => tone(1900, .03, 'square', .02), i * i * 130); }, 5200); },
  squeak(v, pan){ tone(2400 + Math.random() * 800, .08, 'triangle', v, 3200, pan); },
};
// ===================================================================== VOICES & RECORDED SOUND
// Every subtitle with a recording speaks it. One line at a time: story lines wait their turn, taunts are dropped, pickups stay silent if someone is already talking.
const VO = { lines: {}, len: {}, buf: {}, q: [], until: 0, src: [], tok: 0, on: true }; try { VO.on = localStorage.getItem('hm3_v') !== '0'; } catch (e) {}
const VO_READY = fetch('assets/audio/voices.json').then(r => r.ok ? r.json() : null).then(j => { if (j){ VO.lines = j.lines; VO.len = j.len; } }).catch(() => {});
const SMPN = { gun: 3, shotgun: 3, reload: 1, sgreload: 1, dry: 1, roar: 2, transform: 1, row: 2, harpoon: 1, flare: 1, hound: 2, yelp: 1, choir: 2, guest: 1, lodger: 2, skitter: 2, hum: 1, bell: 1, wheel: 1, whisper: 1 };
function foeSound(n, vol, f){ const p = panOf(f.x, f.y); if (sample(n, vol * clamp(1.3 - Math.hypot(f.x - player.x, f.y - player.y) / 14, .15, 1), p)) return; if (n === 'choir'){ for (const k of [440, 466, 587]) tone(k, 1.3, 'sawtooth', .06 * vol, k * 1.5, p, .15); } else if (n === 'yelp') tone(620, .3, 'sawtooth', .1 * vol, 260, p); else if (n === 'hound') SFX.growl(vol, p); else if (n === 'skitter') SFX.drag(vol, p); else SFX.guest(vol, p); }
// the Choir's one long chord, louder and further to one side the nearer you are
function hum(k, p){ if (!AU.ctx) return; if (!AU.hum){ const b = VO.buf['s/hum0']; if (!(b instanceof AudioBuffer)) return; const C = AU.ctx, s = C.createBufferSource(), g = C.createGain(), pn = C.createStereoPanner(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(pn); pn.connect(AU.master); g.connect(AU.mus.rv); s.start(); AU.hum = { g, pn }; } AU.hum.g.gain.setTargetAtTime(k * .7, AU.ctx.currentTime, .25); AU.hum.pn.pan.setTargetAtTime(p || 0, AU.ctx.currentTime, .2); }
function clipBuf(path){ return VO.buf[path] = VO.buf[path] || fetch('assets/audio/' + path + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => AU.ctx.decodeAudioData(b)).then(b => VO.buf[path] = b).catch(() => null); }
async function loadClips(){ for (const n in SMPN) for (let i = 0; i < SMPN[n]; i++) clipBuf('s/' + n + i); await VO_READY; if (!TOUCH) for (const id in VO.len) await clipBuf('v/' + id); }
function playBuf(buf, bus, vol, pan, at = 0, rate = 1){ const C = AU.ctx, s = C.createBufferSource(), g = C.createGain(), p = C.createStereoPanner(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol; p.pan.value = pan || 0; s.connect(g); g.connect(p); p.connect(bus); s.start(C.currentTime + at); return s; }
function sample(name, vol, pan){ if (!AU.ctx) return false; const b = VO.buf['s/' + name + (Math.random() * SMPN[name] | 0)]; if (!(b instanceof AudioBuffer)) return false; playBuf(b, AU.master, vol, pan, 0, .96 + Math.random() * .08); return true; }
const voiceId = text => VO.lines[text.replace(/ \(\d+\)/, '').replace(/ ?\[.*$/, '').trim()];
const talking = () => AU.ctx && AU.ctx.currentTime < VO.until;
function duck(on){ if (AU.ctx) AU.master.gain.setTargetAtTime(on ? .5 : .8, AU.ctx.currentTime, on ? .12 : .5); }
// play clips one after another; Abel is heard from where he stands
async function speak(ids){ const tok = ++VO.tok, C = AU.ctx; VO.until = C.currentTime + ids.reduce((a, i) => a + (VO.len[i] || 0) + .35, 0); const bufs = await Promise.all(ids.map(i => clipBuf('v/' + i))); if (tok !== VO.tok) return; let at = .05; duck(true);
  for (let k = 0; k < ids.length; k++){ if (!bufs[k]) continue; const far = state === 'play' && /^[ab]_/.test(ids[k]), d = far ? Math.hypot(stalker.x - player.x, stalker.y - player.y) : 0; VO.src.push(playBuf(bufs[k], AU.voice, far ? clamp(1.25 - d / 16, .4, 1.1) : 1, far ? panOf(stalker.x, stalker.y) * .7 : 0, at)); at += bufs[k].duration + .35; }
  VO.until = C.currentTime + at; }
function stopVoices(){ VO.tok++; VO.q = []; VO.until = 0; for (const s of VO.src){ try { s.stop(); } catch (e) {} } VO.src = []; duck(false); }
function stepVoices(){ if (!AU.ctx || talking()) return; if (VO.src.length){ VO.src = []; duck(false); } if (VO.q.length) VO.q.shift()(); }
const NOTE_VO = { q: () => ['q1', 'q2'], r: () => ['r1'], n: () => ['n1'], u: () => ['u1', 'u_' + codeDigits[0]], v: () => ['v1', 'v_' + codeDigits[1], 'v2'], w: () => ['w1', 'w_' + codeDigits[2], 'w2'], c: () => ['c1'], l: () => ['l1'], d: () => ['d1'], e: () => ['e1'], t: () => ['t1'], p: () => ['pr1'], k: () => ['k1'] };
const panOf = (x, y) => clamp(Math.sin(Math.atan2(y - player.y, x - player.x) - player.a), -1, 1) * .9;
function audioUpdate(dt){
  if (!AU.ctx) return; const C = AU.ctx, t = C.currentTime, out = outdoorTile(Math.floor(player.x), Math.floor(player.y));
  AU.bugs.g.gain.setTargetAtTime(out ? .05 * (.6 + .4 * Math.sin(time * 9) * Math.sin(time * 1.7)) : 0, t, .3);
  AU.wind.g.gain.setTargetAtTime(out ? .05 : .015, t, 1);
  const M = AU.mus, tgt = state === 'play' ? threatLevel() : state === 'cine' && cine ? cine.threat || 0 : 0; M.thr += (tgt - M.thr) * clamp(dt * (tgt > M.thr ? 1.6 : .35), 0, 1); const threat = M.thr;
  M.bus.gain.setTargetAtTime(clamp(threat * 1.6, 0, 1), t, .4); M.sg.gain.setTargetAtTime(threat * .055, t, .6); M.sf.frequency.setTargetAtTime(160 + threat * threat * 1400, t, .5);
  M.tt.gain.setTargetAtTime(Math.max(0, threat - .35) * .018, t, .5); M.trem.frequency.setTargetAtTime(5 + threat * 8, t, .5);
  if (threat > .18){ M.pulseT -= dt; if (M.pulseT <= 0){ const pat = [73.4, 73.4, 77.8, 73.4, 73.4, 73.4, 87.3, 77.8]; musPulse(pat[M.step % 8], threat, M.step % 4 === 0); M.step++; M.pulseT = 60 / (64 + threat * 96) / 2; } } else M.step = 0;
  M.braamT -= dt; if (tgt > .7 && M.thr < .55 && M.braamT <= 0){ musBraam(); M.braamT = 25; }
  AU.drone.g.gain.setTargetAtTime(.025 + threat * .09, t, .5); AU.drone.f.frequency.setTargetAtTime(160 + threat * 700, t, .5);
  if (threat > .25){ AU.beatT -= dt; if (AU.beatT <= 0){ SFX.heart(.25 + threat * .5); AU.beatT = 1.1 - threat * .65; } }
  AU.creakT -= dt; if (AU.creakT <= 0){ AU.creakT = 5 + Math.random() * 12; if (!out){ Math.random() < .5 ? SFX.creak(.06 + Math.random() * .08) : nz(.4, 'lowpass', 120, 1, .25, Math.random() * 2 - 1); } }
  if (out){ AU.frogT -= dt; if (AU.frogT <= 0){ AU.frogT = .8 + Math.random() * 3; const p = Math.random() * 2 - 1; for (let i = 0; i < 2 + Math.random() * 3; i++) setTimeout(() => tone(140 + Math.random() * 40, .12, 'square', .02, 90, p), i * 160); } }
  const cd = Math.hypot(player.x - 13.15, player.y - 9.6); if (cd < 7){ AU.tickT -= dt; if (AU.tickT <= 0){ AU.tickT = 1; tone(AU.tickI = !AU.tickI ? 2100 : 1700, .04, 'square', .03 * (1 - cd / 7), 0, panOf(13.15, 9.6)); } }
  if (isSafe(player.x, player.y) === 1){ AU.musicT -= dt; if (AU.musicT <= 0){ const notes = [220, 261.6, 329.6, 293.7, 220, 196, 246.9, 261.6]; tone(notes[AU.musicI++ % notes.length], 2.6, 'sine', .045, 0, 0, .2); if (AU.musicI % 4 === 1) tone(110, 4, 'triangle', .03); AU.musicT = .85; } }
}

// ===================================================================== MESSAGES
function say(text, dur){
  const show = t => { msgs.push({ text, t }); if (msgs.length > 3) msgs.shift(); }, id = AU.ctx && VO.on && voiceId(text);
  if (!id || !VO.len[id]) return show(dur || 3.5);
  const go = () => { show(Math.max(dur || 3.5, VO.len[id] + .6)); speak([id]); };
  if (!talking() && !VO.q.length) return go();
  if (!VO.len[id]) return show(dur || 3.5); if (/^(a_chase|a_lost|a_safe|a_hurt|b_boss)/.test(id)) return; if (/^p_/.test(id) || VO.q.length > 2) return show(dur || 3.5); VO.q.push(go); }
const objective = () => tale.objective();
// story beats run on game time, so pausing or reading holds them
let timers = []; const later = (t, f) => timers.push({ t, f });
function runTimers(dt){ for (const k of timers) k.t -= dt; const due = timers.filter(k => k.t <= 0); if (due.length){ timers = timers.filter(k => k.t > 0); due.forEach(k => k.f()); } }
function setObjective(){ const o = objective(); if (o !== objMsg){ objMsg = o; player.objT = 6; } }

// ===================================================================== STALKER AI
const HUNT = ['chase', 'finale', 'boss'], hunting = () => HUNT.includes(stalker.state);
const LINES = {
  chase: ["There you are...", "I can hear you breathin', girl.", "Ain't no use hidin'. This house talks to me.", "Supper's gettin' cold!", "Come sit with the family.", "You come all this way just to run?"],
  lost: ["Rats in the walls again.", "You'll get hungry. They always get hungry.", "Go on and hide. Mire'll find you."],
  boss: ["Sit. DOWN.", "We are all family down there.", "The Mire keeps what it loves!"],
  hurt: ["Hrrk— that stings, little girl.", "Ha! Again!", "Girl, lead don't hurt no river."],
  safe: ["Can't go in there... she won't let me...", "Mae's lamp. MAE'S LAMP. Put it out!"],
};
const pick = a => a[(Math.random() * a.length) | 0];
function bfs(sx, sy, tx, ty, finale){
  if (sx === tx && sy === ty) return null; const N = MW * MH, prev = new Int32Array(N).fill(-1), q = new Int32Array(N); let h = 0, t = 0; const s = sy * MW + sx, goal = ty * MW + tx; if (s < 0 || goal < 0 || s >= N || goal >= N) return null; prev[s] = s; q[t++] = s;
  while (h < t){ const c = q[h++]; if (c === goal) break; const cx = c % MW, cy = (c / MW) | 0;
    for (const [dx, dy] of DIRS){ const nx = cx + dx, ny = cy + dy, ni = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || prev[ni] !== -1) continue;
      const ch = at(nx, ny); if (WALLC.includes(ch) || ch === '~' || ch === '5' || (ch === '%' && !flags.bridge)) continue; if (DOORC.includes(ch) && !doors[dkey(nx, ny)].open && ch !== 'D') continue; if (safeT[ni] && !finale) continue; prev[ni] = c; q[t++] = ni; } }
  if (prev[goal] === -1) return null; let c = goal; while (prev[c] !== s) c = prev[c]; return [c % MW, (c / MW) | 0];
}
function randomRoam(){ for (let k = 0; k < 60; k++){ const x = 13 + (Math.random() * 32) | 0, y = 3 + (Math.random() * 15) | 0; const ch = at(x, y); if (FLOORC.includes(ch) && !isOut(ch) && !safeT[y * MW + x] && bfs(Math.floor(stalker.x), Math.floor(stalker.y), x, y)) return [x + .5, y + .5]; } return [stalker.sx, stalker.sy]; }
function noiseAt(x, y, r){ F.hear(x, y, r); if (['dormant', 'down', 'intro'].includes(stalker.state) || hunting() || stalker.calm > 0) return; if (Math.hypot(stalker.x - x, stalker.y - y) < r){ stalker.state = 'investigate'; stalker.tx = x; stalker.ty = y; stalker.t = 0; } }
// he will not set foot past the iron gate, up the stairs or under the chapel; he does not need to
const beyond = () => player.y > 32 || (player.x > 44.8 && player.y < 32 && at(Math.floor(player.x), Math.floor(player.y)) !== '.') || player.x > 46;
function updateStalker(dt){
  const S = stalker; S.calm = Math.max(0, (S.calm || 0) - dt); stalkerC.root.visible = S.state !== 'dormant' && Math.hypot(S.x - player.x, S.y - player.y) < 26; if (S.state === 'dormant') return; if (S.state === 'boss'){ updateBoss(dt); return; }
  const pd = Math.hypot(player.x - S.x, player.y - S.y), pSafe = isSafe(player.x, player.y) || beyond();
  S.sayT -= dt; S.cool -= dt; S.stag -= dt; let moving = 0;
  const done = () => { const R = stalkerC; R.root.position.set(S.x * TS, 0, S.y * TS); R.root.rotation.y = lerpAng(R.root.rotation.y, Math.PI / 2 - S.a, dt * 8); R.model.position.y = R.baseY;
    const ms = moving * TS; let clip = 'idle', ts = 1;
    if (S.state === 'down') clip = 'fall'; else if (S.state === 'intro') ts = 1.5;
    else if (ms > 1.2){ clip = 'run'; ts = clamp(ms / R.speed.run, .7, 2.1); }
    else if (ms > .12){ clip = 'walk'; ts = clamp(ms / R.speed.walk, .5, 2.4); }
    else if (S.state === 'search' || S.state === 'investigate') ts = .6;
    if (clip === 'idle'){ S.holdT = (S.holdT || 0) - dt; if (S.holdT > 0 && /^(walk|run)/.test(R.cur)){ clip = R.cur; ts = R.acts[clip].timeScale; } } else S.holdT = .3;
    S.strikeT = Math.max(0, (S.strikeT || 0) - dt);
    if (S.wind > 0 || S.strikeT > 0){ // the slash clip raises the spade from 1.3 s, peaks at 1.85 s and comes down at about 2.15 s
      if (R.cur !== 'slash'){ playClip(R, 'slash', .15); R.acts.slash.time = 1.3 + Math.max(0, .55 - S.wind); } }
    else { const was = R.cur; playClip(R, clip, clip === 'fall' ? .25 : .3, ts); if (clip === 'fall' && was !== 'fall') R.acts.fall.time = 1; } // skip the clip's standing start
    R.mixer.update(dt); pinHips(R);
    // his head comes up and turns to keep you in sight; the jaw-heavy skull lolls and twitches as he moves
    if (S.state !== 'down'){ const look = clamp(angDiff(Math.atan2(player.y - S.y, player.x - S.x), S.a), -.9, .9), tw = Math.sin(time * 1.3) > .93 ? Math.sin(time * 47) * .16 : 0;
bodyTurn(R, 'Head', R.look.head ? (R.cur === 'run' ? -.75 : R.cur === 'slash' ? -.5 : R.look.head) + tw : tw * .5 - (R.cur === 'run' ? .25 : 0), -look * .7, Math.sin(time * .8) * (R.look.head ? .16 : .07) + tw); }
    for (const e of R.eyes) e.material.opacity = S.state === 'down' ? 0 : .7 + Math.sin(time * 9) * .1 + (S.state === 'chase' || S.state === 'finale' ? .3 : 0); };
  if (S.state === 'intro'){ S.t -= dt; S.a = Math.atan2(player.y - S.y, player.x - S.x); if (S.t <= 0){ S.state = 'chase'; S.lost = 0; } done(); return; }
  if (S.state === 'down'){ S.t -= dt; if (S.t <= 0){ S.state = 'wander'; S.hp = 0; S.tx = 0; S.calm = 12; SFX.growl(.6, panOf(S.x, S.y)); say("He's getting back up...", 3); } done(); return; }
  const toP = Math.atan2(player.y - S.y, player.x - S.x), facing = Math.abs(angDiff(toP, S.a));
  const range = S.calm > 0 ? 1.6 : player.light ? 6.5 : 3.2;
  const sees = pd < range && (facing < 1.2 || pd < 1.6) && !pSafe && los(S.x, S.y, player.x, player.y);
  if (S.state !== 'finale'){
    if (sees){ if (S.state !== 'chase'){ S.state = 'chase'; SFX.stinger(); if (S.sayT <= 0){ say('Abel: "' + pick(LINES.chase) + '"', 3); S.sayT = 6; } } S.lx = player.x; S.ly = player.y; S.lost = 0; }
    if (S.state === 'chase'){
      S.chT = (S.chT || 0) + dt; if (S.chT > 14 && pd > 1.3){ S.state = 'wander'; S.calm = 20; S.chT = 0; [S.tx, S.ty] = randomRoam(); if (S.sayT <= 0){ say('Abel: "' + pick(LINES.lost) + '"', 3); S.sayT = 8; } } else // he runs out of breath, or interest
      if (pSafe){ S.state = 'wander'; [S.tx, S.ty] = randomRoam(); if (S.sayT <= 0 && pd < 5){ say('Abel: "' + pick(LINES.safe) + '"', 3.5); S.sayT = 8; } }
      else if (!sees){ S.lost += dt; if (S.lost > 3.5){ S.state = 'search'; S.t = 6; S.tx = S.lx; S.ty = S.ly; if (S.sayT <= 0){ say('Abel: "' + pick(LINES.lost) + '"', 3); S.sayT = 8; } } }
      if (S.sayT <= 0 && Math.random() < dt * .08){ say('Abel: "' + pick(LINES.chase) + '"', 3); S.sayT = 9; }
    } else S.chT = Math.max(0, (S.chT || 0) - dt * .5);
  } else { S.lx = player.x; S.ly = player.y; }
  let tx, ty, spd;
  switch (S.state){
    case 'chase': tx = sees ? player.x : S.lx; ty = sees ? player.y : S.ly; spd = 1.15; break;
    case 'finale': tx = player.x; ty = player.y; spd = 1.65; break;
    case 'search': tx = S.tx; ty = S.ty; spd = .85; S.t -= dt; if (Math.hypot(tx - S.x, ty - S.y) < .4){ const r = randomRoam(); S.tx = r[0]; S.ty = r[1]; } if (S.t <= 0) S.state = 'wander'; break;
    case 'investigate': tx = S.tx; ty = S.ty; spd = 1.05; if (Math.hypot(tx - S.x, ty - S.y) < .5){ S.t += dt; if (S.t > 2.5){ S.state = 'wander'; const r = randomRoam(); S.tx = r[0]; S.ty = r[1]; } } break;
    default: if (!S.tx || Math.hypot(S.tx - S.x, S.ty - S.y) < .4){ const r = randomRoam(); S.tx = r[0]; S.ty = r[1]; } tx = S.tx; ty = S.ty; spd = .62;
  }
  if (S.stag > 0) spd *= .2;
  if (S.wind > 0){ S.wind -= dt; S.a = toP; if (S.wind <= 0){ S.strikeT = .38; if (pd < .9 && !pSafe){ hurtPlayer(25); SFX.hit(); S.cool = 3; } else S.cool = 1.8; } done(); return; }
  if ((S.state === 'chase' || S.state === 'finale') && pd < .62 && S.cool <= 0 && !pSafe){ S.wind = .55; SFX.growl(.5, panOf(S.x, S.y)); done(); return; }
  let mx = tx, my = ty;
  if (!((S.state === 'chase' || S.state === 'finale') && pd < 2 && los(S.x, S.y, tx, ty))){
    S.rep -= dt; if (S.rep <= 0 || !S.path){ S.path = bfs(Math.floor(S.x), Math.floor(S.y), Math.floor(tx), Math.floor(ty), S.state === 'finale'); S.rep = .3; }
    if (S.path){ const [nx, ny] = S.path; const dd = doors[dkey(nx, ny)]; if (dd && !dd.open){ S.door += dt; spd = 0; if (S.door > .7){ openDoor(dd, true); S.door = 0; S.path = null; } } else { mx = nx + .5; my = ny + .5; } } else if (Math.hypot(tx - S.x, ty - S.y) > .8) spd = 0;
  }
  const dx = mx - S.x, dy = my - S.y, d = Math.hypot(dx, dy);
  if (d > .03 && spd > 0){ const st = Math.min(d, spd * dt); S.a = Math.atan2(dy, dx); const ox = S.x, oy = S.y; moveEnt(S, dx / d * st, dy / d * st, .2, false); const moved = Math.hypot(S.x - ox, S.y - oy); moving = moved / dt;
    S.step += moved; if (S.step > .42){ S.step = 0; const v = clamp(1 - pd / 9, 0, 1); if (v > 0) SFX.stomp(.15 + v * .6, panOf(S.x, S.y)); } }
  done();
}
const DOWN_TIME = 70; // seconds he stays on his knees once you put him down
function lerpAng(a, b, t){ return a + angDiff(b, a) * clamp(t, 0, 1); }
function hitStalker(dmg, burn){
  if (stalker.state === 'boss'){ hitBoss(dmg, burn); return; }
  const S = stalker; S.hp += dmg; if (!burn) S.stag = .45; if (S.state !== 'chase' && S.state !== 'finale'){ S.state = 'chase'; S.lx = player.x; S.ly = player.y; }
  if (S.sayT <= 0 && !burn && Math.random() < .5){ say('Abel: "' + pick(LINES.hurt) + '"', 2.5); S.sayT = 5; }
  if (S.hp >= 6){ S.state = 'down'; S.t = DOWN_TIME; S.wind = 0; SFX.growl(.8, panOf(S.x, S.y)); say("He drops to his knees. It won't last.", 3); }
}

// ===================================================================== THE BOATHOUSE: ABEL'S LAST SHAPE
// The arena is the boathouse floor (tiles 33-43 x 13-17). Roots seal both ways out until he is dead.
const BOSS_HP = 80, ARENA = { x0: 33.4, y0: 13.4, x1: 43.6, y1: 17.6 };
const siltM = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: .18, metalness: .05, clearcoat: 1, clearcoatRoughness: .08 });
const roots = []; let rootK = 0, coil = null, bossPool = null; const tossed = {};
function growTube(pts, r0, seg = 40){ // a tapering root that can be drawn out along its length
  const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, r0, 7, false), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i <= seg; i++){ const t = i / seg, o = c.getPointAt(t), k = (1 - t * .82) * (.8 + .3 * Math.sin(t * 23 + r0 * 900)); for (let j = 0; j <= 7; j++){ const n = i * 8 + j; v.fromBufferAttribute(P, n).sub(o).multiplyScalar(k).add(o); P.setXYZ(n, v.x, v.y, v.z); } }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, siltM); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.n = g.index.count; return m; }
const drawn = (m, k) => { const n = Math.floor(m.userData.n * clamp(k, 0, 1) / 42) * 42; m.geometry.setDrawRange(0, n); m.visible = n > 210; };
function buildBoss(){
  const rr = rng(77), wall = (cx, z, w) => { for (let i = 0; i < 26; i++){ const side = i % 4, a = new THREE.Vector3(), b = new THREE.Vector3(); const u = () => (rr() - .5) * w, h = () => rr() * 2.7; // up from the floor, down from the lintel, in from both jambs
      if (side === 0){ a.set(u(), -.05, 0); b.set(u(), 2.2 + rr(), 0); } else if (side === 1){ a.set(u(), 2.95, 0); b.set(u(), .1 + rr(), 0); } else { const s = side === 2 ? -1 : 1; a.set(s * w / 2, h(), 0); b.set(-s * w * .45, h(), 0); }
      const pts = [a]; for (let k = 1; k < 5; k++) pts.push(a.clone().lerp(b, k / 5).add(new THREE.Vector3((rr() - .5) * .5, (rr() - .5) * .5, (rr() - .5) * .34))); pts.push(b); const m = growTube(pts, .035 + rr() * .06); m.position.set(cx * TS, 0, z * TS); m.userData.d = rr() * .4; scene.add(m); roots.push(m); drawn(m, 0); } };
  wall(38.5, 18.12, 2.1); wall(38.5, 12.96, 1.5);
  coil = new THREE.Group(); for (let i = 0; i < 16; i++){ const pts = [], a0 = i / 16 * TAU + rr(), tw = (i % 2 ? 1 : -1) * (2.2 + rr() * 2.4), top = 1.1 + rr() * 1.35; for (let k = 0; k <= 9; k++){ const t = k / 9, r = lerp(.95, .24 + rr() * .1, Math.min(1, t * 1.7)); pts.push(new THREE.Vector3(Math.cos(a0 + tw * t) * r, t * top - .05, Math.sin(a0 + tw * t) * r)); } const m = growTube(pts, .028 + rr() * .03, 54); m.userData.d = rr() * .35; coil.add(m); drawn(m, 0); } coil.visible = false; scene.add(coil);
  bossPool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), puddleMat.clone()); bossPool.rotation.x = -Math.PI / 2; bossPool.position.y = .02; bossPool.visible = false; scene.add(bossPool);
  // what the Grells kept down here; plus what Eli can find for you if you run dry
  addItem({ x: 33, y: 15 }, 'flares', { x: 33.45, y: 15.3, n: 2 }); addItem({ x: 41, y: 13 }, 'bolts', { x: 40.6, y: 13.4, n: 3 });  addItem({ x: 33, y: 13 }, 'shells', { x: 33.5, y: 13.42, h: .46, n: 6 }); addItem({ x: 43, y: 17 }, 'ammo', { x: 43.38, y: 17.35, h: .46 }); addItem({ x: 34, y: 17 }, 'tincture', { x: 34.4, y: 17.35 });
  tossed.e = addItem({ x: 40, y: 15 }, 'shells', { x: 40.5, y: 15.3, n: 4 }); tossed.e.id = 9100;
}
function resetBoss(){ rootK = 0; roots.forEach(m => drawn(m, 0)); if (coil) coil.visible = false; if (bossPool) bossPool.visible = false; if (tossed.e){ tossed.e.dead = 2; tossed.e.mesh.visible = tossed.e.glint.visible = false; } tossed.t = 0; $('boss').classList.remove('on'); }
function stepRoots(dt){ const want = sealed() || (cine && cine.seal) ? 1 : 0; if (rootK === want) return; rootK = want > rootK ? Math.min(1, rootK + dt / 1.6) : Math.max(0, rootK - dt / 2.6); const e = rootK * rootK * (3 - 2 * rootK); roots.forEach(m => drawn(m, (e * 1.4 - m.userData.d))); }
// `again`: straight into the fight from a checkpoint, without the scene
function beginBoss(again){
  setForm('beast'); flags.boss = 1; flags.freed = true; timers = []; const S = stalker; Object.assign(S, { state: 'boss', mode: 'stalk', x: 38.5, y: 14.2, a: Math.PI / 4, hp: 0, bhp: BOSS_HP, t: 0, wind: 0, strikeT: 0, cool: 1.4, chargeCd: 2.6, callT: 0, calls: 0, flinch: 0, hurtAcc: 0, vx: 0, vy: 0, sayT: 4 });
  setDoor(doors[dkey(38, 12)], false, true); if (again){ rootK = .999; } eli.walking = 0; eli.root.visible = true; eli.root.position.set(41.5 * TS, 0, 14.5 * TS); playClip(eli, 'crouch', .4); if (cageDoor) cageDoor.rotation.y = -1.6;
  Object.assign(player, { x: 41.2, y: 16.3, pitch: 0, vx: 0, vy: 0 }); player.a = Math.atan2(S.y - player.y, S.x - player.x); player.hp = Math.max(player.hp, 80); player.light = true; for (const c of crawlers) if (!c.dead){ c.active = false; c.g.visible = false; }
  if (player.weapon === 'knife') player.weapon = inv.shotgun && (player.sg || inv.shells) ? 'shotgun' : inv.pistol && (player.mag || inv.ammo) ? 'pistol' : inv.harpoon ? 'harpoon' : 'knife';
  $('boss').classList.add('on'); setObjective(); if (!again){ saveGame(); }
  later(again ? 1 : .6, () => say('Eli: "Nora! That ain\'t Abel anymore!"', 3));
}
function hitBoss(dmg, burn){ const S = stalker; if (S.mode === 'dying') return; if (burn){ S.bhp = Math.max(1, S.bhp - dmg); return; } const k = S.mode === 'stun' ? 1.6 : 1; S.bhp -= dmg * k; S.hurtAcc += dmg; S.hitT = .25; SFX.gurgle(.5, panOf(S.x, S.y));
  if (S.bhp <= 0){ S.mode = 'dying'; S.t = 0; S.last = S.called = 0; S.burn = 0; S.wind = S.strikeT = 0; $('boss').classList.remove('on'); SFX.roar(.8, panOf(S.x, S.y)); cam.shake = 1; for (const c of crawlers) if (c.active && !c.dead){ c.dead = 1; c.dt = 1; } return; }
  if (S.hurtAcc >= 7 && S.mode === 'stalk'){ S.hurtAcc = 0; S.flinch = .55; S.wind = 0; }
}
function callSilt(at = [[34.6, 14.2], [42.8, 13.8], [34.8, 16.8], [42.6, 17], [38.4, 17.2]], max = 2){ const pts = at.filter(([x, y]) => Math.hypot(x - player.x, y - player.y) > 1.5).sort(() => Math.random() - .5); let n = 0;
  for (const c of crawlers){ if (n >= max || n >= pts.length) break; if (c.active && !c.dead) continue; const [x, y] = pts[n++]; Object.assign(c, { x, y, hx: x, hy: y, dead: 0, hp: 3, cool: 1, stag: 0, aware: 1, lunge: 0, active: true, called: 1 }); resetCrawlerForm(c); c.g.visible = true; c.g.position.set(x * TS, 0, y * TS); }
}
function updateBoss(dt){
  const S = stalker, R = stalkerC, dx = player.x - S.x, dy = player.y - S.y, pd = Math.hypot(dx, dy), toP = Math.atan2(dy, dx), rage = S.bhp < BOSS_HP * .4;
  S.cool -= dt; S.chargeCd -= dt; S.flinch -= dt; S.t += dt; S.sayT -= dt; S.hitT = Math.max(0, (S.hitT || 0) - dt); let moving = 0, clip = 'idle', ts = 1, head = -.38, spine = 0;
  const go = (vx, vy, sp) => { const ox = S.x, oy = S.y; moveEnt(S, vx * sp * dt, vy * sp * dt, .3, true); let m = Math.hypot(S.x - ox, S.y - oy); if (m < sp * dt * .35){ const s = (S.side = S.side || 1); moveEnt(S, -vy * s * sp * dt, vx * s * sp * dt, .3, true); if (Math.hypot(S.x - ox, S.y - oy) < sp * dt * .3) S.side = -s; } S.x = clamp(S.x, ARENA.x0, ARENA.x1); S.y = clamp(S.y, ARENA.y0, ARENA.y1); S.step += m; if (S.step > .5){ S.step = 0; SFX.stomp(clamp(1.1 - pd / 8, .15, .9), panOf(S.x, S.y)); cam.shake = Math.max(cam.shake, clamp(.35 - pd * .08, 0, .3)); } return m / dt; };
  if (S.mode === 'stalk'){
    S.a = lerpAng(S.a, toP, dt * 6);
    if (S.flinch > 0){ clip = 'idle'; spine = -.5; }
    else if (S.wind > 0){ S.wind -= dt; if (S.wind <= 0){ S.strikeT = .4; S.cool = rage ? .8 : 1.2; SFX.swish(); if (pd < 1.12 && Math.abs(angDiff(toP, S.a)) < 1.1){ hurtPlayer(19); SFX.hit(); } } }
    else if (S.strikeT > 0) S.strikeT -= dt;
    else if (S.calls < 2 && (S.callT -= dt) <= 0 && S.bhp < BOSS_HP * (S.calls ? .32 : .66)){ S.calls++; S.callT = 9; S.mode = 'call'; S.t = 0; SFX.roar(1, panOf(S.x, S.y)); say(S.calls === 1 ? 'Abel: "Children! Come to supper!"' : 'Abel: "The river don\'t let go!"', 3); }
    else if (pd < .95 && S.cool <= 0){ S.wind = rage ? .5 : .65; S.wind0 = S.wind; SFX.growl(.6, panOf(S.x, S.y)); }
    else if (pd > 1.55 && S.chargeCd <= 0 && los(S.x, S.y, player.x, player.y)){ S.mode = 'roar'; S.t = 0; SFX.roar(.9, panOf(S.x, S.y)); }
    else if (pd > .75) moving = go(Math.cos(toP), Math.sin(toP), rage ? 1.42 : 1.15);
    if (S.sayT <= 0){ S.sayT = 11 + Math.random() * 6; say('Abel: "' + pick(LINES.boss) + '"', 3); }
  } else if (S.mode === 'roar'){ if (S.t < .62){ S.a = lerpAng(S.a, toP, dt * 9); S.ca = toP; } /* he has picked his line: get off it */ head = -.95; spine = -.35 + Math.sin(time * 40) * .03; if (S.t > 1.05){ S.mode = 'charge'; S.t = 0; } }
  else if (S.mode === 'charge'){ S.a = S.ca; const ox = S.x, oy = S.y, sp = 3.4; moveEnt(S, Math.cos(S.ca) * sp * dt, Math.sin(S.ca) * sp * dt, .3, true); const m = Math.hypot(S.x - ox, S.y - oy); moving = m / dt; S.step += m; if (S.step > .6){ S.step = 0; SFX.stomp(.8, panOf(S.x, S.y)); }
    if (pd < .6 && !S.struck){ S.struck = 1; hurtPlayer(26); SFX.hit(); const k = .5; moveEnt(player, Math.cos(S.ca) * k, Math.sin(S.ca) * k, .17); S.mode = 'stalk'; S.cool = 1.6; S.chargeCd = 4.5; }
    else if (moving < sp * .55 && S.t > .08){ S.mode = 'stun'; S.t = 0; SFX.slam(); cam.shake = 1; for (let i = 0; i < 3; i++) burst(S.x + Math.cos(S.ca) * .35, 1 + i * .4, S.y + Math.sin(S.ca) * .35, 0x3a2a1a); } // he hits the wall: now is the time
    else if (S.t > 3){ S.mode = 'stalk'; S.cool = .8; S.chargeCd = 4; } if (S.mode !== 'charge') S.struck = 0; }
  else if (S.mode === 'stun'){ spine = .75 + Math.sin(time * 3) * .06; head = .5; if (S.t > 2.4){ S.mode = 'stalk'; S.chargeCd = rage ? 2.8 : 4.2; S.cool = .5; } }
  else if (S.mode === 'call'){ head = -1.05; spine = -.45 + Math.sin(time * 44) * .04; cam.shake = Math.max(cam.shake, .25); if (S.t > .7 && !S.called){ S.called = 1; callSilt(); } if (S.t > 1.7){ S.mode = 'stalk'; S.called = 0; } }
  else if (S.mode === 'dying'){ clip = 'fall'; const gh = tale.ghost; if (S.t > 3.4 && !S.called){ S.called = 1; gh.put(clamp(S.x + (player.x > S.x ? -.7 : .7), 33.6, 43.4), clamp(S.y + .2, 13.4, 17.4), 0, 0); SFX.lullaby(); } if (S.called){ gh.a = Math.atan2(S.y - gh.y, S.x - gh.x); gh.k = smooth(3.6, 4.6, S.t) * (1 - smooth(10.2, 11.2, S.t)); gh.step(dt, 'idle', .7, 0, .1); }
    const k = clamp((S.t - 7) / 3.4, 0, 1); dissolve.beast.uCut.value = S.t < 7 ? 99 : lerp(2.4, -.6, k); bossPool.visible = true; bossPool.position.set(S.x * TS, .02, S.y * TS); bossPool.scale.setScalar(S.t < 10.2 ? clamp(S.t / 5, .01, 1.15) : Math.max(.01, 1.15 - (S.t - 10.2) * .9));
    if (!S.last && S.t > 1.2){ S.last = 1; say('Abel: "Mae...? Is supper... done?"', 4); } if (S.last === 1 && S.t > 5.2){ S.last = 2; say('Grace: "Come on, Papa. It\'s late."', 3.5); } if (S.t > 11.4){ gh.off(); bossDefeated(); } }
  if (S.state !== 'boss') return;
  // pose
  const ms = moving * TS; if (clip !== 'fall'){ if (S.wind > 0 || S.strikeT > 0) clip = 'slash'; else if (S.mode === 'charge' || ms > 2.3){ clip = 'run'; ts = clamp(ms / R.speed.run, .8, 2.6); } else if (ms > .12){ clip = 'walk'; ts = clamp(ms / R.speed.walk, .7, 2.6); } }
  if (clip === 'slash'){ if (R.cur !== 'slash'){ playClip(R, 'slash', .15); R.acts.slash.time = 1.3; } } else { const was = R.cur; playClip(R, clip, .25, ts); if (clip === 'fall' && was !== 'fall') R.acts.fall.time = 1; }
  R.root.position.set(S.x * TS, 0, S.y * TS); R.root.rotation.y = lerpAng(R.root.rotation.y, Math.PI / 2 - S.a, dt * 9); R.model.position.y = R.baseY; R.mixer.update(dt); pinHips(R);
  if (clip !== 'fall'){ const look = clamp(angDiff(toP, S.a), -.9, .9), tw = Math.sin(time * 1.7) > .9 ? Math.sin(time * 51) * .18 : 0; bodyTurn(R, 'Spine01', spine + S.hitT * -1.2, 0, Math.sin(time * 1.1) * .06); bodyTurn(R, 'Head', (R.cur === 'run' ? -.75 : head) + tw, -look * .7, tw);
    if (S.mode === 'roar' || S.mode === 'call') for (const [b, s] of [['L_Upperarm', 1], ['R_Upperarm', -1]]) bodyTurn(R, b, -.5, 0, s * .8); }
  for (const e of R.eyes) e.material.opacity = S.mode === 'dying' ? Math.max(0, 1 - S.t / 2) : S.mode === 'stun' ? .25 : 1; const bar = $('boss').querySelector('i'); bar.style.width = clamp(S.bhp / BOSS_HP, 0, 1) * 100 + '%';
  // run dry and Eli finds you something
  const dry = !inv.shotgun || !(player.sg + (inv.shells || 0) + player.mag + (inv.ammo || 0) + player.hb + (inv.bolts || 0) + player.fl + (inv.flares || 0)); if (dry && S.mode !== 'dying' && tossed.e.dead){ tossed.t = (tossed.t || 0) + dt; if (tossed.t > 2.5){ tossed.t = 0; tossed.e.dead = 0; tossed.e.mesh.visible = tossed.e.glint.visible = true; if (!inv.shotgun){ inv.shotgun = 1; } say('Eli: "Nora! Shells! By the cage!"', 3); } } else tossed.t = 0;
}
function bossDefeated(){ flags.bossDead = 1; setDoor(doors[dkey(38, 12)], true); stalker.state = 'dormant'; for (const k in FORMS) FORMS[k].root.visible = false; bossPool.visible = false; setObjective();
  say('Eli: "He\'s gone. Nora... he\'s really gone."', 3); later(3.2, () => say('Nora: "The boat. Go!"', 2.5)); later(2.4, () => { eli.walking = 1; playClip(eli, 'run', .5, .7); eli.path = [[40.3, 14.6], [39.5, 15.5], [38.5, 17], [38.5, 19.2], [38.5, 21.0]]; }); saveGame(); lakeReady(); }

// ===================================================================== CUTSCENES
// a scene is { len, step(t, dt), end() }; the world keeps moving, the player does not
let cine = null, cineFade = 0;
const smooth = (a, b, t) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
function startCine(c){ stopVoices(); cine = c; c.t = 0; cineFade = 1; msgs = []; for (const k in keys) keys[k] = false; setState('cine'); if (c.begin) c.begin(); }
function endCine(){ const c = cine; if (!c) return; cine = null; mainPass.scene = scene; mainPass.camera = camera; camera.fov = 72; camera.far = 140; camera.updateProjectionMatrix(); msgs = []; stopVoices(); c.end(); }
function stepCine(dt){ const c = cine; if (!c) return; time += dt; c.t += dt; cineFade = Math.max(0, cineFade - dt * 1.4); cam.shake = Math.max(0, cam.shake - dt * 1.6); cam.muzzle = cam.hurt = 0;
  msgs.forEach(m => m.t -= dt); msgs = msgs.filter(m => m.t > 0); c.step(c.t, dt); cam.fade = Math.max(cineFade, smooth(c.len - .9, c.len, c.t)); audioUpdate(dt); stepVoices(); subtitles(); stepRoots(dt); if (c.t >= c.len) endCine(); }
// x and y in tiles, h in metres
function shot(x, y, h, lx, ly, lh, fov = 50, shake = cam.shake){ const s = shake * .05; camera.position.set(x * TS + (Math.random() - .5) * s, h + (Math.random() - .5) * s, y * TS + (Math.random() - .5) * s); camera.up.set(0, 1, 0); camera.lookAt(lx * TS, lh, ly * TS); if (camera.fov !== fov){ camera.fov = fov; camera.updateProjectionMatrix(); } }
function cue(c, id, at, f){ c.done = c.done || {}; if (c.t >= at && !c.done[id]){ c.done[id] = 1; f(); } }

// Nora's light finds him in the doorway, and the Mire comes up through the boards to finish what it started
function transformScene(){
  const man = FORMS.man, beast = FORMS.beast, X = 38.5, Y = 14.55, NX = 41.4, NY = 16.2; let mx = 11.4;
  return { len: 21.5, threat: .35, seal: 0,
    begin(){ setForm('man'); stalker.state = 'cine'; Object.assign(player, { x: NX, y: NY, light: true, a: Math.atan2(13.5 - NY, X - NX), pitch: 0 }); setDoor(doors[dkey(38, 12)], true, true); for (const c of crawlers) if (!c.dead){ c.active = false; c.g.visible = false; } playClip(man, 'walk', 0, 1.3); SFX.slam(); cam.shake = .8; },
    step(t, dt){ const c = this;
      // ---- performance
      const walk = t < 4.1; mx = walk ? lerp(11.5, Y, clamp((t - .2) / 3.9, 0, 1)) : Y; man.root.visible = t < 13.2; man.root.position.set(X * TS, 0, mx * TS); man.root.rotation.y = lerpAng(man.root.rotation.y, t < 4.1 ? 0 : t < 8.6 ? .55 : .3, t < .1 ? 1 : dt * 3); man.model.position.y = man.baseY;
      if (t > 4.1) playClip(man, 'idle', .5, t > 8 ? 2.4 : 1); if (t > 8.2 && c.kneel === undefined) c.kneel = 0;
      const jerk = smooth(7.6, 9.4, t) * (1 - smooth(13, 13.4, t)); man.mixer.update(dt); pinHips(man); bodyTurn(man, 'Spine01', -.55 * jerk + Math.sin(time * 37) * .05 * jerk, Math.sin(time * 23) * .08 * jerk, Math.sin(time * 29) * .07 * jerk); bodyTurn(man, 'Head', t < 7.6 ? -.1 : -.95 * jerk + Math.sin(time * 43) * .12 * jerk, t < 7.6 ? -.25 : 0, Math.sin(time * 1.1) * .08 + Math.sin(time * 31) * .1 * jerk);
      for (const [b, s] of [['L_Upperarm', 1], ['R_Upperarm', -1]]) bodyTurn(man, b, -.25 * jerk, 0, s * .75 * jerk);
      man.root.scale.set(1 + smooth(10, 13, t) * .1 + Math.sin(time * 19) * .02 * jerk, 1 + smooth(10, 13, t) * .16, 1 + smooth(10, 13, t) * .1); if (man.spade && t > 9.2) man.spade.visible = false;
      // the line of ruin climbs him; behind it is the other thing
      const cut = lerp(-.7, 3.6, smooth(10.2, 13.6, t)); dissolve.man.uCut.value = t < 10.2 ? -9 : cut; dissolve.beast.uCut.value = t < 13.9 ? cut : 99; beast.root.visible = t > 10.2; beast.root.position.copy(man.root.position); const rot = Math.atan2(player.x - X, player.y - Y); beast.root.rotation.y = lerpAng(beast.root.rotation.y, t < 14.2 ? .3 : rot, t < 10.3 ? 1 : dt * 3); beast.model.position.y = beast.baseY; beast.root.scale.setScalar(lerp(.82, 1, smooth(12.6, 14.8, t)));
      const roar = smooth(15, 15.7, t) * (1 - smooth(18.6, 19.6, t)), crouch = 1 - smooth(13.6, 15.4, t); beast.mixer.update(dt * (t < 13.5 ? .3 : 1)); pinHips(beast); bodyTurn(beast, 'Spine01', crouch * .7 - roar * .5 + Math.sin(time * 41) * .035 * roar, 0, Math.sin(time * 7) * .05); bodyTurn(beast, 'Head', crouch * .55 - .3 - roar * .55 + Math.sin(time * 47) * .05 * roar, 0, Math.sin(time * 33) * .06 * roar); for (const [b, s] of [['L_Upperarm', 1], ['R_Upperarm', -1]]) bodyTurn(beast, b, -.45 * roar, 0, s * .95 * roar);
      for (const e of beast.eyes) e.material.opacity = smooth(14.3, 14.9, t) * 1;
      // silt
      bossPool.visible = t > 6.4; bossPool.position.set(X * TS, .02, Y * TS); bossPool.scale.setScalar(Math.max(.01, smooth(6.4, 10, t) * 1.25 * (1 - smooth(14.5, 17, t) * .6))); coil.visible = t > 7.4 && t < 17; coil.position.set(X * TS, 0, Y * TS); const g = smooth(7.4, 11, t) * 1.4 - smooth(13.7, 16.2, t) * 1.8; coil.children.forEach((m, i) => { drawn(m, g - m.userData.d); m.rotation.y = Math.sin(time * 1.3 + i) * .08 + t * .12 * (i % 2 ? 1 : -1); }); coil.scale.setScalar(1 + Math.sin(time * 11) * .012);
      if (t > 10 && t < 14 && Math.random() < dt * 9) burst(X + (Math.random() - .5) * .3, .4 + Math.random() * 1.9, Y + (Math.random() - .5) * .3, 0x040404);
      // ---- cues
      cue(c, 'a', 1.1, () => say('Abel: "NOBODY. LEAVES. THE TABLE!"', 3.2)); cue(c, 'b', 4.6, () => say('Abel: "Mire... I gave you everything. Give me... what you promised."', 4.4)); cue(c, 'p', 6.4, () => SFX.arise(0)); cue(c, 'c', 8.4, () => { SFX.transform(); c.threat = .75; }); cue(c, 'd', 10.4, () => { cam.shake = .5; }); cue(c, 'e', 11.4, () => say('Eli: "Nora... what\'s happening to him?"', 2.6)); cue(c, 'f', 15, () => { SFX.roar(1.3, 0); cam.shake = 1.6; c.threat = 1; }); cue(c, 'g', 16.2, () => { c.seal = 1; SFX.arise(.2); setDoor(doors[dkey(38, 12)], false, false); SFX.slam(); });
      if (roar > .5) cam.shake = Math.max(cam.shake, .8);
      // ---- cameras
      if (t < 4.1) shot(lerp(38.95, 38.8, t / 4), lerp(17.1, 16.75, t / 4), .75, X, lerp(12.8, 14.2, t / 4), 1.45, 46);
      else if (t < 7.7){ const k = smooth(4.1, 7.7, t); shot(lerp(39.35, 39.0, k), lerp(15.5, 15.25, k), lerp(1.55, 1.6, k), X, Y, lerp(1.7, 1.78, k), 34); }
      else if (t < 9.6){ const k = smooth(7.7, 9.6, t); shot(37.2, 15.7, .32, X, Y, lerp(.35, 1.15, k), 48); }
      else if (t < 14){ const a = lerp(.95, 2.05, smooth(9.6, 14, t)), r = lerp(1.75, 1.5, smooth(9.6, 14, t)); shot(X + Math.cos(a) * r, Y + Math.sin(a) * r, lerp(1.0, 1.35, smooth(9.6, 14, t)), X, Y, lerp(1.05, 1.5, smooth(9.6, 14, t)), 46); }
      else if (t < 18.4) { const k = smooth(14, 17, t); shot(lerp(39.35, 39.95, k), lerp(15.95, 16.35, k), lerp(.55, .42, k), X, Y, lerp(1.45, 1.62, k), 54); }
      else { const k = smooth(18.4, 21.4, t); shot(NX, NY, 1.62, X, lerp(Y, Y - .1, k), 1.7, lerp(60, 72, k)); }
      // ---- light: the torch in Nora's hand, and something cold in the water
      flashRig.position.set(NX * TS, 1.45, NY * TS); v3.set(X * TS, t < 4.1 ? 1.3 : 1.35, lerp(mx, Y, .5) * TS); flashRig.lookAt(v3); flashRig.rotateY(Math.PI); qRig.copy(flashRig.quaternion); flash.intensity = (t > 9.6 && t < 14 && Math.random() < .16 ? 6 : 34) * (.8 + .2 * smooth(0, 1, t)); bounce.position.set((X + .9) * TS, .5, (Y + 1.1) * TS); bounce.color.set(0x9fc0b0); bounce.intensity = 2.2 + 3.4 * jerk * (.7 + .3 * Math.sin(time * 27)) + smooth(13, 14, t) * 2 + roar * 2.5; muzzleL.intensity = 0; updateLamps(dt); },
    end(){ bounce.color.set(0xffe8c8); bossPool.visible = false; coil.visible = false; setState('play'); beginBoss(false); cam.fade = .6; }
  };
}
// the way out: a set of its own (js/lake.js), so the shore, the water and the coming light can be exactly what they need to be
let lake = null;
function lakeReady(){ if (!lake) lake = buildLake({ THREE, pbr, glowTex, mossTex, waterNorm, rng, makeHuman, playClip, boneAdd, MOD, SkeletonUtils }); return lake; }
function rowScene(){
  const L = lakeReady();
  return { len: L.len, threat: 0, begin(){ mainPass.scene = L.scene; mainPass.camera = camera; camera.far = 900; camera.updateProjectionMatrix(); setForm('beast'); L.attachWatcher(FORMS.beast); SFX.creak(.2); },
    step(t, dt){ L.step(t, dt, camera); L.cues.forEach(([id, at, kind, a, b]) => cue(this, id, at, () => kind === 'say' ? say(a, b) : SFX[a] && SFX[a](b))); }, end(){ scene.add(FORMS.beast.root); FORMS.beast.root.visible = false; stalker.state = 'dormant'; endScreen(); } };
}

// ===================================================================== PLAYER
const keys = {};
let sens = 1; try { sens = +(localStorage.getItem('hm3_s') || 1); } catch (e) {}
function hurtPlayer(d){ if (state !== 'play' || cheat.god) return; player.hp -= d; cam.hurt = 1; cam.shake = .8; SFX.hurt(); if (player.hp <= 0){ player.hp = 0; die(); } }
function openDoor(d, byStalker){ if (d.open) return; setDoor(d, true); flags.door[d.ch === 'D' ? dkey(d.x, d.y) : d.ch] = 1; (flags.opened = flags.opened || []).push([d.x, d.y]);
  if (byStalker){ const v = clamp(1 - Math.hypot(d.x - player.x, d.y - player.y) / 9, 0, 1); if (v > 0) SFX.creak(.15 + v * .3); } else { SFX.door(); noiseAt(d.x, d.y, 5); }
  if ('315'.includes(d.ch)) moonL.shadow.needsUpdate = true; }
function facingTile(){ const x = Math.floor(player.x + Math.cos(player.a) * .62), y = Math.floor(player.y + Math.sin(player.a) * .62); return [x, y, at(x, y)]; }
function facingEnt(){ let best = null, bd = 9; for (const e of ents){ if (e.dead) continue; const d = Math.hypot(e.x - player.x, e.y - player.y); if (d > (e.r || (e.type === 'eli' ? 1.3 : .85)) || (e.type === 'use' && !e.label())) continue; const a = angDiff(Math.atan2(e.y - player.y, e.x - player.x), player.a); if (Math.abs(a) > (e.type === 'use' ? .75 : .6)) continue; if (e.type === 'eli' && flags.freed) continue; if (d < bd){ bd = d; best = e; } } return best; }
function computePrompt(){
  const e = facingEnt();
  if (e){ if (e.type === 'note') return 'Read'; if (e.type === 'pick') return 'Take ' + ITEM_INFO[e.it][0]; if (e.type === 'lantern') return 'Rest by the lantern (save)'; if (e.type === 'use') return e.label(); if (e.type === 'eli') return !flags.door['4'] ? '' : inv.cagekey ? 'Unlock the cage' : 'Talk to Eli'; }
  const [x, y, ch] = facingTile(); const d = doors[dkey(x, y)];
  if (STAIRC.includes(ch)) return stairSide(d) ? tale.stairLock(ch) ? 'Examine' : { L: 'Go down to the cellar', l: 'Go up to the house', U: flags.up ? 'Go upstairs' : 'Unlock the stairs', V: 'Go down to the hall', X: 'Go down into the crypt', Y: 'Go up to the chapel', Z: 'Follow the drain', Q: 'Follow the drain' }[ch] : '';
  if (d && d.open) return ''; if (ch === '5') return inv.gatekey ? 'Unlock the iron gate' : 'Examine'; if (ch === '6') return inv.nurkey ? "Unlock Grace's room" : 'Examine';
  if (ch === 'D') return 'Open'; if (ch === '1') return flags.jammed ? 'Examine' : inv.cutters ? 'Cut the chain' : 'Examine'; if (ch === '2') return inv.heron ? 'Use Heron Key' : 'Examine';
  if (ch === '3') return 'Raise the gate'; if (ch === '4') return sealed() ? 'Examine' : flags.door['4'] ? '' : 'Try the lock'; if (ch === 'J') return flags.power ? '' : inv.fuse ? 'Insert fuse' : 'Examine';
  return '';
}
const stairSide = d => (player.x - d.x - .5) * DIRS[d.sd][0] + (player.y - d.y - .5) * DIRS[d.sd][1] > 0;
function removeEnt(e){ e.dead = 2; if (e.mesh) e.mesh.visible = false; if (e.glint) e.glint.visible = false; (flags.removed = flags.removed || []).push(e.id); }
function interact(){
  const e = facingEnt();
  if (e){ if (e.type !== 'eli') hands.reach(); if (e.type === 'use'){ e.act(); setObjective(); return; }
    if (e.type === 'note'){ openNote(e.note); if (!notesFound.includes(e.note)) notesFound.push(e.note); removeEnt(e); SFX.pick(); setObjective(); return; }
    if (e.type === 'pick'){ if (AMMO.includes(e.it)) inv[e.it] = (inv[e.it] || 0) + e.n; else if (e.it === 'harpoon'){ inv.harpoon = 1; player.hb = 1; player.weapon = 'harpoon'; inv.bolts = (inv.bolts || 0) + 2; say('Harpoon gun acquired. Quiet, and it hits like a truck. ' + (TOUCH ? '' : '[4] to equip.'), 4); } else if (e.it === 'flare'){ inv.flare = 1; player.fl = 1; player.weapon = 'flare'; inv.flares = (inv.flares || 0) + 3; say('Flare gun acquired. What it hits keeps burning. ' + (TOUCH ? '' : '[5] to equip.'), 4); } else if (e.it === 'shotgun'){ inv.shotgun = 1; player.sg = 2; player.weapon = 'shotgun'; say('Shotgun acquired. Two barrels, both loaded. ' + (TOUCH ? '' : '[3] to equip.'), 4); } else if (e.it === 'tincture') inv.tincture = (inv.tincture || 0) + 1; else if (e.it === 'pistol'){ inv.pistol = 1; player.mag = 7; player.weapon = 'pistol'; say('Pistol acquired. 7 rounds loaded. [2] to equip, [R] to reload.', 4); } else inv[e.it] = 1;
      if (!WPN[e.it]) say('Picked up ' + ITEM_INFO[e.it][0] + (e.n ? ' (' + e.n + ')' : '') + '.', 2.5);
      removeEnt(e); SFX.pick(); if (e.it === 'heron') flags.gotHeron = 1; if (e.it === 'nurkey'){ flags.guests = 1; startCine(tale.guestScene()); } if (e.bolt) e.dead = 2; setObjective(); return; }
    if (e.type === 'lantern'){ saveGame(); SFX.save(); say("The lantern's warmth steadies your hands. Progress saved.", 3.5); stats.saves++; return; }
    if (e.type === 'eli' && !flags.freed && flags.door['4']){ if (!flags.met) startCine(tale.cageScene()); else if (inv.cagekey) freeEli(); else say('Eli: "Under the chapel, Nora. Please hurry."', 3); return; }
  }
  const [x, y, ch] = facingTile(); const d = doors[dkey(x, y)];
  switch (ch){
    case 'D': if (d && !d.open) openDoor(d); break;
    case '1': if (d.open) break; if (flags.jammed){ say("Jammed from the outside. There's no going back.", 3); } else if (inv.cutters && crawlers.some(c => c.weak && !c.dead && c.active)) say('Nora: "Not with that thing behind me."', 3); else if (inv.cutters){ delete inv.cutters; SFX.clank(); openDoor(d); dropChain(d); say('The chain snaps and slithers into the mud.', 3); } else say('Chained shut — from the outside. Someone wanted to keep people IN.', 4); break;
    case '2': if (d.open) break; if (inv.heron){ delete inv.heron; SFX.clank(); openDoor(d); say('The heron key turns with a heavy clunk.', 3); } else say("A brass plate shaped like a heron. There's a keyhole in its eye.", 4); break;
    case '3': if (d.open) break; if (flags.power){ SFX.power(); openDoor(d); say('The gate shudders up on its chain.', 3); noiseAt(x, y, 9); } else say('A roll-up gate. The motor is dead. No power.', 3); break;
    case '4': if (sealed()) say('Roots as thick as my arm. There\'s no way out.', 3); else if (!d.open && !flags.door['4']) openKeypad(); break;
    case 'J': if (flags.power) break; if (inv.fuse){ delete inv.fuse; setPower(true); SFX.power(); say('The fuse seats with a spark. Lights stutter on across the garage.', 4); noiseAt(x, y, 10); } else say('The fuse box. The main fuse slot is empty and scorched.', 3.5); break;
    case '5': if (d.open) break; if (inv.gatekey){ delete inv.gatekey; d.lock.visible = false; SFX.clank(); openDoor(d); say('The gate drags open. The air on the other side is colder.', 3.5); saveGame(); } else say('An iron gate, chained to its posts. A path runs down into the swamp behind it.', 4); break;
    case '6': if (d.open) break; if (inv.nurkey){ delete inv.nurkey; SFX.clank(); openDoor(d); say('The little key turns without a sound.', 3); } else say('A child\'s door. Locked. There are scratches on the inside of the frame.', 4); break;
    default: if (STAIRC.includes(ch) && stairSide(d)) takeStairs(ch);
  }
  setObjective();
}
function setPower(on){ flags.power = on; for (const L of lamps) if (L.power){ L.on = on; L.flickOn = on ? 1.2 : 0; } fuseLight.material.color.set(on ? 0x30ff50 : 0xff2010); doors[dkey(38, 9)].light.material.color.set(on ? 0x30ff50 : 0xff2010); }
// both ends of a staircase swing open and stay open, so the way back is always standing there behind you
const STAIRS = { L: ['l', 7.4, 9.5, Math.PI], l: ['L', 14.5, 16.4, -Math.PI / 2], U: ['V', 22.4, 41.5, Math.PI], V: ['U', 20.5, 9.6, Math.PI / 2], X: ['Y', 28.6, 37.5, 0], Y: ['X', 88.3, 8.5, Math.PI], Z: ['Q', 1.5, 4.5, Math.PI / 2], Q: ['Z', 68.4, 45.5, Math.PI] };
const openStairs = ch => { for (const k in doors) if (doors[k].ch === ch || doors[k].ch === STAIRS[ch][0]) setDoor(doors[k], true, true); };
function takeStairs(ch){ const no = tale.stairLock(ch); if (no){ SFX.click(); return say(no, 3.5); } const [other, x, y, a] = STAIRS[ch]; flags.stairs[ch] = flags.stairs[other] = 1; openStairs(ch); cam.fade = 1.4; SFX.door(); Object.assign(player, { x, y, a, pitch: 0, vx: 0, vy: 0 }); cullT = 0;
  if (ch === 'L' && !flags.cellar){ flags.cellar = 1; say('The cellar. It smells like a riverbed. Something is moving down here.', 4); }
  if (ch === 'l' && flags.gotHeron && !flags.seep){ flags.seep = 1; activateSeep(); say('The walls are weeping silt... Something crawled out of them.', 4); }
  tale.arrive(ch); }
// everything has come inside by the time you surface
function homecoming(){ F.wake([7111, 7112, 7113, 7114, 7115], { cool: 1.5 }); for (const c of crawlers) if (c.ret && !flags.killed.includes(c.id)){ c.active = true; c.g.visible = true; } Object.assign(stalker, { x: 26.5, y: 5.6, state: 'wander', hp: 0, tx: 0, path: null, wind: 0, calm: 15, chT: 0 }); }
function freeEli(){
  flags.freed = true; delete inv.cagekey; SFX.clank(); say('Eli: "You got it. You actually got it."', 3); later(3.2, () => say('Nora: "Can you walk? Get to the boat. Now."', 3));
  playClip(eli, 'idle', .8); later(6.6, () => startCine(transformScene())); setObjective();
}
const WPN = { pistol: { clip: 'mag', max: 10, ammo: 'ammo', rl: 1.4 }, shotgun: { clip: 'sg', max: 2, ammo: 'shells', rl: 2 }, harpoon: { clip: 'hb', max: 1, ammo: 'bolts', rl: 1.7 }, flare: { clip: 'fl', max: 1, ammo: 'flares', rl: 1.5 } }, AMMO = ['ammo', 'shells', 'bolts', 'flares'], WORDER = ['knife', 'pistol', 'shotgun', 'harpoon', 'flare'];
const enemies = () => { const T = crawlers.filter(c => c.active && !c.dead); for (const f of F.foes) if (f.active && !f.gone && !f.dead && Math.hypot(f.x - player.x, f.y - player.y) < 20) T.push(f); if (!['dormant', 'down', 'cine'].includes(stalker.state) && stalker.mode !== 'dying') T.push(stalker); return T; };
const hitR = t => t === stalker ? .22 : t.kind ? t.hitR : .26, tallness = t => t === stalker ? 1.4 : t.kind ? t.ht + (t.kind === 'hound' ? t.lvl : 0) : t.risen ? 1.25 : .3, blood = t => t === stalker ? 0x400404 : t.blood ?? 0x020202;
function strike(t, dmg, how){ if (t === stalker) hitStalker(how === 'harpoon' ? (stalker.state === 'boss' ? 7 : 4) : how === 'flare' ? (stalker.state === 'boss' ? 5 : 3) : how === 'knife' ? .34 : dmg); else if (t.kind) F.hit(t, dmg, how); else hitCrawler(t, dmg); }
// typed (or, on a phone, long-press PAUSED) on the pause screen; only slow salted hashes live here
const cheat = { god: false, ammo: false }, CHEATS = { god: 'ec5194fbaa12f39d872ed62845975356345d1b0e63848aed4f26c9d8030f9cf4', ammo: '2ee7317278457e4f0a17a452bec9cafd31307e3f272c1882af454e04b45de6ef' }; let typed = '';
async function tryCheat(text){
  const code = text.toLowerCase().replace(/[^a-z0-9]/g, ''); if (code.length < 8 || !(window.crypto && crypto.subtle)) return; const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']), bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('0e9675d54c2a8109'), iterations: 250000 }, key, 256);
  const hex = Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join(''); const k = Object.keys(CHEATS).find(k => CHEATS[k] === hex); if (!k) return;
  cheat[k] = !cheat[k]; SFX.pick(); const h = $('pauseH'); h.textContent = (k === 'god' ? 'INVULNERABLE ' : 'INFINITE AMMO ') + (cheat[k] ? 'ON' : 'OFF'); clearTimeout(tryCheat.t); tryCheat.t = setTimeout(() => h.textContent = 'PAUSED', 1800); }
function attack(){
  if (player.cool > 0 || player.reload > 0) return;
  const w = player.weapon, K = WPN[w], targets = enemies(), dX = Math.cos(player.a), dY = Math.sin(player.a);
  if (K){ if (cheat.ammo) player[K.clip] = K.max; if (player[K.clip] <= 0){ SFX.dry(); player.cool = .3; if (inv[K.ammo]) reload(); return; } if (!cheat.ammo) player[K.clip]--; }
  if (w === 'shotgun'){
    player.cool = .6; player.recoil = 2; cam.muzzle = 1.6; cam.shake = .7; SFX.shotgun(); noiseAt(player.x, player.y, 15);
    // buckshot: hits everything in a cone it has a clear line to, and falls off fast with distance
    for (const t of targets){ const d = Math.hypot(t.x - player.x, t.y - player.y), a = Math.abs(angDiff(Math.atan2(t.y - player.y, t.x - player.x), player.a)); if (d > 6 || a > .13 + (hitR(t) + (t === stalker ? 0 : -.04)) / Math.max(d, .4) || !los(player.x, player.y, t.x, t.y)) continue;
      strike(t, d < 1.8 ? 4 : d < 3.2 ? 2 : 1, 'shot'); for (let i = 0; i < 3; i++) burst(t.x, Math.max(.2, tallness(t) - .35 + i * .25), t.y, blood(t)); }
    let wall = 0; while (wall < 8 && !opaque(Math.floor(player.x + dX * wall), Math.floor(player.y + dY * wall))) wall += .05;
    if (wall < 8) for (const o of [-.12, 0, .12]) burst(player.x + dX * (wall - .03) - dY * o, 1.5 + o, player.y + dY * (wall - .03) + dX * o, 0x605848);
  } else if (w === 'pistol'){
    player.cool = .32; player.recoil = 1; cam.muzzle = 1; cam.shake = .3; SFX.gun(); noiseAt(player.x, player.y, 11);
    let wall = 0; while (wall < 20 && !opaque(Math.floor(player.x + dX * wall), Math.floor(player.y + dY * wall))) wall += .05;
    let best = null, bd = wall; for (const t of targets){ const sx = t.x - player.x, sy = t.y - player.y, along = sx * dX + sy * dY, perp = Math.abs(-sx * dY + sy * dX); if (along > .1 && along < bd && perp < hitR(t)){ bd = along; best = t; } }
    if (best){ strike(best, 1, 'shot'); burst(best.x, tallness(best), best.y, blood(best)); } else burst(player.x + dX * (wall - .02), 1.5 - player.pitch * wall * TS * .5, player.y + dY * (wall - .02), 0x605848);
  } else if (w === 'harpoon'){ player.cool = .5; player.recoil = 1.3; cam.shake = .25; SFX.harpoon(); noiseAt(player.x, player.y, 1.6); launch('bolt', 24); if (inv.bolts) later(.35, () => player.weapon === 'harpoon' && reload()); }
  else if (w === 'flare'){ player.cool = .5; player.recoil = 1.6; cam.muzzle = 1.2; cam.shake = .4; SFX.flare(); noiseAt(player.x, player.y, 8); launch('flare', 13); if (inv.flares) later(.4, () => player.weapon === 'flare' && reload()); }
  else {
    player.swing = .35; player.cool = .55; SFX.swish();
    for (const t of targets){ const d = Math.hypot(t.x - player.x, t.y - player.y); const a = angDiff(Math.atan2(t.y - player.y, t.x - player.x), player.a); if (d < .55 + hitR(t) * .8 && Math.abs(a) < .7){ strike(t, 1, 'knife'); SFX.hit(); burst(t.x, Math.max(.2, tallness(t) - .1), t.y, blood(t)); break; } }
  }
}
// bolts and flares fly; flares go on burning where they stick
const shots = [], burning = [], boltPool = []; let boltI = 0;
function buildShots(){ for (let i = 0; i < 6; i++){ const e = addItem({ x: 0, y: 0 }, 'bolt1', { x: 1, y: 1, n: 1, rot: 0 }); e.it = 'bolts'; e.id = 9500 + i; e.bolt = 1; boltPool.push(e); } for (let i = 0; i < 4; i++){ const L = addLamp(0, 0, 1, 0xff5a28, 0, 12, { flicker: .35 }); L.near = 6; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); burning.push({ t: 0, L, m, x: 0, y: 0, h: 0 }); } for (let i = 0; i < 3; i++){ const g = itemMesh('bolt1'); g.visible = false; scene.add(g); shots.push({ g, live: 0 }); } }
function clearShots(){ for (const s of shots){ s.live = 0; s.g.visible = false; } for (const b of burning){ b.t = 0; b.L.base = 0; b.m.visible = false; } for (const e of boltPool){ e.dead = 2; e.mesh.visible = e.glint.visible = false; } }
function launch(kind, sp){ const s = shots.find(k => !k.live) || shots[0], c = Math.cos(player.pitch); Object.assign(s, { live: 1, kind, sp, x: player.x + Math.cos(player.a) * .15, y: player.y + Math.sin(player.a) * .15, h: 1.5, a: player.a, dx: Math.cos(player.a) * c, dy: Math.sin(player.a) * c, dh: Math.sin(player.pitch), t: 0 }); s.g.visible = kind === 'bolt'; s.g.rotation.set(player.pitch, -player.a - Math.PI / 2, 0, 'YXZ'); if (kind === 'flare'){ const b = s.b = burning.reduce((a, k) => k.t < a.t ? k : a); b.t = 14; b.on = null; b.fly = 1; } }
function land(s, t){ s.live = 0; s.g.visible = false; const p = panOf(s.x, s.y); if (t){ strike(t, s.kind === 'bolt' ? 6 : 3, s.kind === 'bolt' ? 'harpoon' : 'flare'); burst(t.x, s.h, t.y, blood(t)); burst(t.x, s.h - .1, t.y, blood(t)); SFX.hit(); } else { SFX.thunk(p); burst(s.x, s.h, s.y, 0x605848); }
  if (s.kind === 'bolt'){ const x = t ? t.x : s.x - s.dx * .06, y = t ? t.y : s.y - s.dy * .06; if (at(Math.floor(x), Math.floor(y)) === '~') return; const e = boltPool[boltI++ % boltPool.length]; e.x = x; e.y = y; e.dead = 0; e.mesh.position.set(x * TS, t ? .03 : clamp(s.h, .03, 2.4), y * TS); e.mesh.rotation.set(t ? 0 : player.pitch, -s.a - Math.PI / 2, 0, 'YXZ'); e.glint.position.set(x * TS, e.mesh.position.y + .08, y * TS); e.mesh.visible = e.glint.visible = true; }
  else { const b = s.b; b.fly = 0; b.on = t && t !== stalker ? t : null; if (t) t.burn = 7; for (const k of enemies()) if (k !== t && Math.hypot(k.x - s.x, k.y - s.y) < 1) k.burn = Math.max(k.burn || 0, 3.5); b.h = t ? 1 : clamp(s.h, .06, 2.6); b.x = t ? t.x : s.x - s.dx * .05; b.y = t ? t.y : s.y - s.dy * .05; } }
function stepShots(dt){ for (const s of shots){ if (!s.live) continue; s.t += dt; let n = 6; const T = enemies(); while (n-- && s.live){ const k = s.sp * dt / 6; s.x += s.dx * k; s.y += s.dy * k; s.h += s.dh * k * TS; if (s.kind === 'flare') s.dh -= dt / 6 * .22; if (opaque(Math.floor(s.x), Math.floor(s.y)) || s.h < .03 || (s.h > 5 && s.t > .2)){ land(s, null); break; } const t = T.find(t => Math.hypot(t.x - s.x, t.y - s.y) < hitR(t) + .05 && s.h < tallness(t) + 1.1); if (t) land(s, t); else if (s.t > 1.6) land(s, null); } s.g.position.set(s.x * TS, s.h, s.y * TS); if (s.live && s.kind === 'flare'){ s.b.x = s.x; s.b.y = s.y; s.b.h = s.h; } }
  for (const b of burning){ if (b.t <= 0) continue; b.t -= dt; if (b.on){ b.x = b.on.x; b.y = b.on.y; } const k = clamp(b.t, 0, 1); b.L.pos.set(b.x * TS, b.h + .25, b.y * TS); b.L.base = 13 * k; b.m.visible = b.t > 0; b.m.position.set(b.x * TS, b.h, b.y * TS); b.m.scale.setScalar((.5 + Math.random() * .25) * k + .01); if (!b.fly && Math.random() < dt * 9) nz(.08, 'highpass', 3000, 1, .05 * clamp(1.2 - Math.hypot(b.x - player.x, b.y - player.y) / 9, 0, 1), panOf(b.x, b.y)); } }
const litAt = (x, y) => burning.some(b => b.t > .3 && Math.hypot(b.x - x, b.y - y) < 3.2 && los(b.x - (b.x - x) * .05, b.y - (b.y - y) * .05, x, y));
const fires = () => burning.filter(b => b.t > 0 && !b.fly).map(b => [b.x, b.h * .3 + .2, b.y, .1, clamp(b.t, 0, 1) * .8]);
const bursts = [];
function burst(x, h, y, col){ for (let i = 0; i < 10; i++){ const s = new THREE.Mesh(new THREE.SphereGeometry(.015 + Math.random() * .02, 4, 3), new THREE.MeshBasicMaterial({ color: col })); s.position.set(x * TS, h, y * TS); s.userData.v = new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 2.5, (Math.random() - .5) * 3); s.userData.t = .6; scene.add(s); bursts.push(s); } }
function hitCrawler(c, d){ c.hp -= d; c.stag = .4; SFX.gurgle(.4, panOf(c.x, c.y)); if (c.hp <= 0){ c.dead = 1; c.dt = 1; stats.kills++; (flags.killed = flags.killed || []).push(c.id); } }
const reloadLen = () => (WPN[player.weapon] || WPN.pistol).rl;
const swapTo = w => { if (w !== player.weapon && (w === 'knife' || inv[w])){ player.weapon = w; player.reload = 0; } };
const cycleWeapon = () => { const L = WORDER.filter(w => w === 'knife' || inv[w]); swapTo(L[(L.indexOf(player.weapon) + 1) % L.length]); };
function reload(){ const K = WPN[player.weapon]; if (player.reload > 0 || !K || !inv[K.ammo] || player[K.clip] >= K.max) return; player.reload = K.rl; SFX.reload(player.weapon !== 'pistol'); }
function useTincture(){ if (!inv.tincture || player.hp >= 100) return; inv.tincture--; if (!inv.tincture) delete inv.tincture; player.hp = Math.min(100, player.hp + 55); SFX.pick(); say('Bitter. Burns going down. Your hands stop shaking.', 3); }
function activateSeep(){ for (const c of crawlers) if (c.seep && !(flags.killed || []).includes(c.id)){ c.active = true; c.g.visible = true; } }
function resetCrawlerForm(c){ c.risen = false; c.wx = undefined; c.hunt = 0; c.wt = 0; c.rise = -1; c.swipe = 0; c.trip = 0; c.crawl.visible = true; c.crawl.scale.set(1, 1, 1); c.crawl.position.set(0, 0, 0); c.u.uAmp.value = 0; c.u.uLunge.value = 0;
  c.man.root.visible = false; c.man.root.position.y = 0; playClip(c.man, 'idle', 0); c.puddle.visible = false; c.puddle.material.opacity = 1; c.puddle.scale.setScalar(1); }
// the risen body: a clip underneath, with grasping arms, a lolling head and stumbles layered on top
function poseRisen(c, dt, reach){ const M = c.man, s = c.side, t = c.ph; M.mixer.update(dt); pinHips(M);
  const fl = c.trip > 0 ? Math.sin(Math.min(1, c.trip / .7) * Math.PI) : 0, hit = clamp(c.stag / .4, 0, 1);
  bodyTurn(M, 'Spine01', .16 * reach + fl * .5 - hit * .45, hit * .5 * s, Math.sin(t * 1.3) * .1 * reach + fl * .25 * s);
  bodyTurn(M, 'Head', -.12 * reach - fl * .3 + Math.sin(t * .9) * .1, Math.sin(t * .7) * .22, .2 * s + Math.sin(t * 1.9) * .12);
  // one arm claws ahead for you, the other drags and swings; both fly out when it trips
  const near = s > 0 ? 'L' : 'R', far = s > 0 ? 'R' : 'L';
  bodyTurn(M, near + '_Upperarm', reach * (-1.15 + Math.sin(t * 1.6) * .22) - fl * .5, 0, fl * .6 * s); bodyTurn(M, near + '_Forearm', reach * (-.3 + Math.sin(t * 2.7 + 1) * .3), 0, 0); bodyTurn(M, near + '_Hand', reach * Math.sin(t * 4.1) * .35, 0, 0);
  bodyTurn(M, far + '_Upperarm', reach * (-.5 + Math.sin(t * 1.1 + 2) * .4) - fl * .9, 0, -fl * .7 * s); bodyTurn(M, far + '_Forearm', reach * (-.35 + Math.sin(t * 2.1) * .3), 0, 0); }
function updateCrawlers(dt){
  for (const c of crawlers){ if (!c.active || Math.hypot(c.x - player.x, c.y - player.y) > 24){ c.g.visible = false; continue; } c.g.visible = !c.dead || c.dead === 1;
    const U = c.u, M = c.man; U.uT.value += dt;
    if (c.dead === 1){ // the body folds and goes back into the puddle
      c.dt -= dt / 1.7; const k = 1 - Math.max(0, c.dt); c.stag = 0;
      if (c.risen || c.rise >= 0){ if (M.cur !== 'fall'){ playClip(M, 'fall', .2, 1.5); M.acts.fall.time = 1; } M.mixer.update(dt); pinHips(M); M.root.position.y = -Math.max(0, k - .45) / .55 * .75; c.crawl.visible = false; }
      else { c.crawl.scale.set(1 + k * .4, Math.max(.03, 1 - k), 1 + k * .4); U.uG.value += dt * 14 * (1 - k); U.uAmp.value = 1 - k; }
      c.puddle.visible = true; c.puddle.scale.setScalar(.6 + k * 1.4); c.puddle.material.opacity = clamp((1 - k) * 5, 0, 1);
      if (c.dt <= 0){ c.dead = 2; c.g.visible = false; } continue; }
    if (c.dead) continue;
    c.cool -= dt; c.stag -= dt; const d = Math.hypot(player.x - c.x, player.y - c.y); let mv = 0;
    const sees = d < (c.weak && c.risen ? 12 : 5.5) && los(c.x, c.y, player.x, player.y);
    if (sees && !c.aware){ c.aware = 1; SFX.gurgle(.5, panOf(c.x, c.y)); if (c.weak) say('Nora: "What... what is that?"', 3); }
    // once it has noticed you and closed in, it sinks into a puddle and climbs up out of it
    if (c.aware && !c.risen && c.rise < 0 && d < 4.2){ c.rise = 0; SFX.arise(panOf(c.x, c.y)); c.puddle.visible = true; c.puddle.scale.setScalar(.3); playClip(M, 'hurt', 0, .6); M.acts.hurt.time = 1.5; M.root.position.y = -1.25; }
    if (c.rise >= 0 && !c.risen){ c.rise += dt / 2.6; const r = Math.min(1, c.rise), k = Math.min(1, r * 3.2);
      c.crawl.scale.set(1 + k * .25, Math.max(.02, 1 - k), 1 + k * .25); c.crawl.visible = k < 1; U.uAmp.value = 1 - k; U.uG.value += dt * 10;
      c.puddle.scale.setScalar(.3 + Math.min(1, r * 2.5) * .85); M.root.visible = r > .15;
      const up = clamp((r - .15) / .5, 0, 1); M.root.position.y = -1.25 * (1 - up) * (1 - up); if (r > .6 && M.cur === 'hurt') playClip(M, 'idle', .9);
      if (r >= 1){ c.risen = true; c.hp = c.weak ? 2 : Math.max(c.hp, 4); if (c.weak) say(TOUCH ? 'Tap the attack button to use the knife.' : 'Click to use the knife.', 4); }
      c.a = Math.atan2(player.y - c.y, player.x - c.x);
    } else if (sees || (c.risen && c.swipe > 0)){
      const reach = c.risen ? .64 : .48; c.a = Math.atan2(player.y - c.y, player.x - c.x); let spd = .62;
      if (c.risen){ // uneven, limping pace; now and then it trips and pitches at you
        const w = M.acts.walk.time * Math.PI * 2 / 1.18; spd = .5 * c.gait * (.55 + .9 * Math.sin(w) ** 2);
        c.tripT -= dt; if (c.tripT <= 0 && d > 1){ c.trip = .7; c.tripT = 2.5 + Math.random() * 4; } if (c.trip > 0) spd *= 1.9; }
      if (d > reach - .06 && c.stag <= 0 && !(c.swipe > 0)){ const st = spd * dt, wv = c.risen ? Math.sin(c.ph * .8) * .3 : 0, ca = Math.cos(c.a + wv), sa = Math.sin(c.a + wv); const ox = c.x, oy = c.y; if (!(c.slip > 0)) moveEnt(c, ca * st, sa * st, .2); mv = Math.hypot(c.x - ox, c.y - oy) / dt;
        if (c.slip > 0 || mv < spd * .35){ // something in the way: edge round it, and try the other side if that is no better
          if (!(c.slip > 0)){ c.slip = .4 + Math.random() * 1.8; if (Math.random() < .3) c.slipS = -(c.slipS || 1); } c.slip -= dt; const sd = c.slipS || 1, px = c.x, py = c.y; moveEnt(c, (-sa * sd + ca * .35) * st, (ca * sd + sa * .35) * st, .2); const m = Math.hypot(c.x - px, c.y - py); if (m < st * .3){ c.slipS = -sd; c.slip = 1; } mv = Math.max(mv, m / dt); } }
      else if (d <= reach && c.cool <= 0 && !(c.swipe > 0)){ if (c.risen){ c.swipe = .95; c.hitDone = 0; } else { hurtPlayer(c.weak ? 7 : 14); c.cool = 1.5; c.lunge = .45; } SFX.gurgle(.6, panOf(c.x, c.y)); }
    } else { // out of sight: go to where you were last seen, otherwise prowl around its own patch
      if (Math.random() < dt * .1) SFX.gurgle(clamp(.25 - d / 25, 0, .2), panOf(c.x, c.y));
      c.wt = (c.wt || 0) - dt; if (c.wt <= 0 && !c.hunt){ c.wt = 2.5 + Math.random() * 4; const a = Math.random() * TAU, r = Math.random() * 1.3; c.wx = c.hx + Math.cos(a) * r; c.wy = c.hy + Math.sin(a) * r; }
      if (c.wx !== undefined && c.stag <= 0){ const wx = c.wx - c.x, wy = c.wy - c.y, wd = Math.hypot(wx, wy);
        if (wd > .15 && los(c.x, c.y, c.wx, c.wy)){ c.a = Math.atan2(wy, wx); const st = Math.min(wd, (c.risen ? .36 : .3) * dt), ox = c.x, oy = c.y; moveEnt(c, wx / wd * st, wy / wd * st, .2); mv = Math.hypot(c.x - ox, c.y - oy) / dt; if (mv < .02){ c.wx = undefined; c.hunt = 0; } } else c.hunt = 0; } }
    if (sees){ c.wx = player.x; c.wy = player.y; c.hunt = 1; }
    c.trip = Math.max(0, c.trip - dt); c.ph += dt * (mv ? 2.6 : 1.4); c.lunge = Math.max(0, (c.lunge || 0) - dt);
    c.g.position.set(c.x * TS, 0, c.y * TS); c.g.rotation.y = lerpAng(c.g.rotation.y, Math.PI / 2 - c.a, dt * 5);
    const L = Math.sin(Math.min(1, c.lunge / .45) * Math.PI); // 0 -> 1 -> 0 over a lunge
    if (c.risen){ M.root.visible = true; M.root.position.y = 0;
      if (c.swipe > 0){ // both arms go up and come down on you: the slash clip lands about .5 s in
        c.swipe -= dt; if (M.cur !== 'slash'){ playClip(M, 'slash', .15, 1.25); M.acts.slash.time = 1.5; }
        if (c.swipe < .42 && !c.hitDone){ c.hitDone = 1; if (d < .82 && c.stag <= 0){ hurtPlayer(c.weak ? 8 : 16); SFX.hit(); } } if (c.swipe <= 0) c.cool = .8; }
      else { c.walkT = mv ? .25 : Math.max(0, (c.walkT || 0) - dt); if (c.walkT > 0) playClip(M, 'walk', .3, (c.hunt && !sees ? 1.1 : 1.55) * c.gait * (c.trip > 0 ? 1.7 : 1)); else playClip(M, 'idle', .4); }
      c.reachK = lerp(c.reachK || 0, c.swipe > 0 ? 0 : sees ? 1 : .35, clamp(dt * 4, 0, 1)); poseRisen(c, dt, c.reachK);
      c.puddle.visible = c.puddle.scale.x > .02; c.puddle.scale.setScalar(Math.max(.01, c.puddle.scale.x - dt * .5)); // it steps out and leaves the puddle to dry
    } else if (c.rise >= 0){ poseRisen(c, dt, 0); }
    else { // scuttling: the gait runs at the pace it covers ground, one cycle per .55 m
      U.uG.value += mv * TS / .55 * Math.PI * 2 * dt; U.uAmp.value = lerp(U.uAmp.value, mv ? 1 : 0, clamp(dt * 7, 0, 1)); U.uLunge.value = L; c.crawl.position.z = L * .3; }
  }
}
function updateRats(dt){ for (const r of rats){ const d = Math.hypot(player.x - r.x, player.y - r.y); r.t -= dt;
  if (d < 1.4 && !r.flee){ r.flee = 1; const a = Math.atan2(r.y - player.y, r.x - player.x) + (Math.random() - .5); r.tx = r.x + Math.cos(a) * 2; r.ty = r.y + Math.sin(a) * 2; SFX.squeak(.04, panOf(r.x, r.y)); }
  if (r.t <= 0 && !r.flee){ r.t = 2 + Math.random() * 5; r.tx = r.hx + (Math.random() - .5) * 2; r.ty = r.hy + (Math.random() - .5) * 2; }
  const dx = r.tx - r.x, dy = r.ty - r.y, dd = Math.hypot(dx, dy);
  if (dd > .05){ const sp = (r.flee ? 2.2 : .6) * dt, ox = r.x, oy = r.y; moveEnt(r, dx / dd * Math.min(sp, dd), dy / dd * Math.min(sp, dd), .06); if (Math.hypot(r.x - ox, r.y - oy) < 1e-4){ r.tx = r.x; r.ty = r.y; } r.o.rotation.y = Math.atan2(dx, dy); } else r.flee = 0;
  r.o.position.set(r.x * TS, 0, r.y * TS); } }
function updatePlayer(dt){
  const run = keys.ShiftLeft || keys.ShiftRight || tMove.run; let f = -tMove.y, s = tMove.x;
  if (keys.KeyW || keys.ArrowUp) f++; if (keys.KeyS || keys.ArrowDown) f--; if (keys.KeyD) s++; if (keys.KeyA) s--;
  if (keys.ArrowLeft) turn(-2.2 * dt, 0); if (keys.ArrowRight) turn(2.2 * dt, 0);
  const len = Math.max(1, Math.hypot(f, s)), spd = (run && f > 0 ? 1.95 : 1.05) * (player.hp < 30 ? .8 : 1) * (s && !f ? .85 : 1);
  const dX = Math.cos(player.a), dY = Math.sin(player.a);
  player.vx = lerp(player.vx, (dX * f - dY * s) / len * spd, clamp(dt * 10, 0, 1)); player.vy = lerp(player.vy, (dY * f + dX * s) / len * spd, clamp(dt * 10, 0, 1));
  const ox = player.x, oy = player.y; moveEnt(player, player.vx * dt, player.vy * dt, .17);
  // door assist: slide toward the doorway's center line
  const tx = Math.floor(player.x + player.vx * .3), ty = Math.floor(player.y + player.vy * .3), dd = doors[dkey(tx, ty)];
  if (dd && dd.open && (Math.abs(player.vx) + Math.abs(player.vy)) > .2){ if (dd.ns && Math.abs(player.vy) > Math.abs(player.vx) * .5) moveEnt(player, clamp((tx + .5 - player.x) * dt * 6, -.03, .03), 0, .17); else if (!dd.ns && Math.abs(player.vx) > Math.abs(player.vy) * .5) moveEnt(player, 0, clamp((ty + .5 - player.y) * dt * 6, -.03, .03), .17); }
  const m = Math.hypot(player.x - ox, player.y - oy);
  if (m > 0){ const prev = cam.bob; cam.bob += m * (run ? 5.2 : 6.5); if (Math.floor(prev / Math.PI) !== Math.floor(cam.bob / Math.PI)){ const c = at(Math.floor(player.x), Math.floor(player.y)); SFX.step(c === '+' || c === '%' ? '.' : isOut(c) ? 'out' : c); if (run && f > 0) noiseAt(player.x, player.y, 4.5); } }
  player.cool -= dt; player.swing = Math.max(0, player.swing - dt); player.recoil = Math.max(0, player.recoil - dt * 6);
  if (player.reload > 0){ player.reload -= dt; if (player.reload <= 0){ const K = WPN[player.weapon], n = Math.min(K.max - player[K.clip], inv[K.ammo] || 0); player[K.clip] += n; inv[K.ammo] -= n; if (!inv[K.ammo]) delete inv[K.ammo]; } }
  const ti = Math.floor(player.y) * MW + Math.floor(player.x); for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++){ const k = ti + xx + yy * MW; if (k >= 0 && k < visited.length) visited[k] = 1; }
  if (!flags.inside && player.y < 14.6 && player.y > 3 && player.x > 12 && player.x < 30){ flags.inside = true; startCine(tale.lodgerScene()); }
  if (flags.freed && Math.floor(player.x) === exitTile[0] && Math.floor(player.y) === exitTile[1]) ending();
  if (player.objT > 0) player.objT -= dt;
}
function turn(a, p){ player.a += a; player.pitch = clamp(player.pitch - p, -1.25, 1.25); cam.sway = clamp(cam.sway - a * 2, -.25, .25); cam.swayP = clamp(cam.swayP + p * 2, -.2, .2); }

// ===================================================================== CAMERA / FRAME UPDATE
const cam = { bob: 0, sway: 0, swayP: 0, shake: 0, hurt: 0, fade: 0, muzzle: 0, flick: 0 };
const qRig = new THREE.Quaternion(), qCam = new THREE.Quaternion();
function updateCamera(dt){
  const bobY = Math.sin(cam.bob) * .035, bobX = Math.cos(cam.bob * .5) * .025;
  const sh = cam.shake * .05;
  camera.position.set(player.x * TS + bobX * Math.cos(player.a + Math.PI / 2), 1.62 + bobY + (Math.random() - .5) * sh, player.y * TS + bobX * Math.sin(player.a + Math.PI / 2));
  camera.rotation.set(player.pitch + (Math.random() - .5) * sh, -player.a - Math.PI / 2, (Math.random() - .5) * sh * .5);
  // flashlight rig lags behind the view
  flashRig.position.copy(camera.position); camera.getWorldQuaternion(qCam); qRig.slerp(qCam, clamp(dt * 11, 0, 1)); flashRig.quaternion.copy(qRig);
  let fi = player.light ? 1 : 0; if (hunting() && Math.hypot(stalker.x - player.x, stalker.y - player.y) < 4 && Math.random() < .12) fi *= Math.random() * .4;
  if (cam.flick > 0){ cam.flick -= dt; fi *= Math.random() < .55 ? .08 : 1; } flash.intensity = 36 * fi; bounce.intensity = 1.6 * fi; bounce.position.copy(camera.position);
  cam.sway *= Math.pow(.01, dt); cam.swayP *= Math.pow(.01, dt);
  muzzleL.intensity = cam.muzzle * 40; muzzleL.position.copy(camera.position).add(new THREE.Vector3(Math.cos(player.a), 0, Math.sin(player.a)).multiplyScalar(.6));
  hands.step(dt, { weapon: player.weapon, bob: cam.bob, sway: cam.sway, swayP: cam.swayP, reload: player.reload > 0 ? 1 - player.reload / reloadLen() : -1, recoil: player.recoil, swing: player.swing > 0 ? player.swing / .35 : 0, light: player.light, muzzle: cam.muzzle, bolt: player.hb > 0 });
  // local light estimate for viewmodel
  let le = player.light ? .6 : .05; for (const L of lamps){ const d = L.pos.distanceTo(camera.position); if (d < 14) le += L.I / (1 + d * d) * .12; }
  vAmb.intensity = clamp(le * .6, .1, .8); vDir.intensity = player.light ? 2.4 : .15;
}
// each place has its own air
const fogC = new THREE.Color(), bgC = new THREE.Color(0x05070b); function ambience(dt){ const c = camera.position, A = areaAt(c.x / TS, c.z / TS) || AREAS[AREAS.length - 1], k = state === 'play' ? clamp(dt * 1.5, 0, 1) : 1, far = cam.lastA !== A.id && cam.fade > .5 ? 1 : k; cam.lastA = A.id; scene.fog.color.lerp(fogC.set(A.fog[0]), far); scene.fog.density = lerp(scene.fog.density, A.fog[1], far); const deep = ['cellar', 'upstairs', 'crypt'].includes(A.id); sky.visible = !deep; moonL.intensity = deep ? 0 : 1.5; hemi.intensity = lerp(hemi.intensity, deep ? .2 : A.id === 'swamp' || A.id === 'yard2' ? .34 : .26, far); moonFollow(c.x, c.z); stepCull(dt); stepDetail(X, dt); }
function updateLamps(dt){ stepChain(doors[dkey(21, 17)], dt);
  for (const L of lamps){ let i = L.base; if (L.off){ L.I = 0; continue; } if (L.power){ if (!L.on){ L.I = 0; continue; } if (L.flickOn > 0){ L.flickOn -= dt; i *= Math.random() < .5 ? 0 : 1; } }
    const f = L.flicker; i *= 1 - f * .5 + f * .5 * Math.sin(time * 13 + L.ph) * Math.sin(time * 7.3 + L.ph * 2) - (Math.random() < f * .05 ? f * 3 : 0);
    L.I = Math.max(0, i * (L.dim ?? 1)); }
  poolLamps();
  for (const e of ents){ if (e.glint && !e.dead){ e.glint.material.opacity = .18 + .16 * Math.sin(time * 3 + e.id); } }
  if (rocker) rocker.children[0].rotation.x = Math.sin(time * 1.3) * .06;
  waterNorm.offset.set(time * .01, time * .006);
  for (let i = bursts.length - 1; i >= 0; i--){ const b = bursts[i]; b.userData.t -= dt; b.userData.v.y -= 9 * dt; b.position.addScaledVector(b.userData.v, dt); if (b.userData.t <= 0 || b.position.y < 0){ scene.remove(b); bursts.splice(i, 1); } }
  // Eli walking out
  if (eli.walking){ const tgt = eli.path[0]; if (tgt){ const px = eli.root.position.x / TS, py = eli.root.position.z / TS, dx = tgt[0] - px, dy = tgt[1] - py, d = Math.hypot(dx, dy);
      if (d < .1) eli.path.shift(); else { const s = Math.min(d, 1.15 * dt); eli.root.position.x += dx / d * s * TS; eli.root.position.z += dy / d * s * TS; eli.root.rotation.y = Math.atan2(dx, dy); } } else { eli.walking = 0; eli.root.visible = false; }
  }
  if (eli.root.visible) eli.mixer.update(dt);
  if (cageDoor) cageDoor.rotation.y = lerp(cageDoor.rotation.y, flags.freed ? -1.6 : 0, dt * 3);
  for (const k in doors){ const d = doors[k]; if (d.t !== d.target){ d.t = d.target > d.t ? Math.min(d.target, d.t + dt * (d.kind === 'roll' ? .5 : 1.6)) : Math.max(d.target, d.t - dt * 3); animDoor(d); } }
}

// ===================================================================== UI
const show = (id, on) => $(id).classList.toggle('on', on);
let noLock = false;
function lockPointer(){ if (noLock || document.pointerLockElement === canvas) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { noLock = true; }); } catch (e) { noLock = true; } }
document.addEventListener('pointerlockerror', () => { noLock = true; });
function setState(s){ state = s; typed = ''; if (s === 'dead' || s === 'title') stopVoices(); ['inv', 'note', 'keypad', 'dead', 'endo', 'pause', 'title', 'clockp'].forEach(id => show(id, false));
  const m = { inv: 'inv', note: 'note', keypad: 'keypad', dead: 'dead', end: 'endo', pause: 'pause', title: 'title', clock: 'clockp' }; if (m[s]) show(m[s], true); if (s === 'pause') drawPauseMap();
  $('hud').style.display = s === 'title' ? 'none' : 'block'; document.body.classList.toggle('cine', s === 'cine');
  $('touch').style.display = TOUCH && s === 'play' ? 'block' : 'none'; if (s !== 'play') touchReset();
  if (s === 'play') lockPointer(); else if (document.pointerLockElement) document.exitPointerLock(); }
let noteReturn = 'play';
function openNote(k){ const [t, b] = NOTE_TEXT[k](); const c = paintNote(k, b); c.setAttribute('role', 'img'); c.setAttribute('aria-label', b); $('noteT').textContent = t; $('noteText').replaceChildren(c); setState('note'); $('note').querySelector('.sheet').scrollTop = 0; stopVoices(); if (AU.ctx && VO.on && VO.len.q1) speak(NOTE_VO[k]()); }
const ICONS = {};
function makeIcons(){
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(192, 192); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, 1.2)); const dl = new THREE.DirectionalLight(0xfff0e0, 3); dl.position.set(1, 2, 2); sc.add(dl);
  const c = new THREE.PerspectiveCamera(30, 1, .01, 10);
  for (const it of Object.keys(ITEM_INFO)){
    const m = itemMesh(it); sc.add(m); box3.setFromObject(m); const ctr = box3.getCenter(new THREE.Vector3()), sz = box3.getSize(new THREE.Vector3()).length();
    c.position.set(ctr.x + sz * .9, ctr.y + sz * 1.3, ctr.z + sz * 1.6); c.lookAt(ctr); r.render(sc, c); ICONS[it] = r.domElement.toDataURL(); sc.remove(m); }
  r.dispose();
}
let invTab = 'items', invSel = null;
function renderInv(){
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.t === invTab)); const body = $('invBody'); body.innerHTML = '';
  if (invTab === 'items'){
    const grid = document.createElement('div'); grid.className = 'grid'; const desc = document.createElement('div'); desc.className = 'desc';
    for (const k of Object.keys(inv)){ const sl = document.createElement('div'); sl.className = 'slot' + (invSel === k ? ' sel' : ''); const im = document.createElement('img'); im.src = ICONS[k]; sl.appendChild(im); const nm = document.createElement('div'); nm.textContent = ITEM_INFO[k][0]; sl.appendChild(nm);
      const cnt = AMMO.includes(k) || k === 'tincture' ? inv[k] : WPN[k] ? player[WPN[k].clip] + '/' + WPN[k].max : null; if (cnt !== null){ const c = document.createElement('div'); c.className = 'cnt'; c.textContent = cnt; sl.appendChild(c); }
      sl.onclick = () => { invSel = k; renderInv(); }; grid.appendChild(sl); }
    if (invSel && inv[invSel]){ const im = document.createElement('img'); im.src = ICONS[invSel]; const h = document.createElement('h3'); h.textContent = ITEM_INFO[invSel][0]; const p = document.createElement('div'); p.textContent = ITEM_INFO[invSel][1]; desc.append(im, h, p);
      const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.style.marginTop = '20px'; b.onclick = fn; desc.appendChild(b); };
      if (invSel === 'tincture') btn('USE', () => { useTincture(); renderInv(); });
      if (WORDER.includes(invSel)) btn('EQUIP', () => { swapTo(invSel); renderInv(); });
    } else desc.innerHTML = '<div style="color:#6a6257">Select an item to examine it.</div>';
    body.append(grid, desc);
  } else if (invTab === 'files'){
    const d = document.createElement('div'); d.className = 'desc files'; if (!notesFound.length) d.innerHTML = '<div style="color:#6a6257;cursor:default">No files yet.</div>';
    for (const k of notesFound){ const it = document.createElement('div'); it.textContent = NOTE_TEXT[k]()[0]; it.onclick = () => { openNote(k); noteReturn = 'inv'; }; d.appendChild(it); } body.appendChild(d);
  } else {
    const c = document.createElement('canvas'); c.id = 'mapc'; drawMap(c, 860, 400);
    const w = document.createElement('div'); w.style.cssText = 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px'; w.appendChild(c);
    const lg = document.createElement('div'); lg.style.cssText = 'font-size:12px;color:#8a8273'; lg.innerHTML = MAP_LEGEND; w.appendChild(lg); body.appendChild(w);
  }
  const hp = player.hp; $('invHealth').innerHTML = 'CONDITION: <span style="color:' + (hp > 60 ? '#7a9a6a' : hp > 30 ? '#c9a447' : '#c43a2c') + '">' + (hp > 60 ? 'FINE' : hp > 30 ? 'CAUTION' : 'DANGER') + '</span> &nbsp; · &nbsp; ' + WORDER.filter(w => WPN[w] && inv[w]).map(w => ITEM_INFO[w][0] + ' ' + player[WPN[w].clip] + ' / ' + (inv[WPN[w].ammo] || 0)).join(' &nbsp; · &nbsp; ');
  $('invObj').innerHTML = '<b>OBJECTIVE</b> &nbsp; '; $('invObj').appendChild(document.createTextNode(objective()));
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => { invTab = t.dataset.t; renderInv(); });
const dial = [0, 0, 0]; let dialI = 0;
function openKeypad(){ dialI = 0; renderDials(); setState('keypad'); }
function renderDials(){ const c = $('dials'); c.innerHTML = ''; dial.forEach((v, i) => { const d = document.createElement('div'); d.className = 'dial';
  const up = document.createElement('button'); up.textContent = '▲'; up.onclick = () => { dial[i] = (dial[i] + 1) % 10; dialI = i; SFX.click(); renderDials(); };
  const dn = document.createElement('button'); dn.textContent = '▼'; dn.onclick = () => { dial[i] = (dial[i] + 9) % 10; dialI = i; SFX.click(); renderDials(); };
  const vv = document.createElement('div'); vv.className = 'd' + (i === dialI ? ' cur' : ''); vv.textContent = v; d.append(up, vv, dn); c.appendChild(d); }); }
function tryLock(){ if (dial.join('') === codeDigits.join('')){ SFX.clank(); const d = doors[dkey(38, 12)]; d.lock.visible = false; openDoor(d); say('The shackle drops open.', 3); setObjective(); setState('play'); } else { SFX.click(); tone(120, .2, 'square', .1); say("It doesn't budge.", 2); setState('play'); } }
$('kTry').onclick = tryLock;
// the hall clock: hours and quarters
let clkH = 2, clkM = 1; let clkTries = 0;
function openClock(){ drawClock(); clockHint(); setState('clock'); }
// what Nora has to go on: Mae's note once it is read, and Eli's letter after a wrong guess
function clockHint(){ $('clockHint').textContent = !notesFound.includes('c') ? "It has stopped, but the hands still turn. Somebody may have left word about it." : clkTries ? 'Mae: "The only hour he knows is SUPPER."   Eli: "Supper every night at seven."' : 'Mae: "The only hour he knows is SUPPER. Set the hall clock to it."'; }
const drawClock = () => { paintClock($('clockc')); tale.dial(); };
function paintClock(c){ const g = c.getContext('2d'), W = c.width, h = W / 2; g.clearRect(0, 0, W, W); g.save(); g.translate(h, h); const gr = g.createRadialGradient(0, 0, 20, 0, 0, h); gr.addColorStop(0, '#d8cba6'); gr.addColorStop(.8, '#a8966c'); gr.addColorStop(1, '#3a2a18'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, h - 4, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = '#5c4420'; g.stroke(); g.fillStyle = '#1c140c'; g.font = '34px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * TAU - Math.PI / 2; g.save(); g.translate(Math.cos(a) * h * .74, Math.sin(a) * h * .74); g.rotate(a + Math.PI / 2); g.fillText(n, 0, 0); g.restore(); });
  const hand = (a, l, w) => { g.save(); g.rotate(a); g.fillStyle = '#120c08'; g.beginPath(); g.moveTo(-w, 16); g.lineTo(-w * .7, -l * .7); g.lineTo(0, -l); g.lineTo(w * .7, -l * .7); g.lineTo(w, 16); g.fill(); g.restore(); }; hand((clkH + clkM / 4) / 12 * TAU, h * .46, 8); hand(clkM / 4 * TAU, h * .68, 5); g.fillStyle = '#6a4a1c'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.restore(); }
const turnClock = (dh, dm) => { clkM += dm; if (clkM > 3){ clkM = 0; dh++; } if (clkM < 0){ clkM = 3; dh--; } clkH = (clkH + dh + 12) % 12; SFX.click(); tone(300, .1, 'triangle', .06); drawClock(); };
function setClock(){ if (!tale.clockSet(clkH, clkM * 15)){ clkTries++; SFX.clank(); setState('play'); if (notesFound.includes('c')) say('Nora: "Not that. Eli wrote about supper in his letter. Every night at seven."', 5); else say('The clock ticks twice and stops. Nothing.', 3); } }
$('ckH').onclick = () => turnClock(1, 0); $('ckM').onclick = () => turnClock(0, 1); $('ckSet').onclick = setClock; $('ckBack').onclick = () => setState('play');
function subtitles(){
  const subs = $('subs'); while (subs.children.length < msgs.length) subs.appendChild(document.createElement('div')); while (subs.children.length > msgs.length) subs.lastChild.remove();
  msgs.forEach((m, i) => { const el = subs.children[i]; if (el.textContent !== m.text) el.textContent = m.text; el.style.opacity = clamp(m.t, 0, 1); });
}
function hud(){
  $('prompt').style.display = prompt ? 'block' : 'none'; if (prompt) $('prompt').textContent = (TOUCH ? 'USE  ·  ' : '[E]  ') + prompt;
  if (TOUCH){ $('tUse').classList.toggle('hot', !!prompt); $('tWpn').classList.toggle('off', !Object.keys(WPN).some(w => inv[w])); $('tRel').classList.toggle('off', player.weapon === 'knife'); $('tHeal').classList.toggle('off', !inv.tincture); $('tLight').classList.toggle('down', !player.light); }
  subtitles();
  $('obj').style.opacity = stalker.state === 'boss' ? 0 : clamp(player.objT, 0, 1); $('obj').lastChild.textContent = objMsg;
  { const K = WPN[player.weapon]; $('ammo').textContent = K ? (player.reload > 0 ? 'RELOADING  ' : '') + player[K.clip] + ' / ' + (inv[K.ammo] || 0) : 'KNIFE'; const wb = tale.wheelBar(); $('wbar').style.display = wb ? 'block' : 'none'; $('wbar').firstChild.style.width = wb * 100 + '%'; }
  $('lightoff').textContent = player.light ? '' : 'flashlight off';
  if (state === 'play') drawRadar();
}
let prompt = '';

// ===================================================================== MAPS
// the explored-house map, shared by the inventory tab and the pause screen
const MAP_LEGEND = '<span style="color:#8a2a20">■</span> closed door &nbsp; <span style="color:#c88a3a">■</span> open door &nbsp; <span style="color:#5f9a8a">■</span> stairs &nbsp; <span style="color:#a08a40">■</span> saferoom &nbsp; <span style="color:#ffb050">●</span> lantern (save) &nbsp; <span style="color:#7fb0c0">●</span> Eli &nbsp; ▲ you';
const stairDoor = ch => STAIRC.includes(ch);
function tileCol(x, y){ const ch = at(x, y); return stairDoor(ch) ? '#5f9a8a' : WALLC.includes(ch) ? (ch === 'T' ? '#1d2a1c' : '#5a5246') : DOORC.includes(ch) ? (doors[dkey(x, y)] && doors[dkey(x, y)].open ? '#c88a3a' : '#8a2a20') : ch === '~' || (ch === '%' && !flags.bridge) ? '#13262c' : safeT[y * MW + x] ? '#3d3418' : isOut(ch) ? '#24261a' : '#2a2620'; }
// the parish is drawn one sheet at a time: whichever you are standing on
const SHEETS = [[0, 33, 25, 48, 'THE GRELL HOUSE, UPPER FLOOR'], [26, 32, 70, 51, 'THE CRYPT'], [45, 0, 95, 30, 'THE MIRE AND THE CHAPEL'], [0, 0, 46, 31, 'THE GRELL PLACE']];
function drawMap(c, mw, mh){ const [x0, y0, x1, y1, title] = SHEETS.find(s => player.x >= s[0] && player.x < s[2] + 1 && player.y >= s[1] && player.y < s[3] + 1) || SHEETS[3], w = x1 - x0 + 1, h = y1 - y0 + 1, sc = Math.floor(Math.min(mw / w, mh / h)); c.width = w * sc; c.height = h * sc + 26; const g = c.getContext('2d'); g.fillStyle = '#080706'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#a08f70'; g.font = '14px Georgia'; g.textAlign = 'center'; g.fillText(title, c.width / 2, 17); g.translate(-x0 * sc, 26 - y0 * sc); g.save(); g.beginPath(); g.rect(x0 * sc, y0 * sc, w * sc, h * sc); g.clip();
  const seen = {}; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ if (!visited[y * MW + x]) continue; g.fillStyle = tileCol(x, y); g.fillRect(x * sc, y * sc, sc, sc); seen[areaAt(x, y).id] = (seen[areaAt(x, y).id] || 0) + 1; }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); for (let y = y0; y <= y1; y++){ g.moveTo(x0 * sc, y * sc + .5); g.lineTo((x1 + 1) * sc, y * sc + .5); } for (let x = x0; x <= x1; x++){ g.moveTo(x * sc + .5, y0 * sc); g.lineTo(x * sc + .5, (y1 + 1) * sc); } g.stroke();
  const dot = (x, y, col, r) => { if (!visited[Math.floor(y) * MW + Math.floor(x)]) return; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = r * 2; g.beginPath(); g.arc(x * sc, y * sc, r, 0, 7); g.fill(); g.shadowBlur = 0; };
  for (const e of ents) if (e.type === 'lantern') dot(e.x, e.y, '#ffb050', sc * .32); if (flags.choir) for (const w of tale.wheels) if (!flags.wheel[w.i]) dot(w.x, w.y, '#c0503a', sc * .32);
  if (eli && !flags.bossDead) dot(eli.root.position.x / TS, eli.root.position.z / TS, '#7fb0c0', sc * .28);
  g.font = Math.max(10, sc * .8) + 'px Georgia'; g.fillStyle = 'rgba(226,214,186,.75)'; g.shadowColor = '#000'; g.shadowBlur = 4; for (const A of AREAS) if ((seen[A.id] || 0) > 12 && !['yard', 'upstairs', 'crypt'].includes(A.id)) g.fillText(A.name, clamp((A.x0 + A.x1 + 1) / 2, x0 + 5, x1 - 4) * sc, (A.y0 + 1.1) * sc); g.shadowBlur = 0;
  g.fillStyle = '#fff2d4'; g.save(); g.translate(player.x * sc, player.y * sc); g.rotate(player.a); const k = Math.max(1, sc / 11); g.beginPath(); g.moveTo(7 * k, 0); g.lineTo(-4 * k, -4 * k); g.lineTo(-4 * k, 4 * k); g.fill(); g.restore(); g.restore(); }
function drawPauseMap(){ const c = $('pmap'); drawMap(c, 760, 500); $('pleg').innerHTML = MAP_LEGEND; }

// proximity radar: nearby walls and doors, heading-up, with enemies as pulsing red contacts
const RADAR_R = 8;
function drawRadar(){ const c = $('radar'), g = c.getContext('2d'), W = c.width, h = W / 2, s = h / RADAR_R;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(h, h, h - 2, 0, 7); g.clip();
  const bgG = g.createRadialGradient(h, h, 0, h, h, h); bgG.addColorStop(0, 'rgba(26,22,16,.82)'); bgG.addColorStop(1, 'rgba(8,7,5,.92)'); g.fillStyle = bgG; g.fillRect(0, 0, W, W);
  g.translate(h, h); g.rotate(-player.a - Math.PI / 2);
  const x0 = Math.floor(player.x - RADAR_R - 1), x1 = Math.ceil(player.x + RADAR_R + 1), y0 = Math.floor(player.y - RADAR_R - 1), y1 = Math.ceil(player.y + RADAR_R + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ if (x < 0 || y < 0 || x >= MW || y >= MH) continue; const ch = at(x, y), door = DOORC.includes(ch) || stairDoor(ch), wall = WALLC.includes(ch) && !door;
    if (!wall && !door && !visited[y * MW + x]) continue; const dd = Math.hypot(x + .5 - player.x, y + .5 - player.y); if (dd > RADAR_R + 1) continue;
    g.globalAlpha = clamp(1.25 - dd / RADAR_R, .15, 1) * (wall || door ? 1 : .55); g.fillStyle = stairDoor(ch) ? '#6fc0a8' : door ? (doors[dkey(x, y)] && doors[dkey(x, y)].open ? '#e0a050' : '#a8392a') : wall ? (ch === 'T' ? '#2c4028' : '#75684f') : tileCol(x, y);
    g.fillRect((x - player.x) * s, (y - player.y) * s, s + .6, s + .6); }
  g.globalAlpha = 1;
  // contacts
  const pulse = .5 + .5 * Math.sin(time * 7);
  const contact = (x, y, r, col, a) => { const dx = x - player.x, dy = y - player.y, d = Math.hypot(dx, dy); let px = dx * s, py = dy * s; const lim = (h - 10) / s;
    if (d > lim){ px = dx / d * lim * s; py = dy / d * lim * s; r *= .7; } g.globalAlpha = a; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14 + pulse * 10; g.beginPath(); g.arc(px, py, r * (1 + pulse * .25), 0, 7); g.fill();
    g.globalAlpha = a * .5 * (1 - pulse); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(px, py, r * (1.6 + pulse * 1.6), 0, 7); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1; };
  for (const cr of crawlers){ if (!cr.active || cr.dead) continue; const d = Math.hypot(cr.x - player.x, cr.y - player.y); if (d > RADAR_R * 1.5) continue; contact(cr.x, cr.y, cr.risen ? 8 : 6, cr.aware ? '#ff3020' : '#b02818', clamp(1.6 - d / RADAR_R, .35, 1)); }
  for (const f of F.foes){ if (!f.active || f.gone || f.dead || (f.kind === 'guest' && !f.moved)) continue; const d = Math.hypot(f.x - player.x, f.y - player.y); if (d < RADAR_R * 1.5) contact(f.x, f.y, f.still || f.big ? 9 : 6, f.state === 'lurk' || f.state === 'roam' || f.state === 'flee' || f.state === 'sing' || f.state === 'return' || f.closed ? '#b02818' : '#ff3020', clamp(1.6 - d / RADAR_R, .35, 1)); }
  if (!['dormant', 'down'].includes(stalker.state)){ const d = Math.hypot(stalker.x - player.x, stalker.y - player.y); if (d < RADAR_R * 2.5) contact(stalker.x, stalker.y, 11, hunting() ? '#ff1a10' : '#d83020', clamp(1.8 - d / RADAR_R, .4, 1)); }
  g.restore();
  // sweep, rings and the player marker (heading is always up)
  g.save(); g.beginPath(); g.arc(h, h, h - 2, 0, 7); g.clip(); g.translate(h, h);
  const sw = (time * 2.2) % (Math.PI * 2); const sg = g.createConicGradient ? g.createConicGradient(sw - .9, 0, 0) : null;
  if (sg){ sg.addColorStop(0, 'rgba(200,170,110,0)'); sg.addColorStop(.14, 'rgba(200,170,110,.16)'); sg.addColorStop(.143, 'rgba(200,170,110,0)'); g.fillStyle = sg; g.fillRect(-h, -h, W, W); }
  g.strokeStyle = 'rgba(200,184,150,.16)'; g.lineWidth = 1.5; for (const r of [.33, .66]){ g.beginPath(); g.arc(0, 0, (h - 2) * r, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h); g.moveTo(-h, 0); g.lineTo(h, 0); g.strokeStyle = 'rgba(200,184,150,.07)'; g.stroke();
  g.fillStyle = 'rgba(255,240,210,.09)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, h, -Math.PI / 2 - .42, -Math.PI / 2 + .42); g.fill();
  g.fillStyle = '#efe3c8'; g.beginPath(); g.moveTo(0, -11); g.lineTo(-7, 8); g.lineTo(0, 4); g.lineTo(7, 8); g.closePath(); g.fill();
  g.restore(); }

// ===================================================================== SAVE / LOAD / RESET
const SKEY = 'hollowmere3d_save_v3';
function resetWorld(){
  flags = { inside: false, power: false, freed: false, seep: false, jammed: false, cellar: false, door: {}, opened: [], removed: [], killed: [], stairs: {}, wheel: [0, 0, 0], seen: {}, looked: {} };
  inv = { knife: 1 }; notesFound = []; stats = { time: 0, kills: 0, saves: 0, deaths: 0 }; msgs = []; objMsg = ''; visited = new Uint8Array(MW * MH);
  const p = mk1('p'); player = { x: p.x + .5, y: p.y + .5, a: -Math.PI / 2, pitch: 0, hp: 100, weapon: 'knife', mag: 0, sg: 0, hb: 0, fl: 0, light: true, recoil: 0, swing: 0, reload: 0, cool: 0, qturn: 0, objT: 0, vx: 0, vy: 0 };
  qRig.identity();
  for (const k in doors){ const d = doors[k]; setDoor(d, false, true); if (d.chain){ d.chain.visible = true; resetChain(d); } if (d.lock) d.lock.visible = true; }
  for (const e of ents){ e.dead = e.when ? 3 : 0; if (e.mesh) e.mesh.visible = !e.dead; if (e.glint) e.glint.visible = !e.dead; }
  clkH = 2; clkM = 1; clkTries = 0; clearShots(); F.reset(); tale.reset();
  const k = mk1('k'); stalker = { x: k.x + .5, y: k.y + .5, sx: k.x + .5, sy: k.y + .5, a: Math.PI, state: 'dormant', hp: 0, cool: 0, wind: 0, path: null, rep: 0, t: 0, lx: 0, ly: 0, lost: 0, calm: 0, chT: 0, step: 0, stag: 0, door: 0, tx: 0, ty: 0, sayT: 0 };
  for (const c of crawlers){ c.x = c.hx; c.y = c.hy; c.hp = 3; c.dead = 0; c.cool = 0; c.stag = 0; c.aware = 0; c.lunge = 0; c.burn = 0; c.active = !c.seep && !c.ret && !c.spare; resetCrawlerForm(c); c.g.visible = c.active; }
  setPower(false); for (const L of lamps) if (L.power) L.flickOn = 0;
  timers = []; stopVoices(); cine = null; setForm('man'); resetBoss();
  eli.walking = 0; eli.root.visible = true; const em = mk1('e'); eli.root.position.set((em.x + .5) * TS, 0, (em.y + .5) * TS); eli.root.rotation.y = -Math.PI / 2; playClip(eli, 'crouch', 0); eli.mixer.update(0);
  scene.fog.density = .05; cullT = 0; cam.fade = 1;
}
function saveGame(){
  const data = { p: { x: player.x, y: player.y, a: player.a, hp: player.hp, w: player.weapon, mag: player.mag, sg: player.sg, hb: player.hb, fl: player.fl, light: player.light }, v: 3, inv, notes: notesFound, flags, code: codeDigits, stats, visited: Array.from(visited).join(''), st: stalker.state === 'dormant' ? 'dormant' : 'wander' };
  try { localStorage.setItem(SKEY, JSON.stringify(data)); } catch (e) {} $('bCont').disabled = false;
}
function hasSave(){ try { return !!localStorage.getItem(SKEY); } catch (e) { return false; } }
function loadGame(){
  let data; try { data = JSON.parse(localStorage.getItem(SKEY)); } catch (e) {} if (!data) return false;
  resetWorld(); codeDigits = data.code; flags = Object.assign(flags, data.flags); inv = data.inv; notesFound = data.notes; stats = data.stats; for (let i = 0; i < visited.length; i++) visited[i] = data.visited[i] === '1' ? 1 : 0;
  Object.assign(player, { x: data.p.x, y: data.p.y, a: data.p.a, hp: data.p.hp, weapon: data.p.w, mag: data.p.mag, sg: data.p.sg, hb: data.p.hb, fl: data.p.fl, light: data.p.light });
  for (const [x, y] of flags.opened){ const d = doors[dkey(x, y)]; if (d){ setDoor(d, true, true); if (d.chain) d.chain.visible = false; if (d.lock) d.lock.visible = false; } }
  for (const ch in flags.stairs) openStairs(ch); if (flags.drained) setDoor(doors[dkey(89, 8)], true, true);
  if (flags.jammed) setDoor(doors[dkey(21, 17)], false, true);
  const rm = new Set(flags.removed); for (const e of ents) if (rm.has(e.id)){ e.dead = 2; if (e.mesh) e.mesh.visible = false; if (e.glint) e.glint.visible = false; }
  const kl = new Set(flags.killed); for (const c of crawlers) if (kl.has(c.id)){ c.dead = 2; c.g.visible = false; }
  for (const f of F.foes) if (kl.has(f.id)){ f.dead = 2; f.g.visible = false; if (f.still){ f.g.children.forEach((m, i) => i && m.userData.n && drawn(m, .25)); f.g.children[0].scale.setScalar(.05); } } if (flags.ret) for (const c of crawlers) if (c.ret && !kl.has(c.id)) c.active = true;
  if (flags.inside) for (const c of crawlers) if (c.weak){ c.active = false; c.g.visible = false; }
  if (player.hp < 40) player.hp = 40; tale.sync(); if (flags.seep) activateSeep(); if (flags.power) { setPower(true); for (const L of lamps) L.flickOn = 0; }
  if (flags.bossDead){ eli.root.visible = false; stalker.state = 'dormant'; if (player.hp < 50) player.hp = 50; }
  else if (flags.freed) beginBoss(true);
  else if (data.st !== 'dormant' && flags.met){ stalker.state = 'wander'; stalker.calm = 8; if (Math.hypot(stalker.x - player.x, stalker.y - player.y) < 5){ stalker.x = 40.5; stalker.y = 6.5; } stalker.tx = 0; }
  moonL.shadow.needsUpdate = true; setObjective(); return true;
}
function newGame(){
  resetWorld(); codeDigits = [1 + (Math.random() * 9) | 0, (Math.random() * 10) | 0, (Math.random() * 10) | 0]; saveGame(); msgs = [];
  setObjective(); startCine(tale.introScene()); }
function opening(){ say('Hollowmere Parish. 2:14 a.m.', 3.5); later(3.5, () => say('Nora: "Eli\'s letter said the Grell place. This has to be it."', 4)); player.objT = 7; }
function die(){ stats.deaths++; setState('dead'); SFX.slam(); }
function ending(){ if (flags.ended) return; flags.ended = 1; startCine(rowScene()); }
function endScreen(){ setState('end'); const m = (stats.time / 60) | 0, s = (stats.time % 60) | 0;
  $('endText').innerHTML = 'They made the levee road by sunrise. Nobody in Hollowmere would say the name Grell out loud, and nobody asked where the two of them had come from.<br><br>Eli still won\'t sit down to supper.<br><br><span style="color:#7d6e58">Time ' + m + 'm ' + s + 's &nbsp;·&nbsp; Things put down ' + stats.kills + ' &nbsp;·&nbsp; Saves ' + stats.saves + ' &nbsp;·&nbsp; Deaths ' + stats.deaths + '</span>';
  try { localStorage.removeItem(SKEY); } catch (e) {} }

// ===================================================================== INPUT
addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (state === 'cine'){ if (['Enter', 'Escape', 'Space'].includes(e.code) && cine.t > .8) endCine(); return; }
  if (state === 'play'){
    keys[e.code] = true;
    if (e.code === 'KeyE') interact(); else if (e.code === 'KeyF'){ player.light = !player.light; SFX.click(); }
    else if (e.code === 'KeyR') reload(); else if (e.code === 'Digit1') swapTo('knife'); else if (e.code === 'Digit2') swapTo('pistol'); else if (/^Digit[345]$/.test(e.code)) swapTo(WORDER[+e.code[5] - 1]);
    else if (e.code === 'KeyH') useTincture(); else if (e.code === 'KeyQ') player.qturn = Math.PI;
    else if (e.code === 'Tab' || e.code === 'KeyI'){ invTab = 'items'; renderInv(); setState('inv'); }
    else if (e.code === 'Escape') setState('pause');
  } else if (state === 'inv'){ if (e.code === 'Tab' || e.code === 'KeyI' || e.code === 'Escape') setState('play'); }
  else if (state === 'note'){ if (['KeyE', 'Escape', 'Space', 'Enter'].includes(e.code)) closeNote(); }
  else if (state === 'keypad'){
    if (e.code === 'ArrowLeft') dialI = (dialI + 2) % 3; if (e.code === 'ArrowRight') dialI = (dialI + 1) % 3;
    if (e.code === 'ArrowUp'){ dial[dialI] = (dial[dialI] + 1) % 10; SFX.click(); } if (e.code === 'ArrowDown'){ dial[dialI] = (dial[dialI] + 9) % 10; SFX.click(); }
    if (/^Digit\d$/.test(e.code)){ dial[dialI] = +e.code[5]; dialI = Math.min(2, dialI + 1); SFX.click(); }
    if (e.code === 'Enter') tryLock(); if (e.code === 'Escape') setState('play'); if (state === 'keypad') renderDials();
  } else if (state === 'clock'){ if (e.code === 'ArrowUp') turnClock(1, 0); if (e.code === 'ArrowDown') turnClock(-1, 0); if (e.code === 'ArrowRight') turnClock(0, 1); if (e.code === 'ArrowLeft') turnClock(0, -1); if (e.code === 'Enter') setClock(); if (e.code === 'Escape') setState('play');
  } else if (state === 'pause'){ if (e.code === 'Escape') setState('play'); else if (e.code === 'Enter'){ tryCheat(typed); typed = ''; } else if (/^[a-z0-9]$/i.test(e.key)) typed = (typed + e.key).slice(-40); }
});
function closeNote(){ stopVoices(); if (noteReturn === 'inv'){ noteReturn = 'play'; renderInv(); setState('inv'); } else setState('play'); }
$('noteClose').onclick = closeNote; $('invClose').onclick = () => setState('play'); $('kBack').onclick = () => setState('play');
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
canvas.addEventListener('mousedown', e => { if (state !== 'play') return; if (document.pointerLockElement !== canvas && !noLock){ lockPointer(); return; } if (e.button === 0) attack(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (state !== 'play') return; const k = .0022 * sens; if (document.pointerLockElement === canvas) turn(e.movementX * k, e.movementY * k); else if (noLock && (e.buttons & 2)) turn(e.movementX * k * 1.8, e.movementY * k * 1.8); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play') setState('pause'); });
$('bNew').onclick = () => { audioInit(); AU.ctx.resume(); newGame(); };
$('bCont').onclick = () => { audioInit(); AU.ctx.resume(); if (loadGame()) setState('play'); };
$('bLoad').onclick = () => { const d = stats.deaths; if (loadGame()){ stats.deaths = d; setState('play'); } };
$('bRestart').onclick = () => newGame();
$('skip').onclick = () => { if (state === 'cine' && cine.t > .8) endCine(); };
$('bResume').onclick = () => setState('play');
{ const h = $('pauseH'), box = $('pauseI'); let t; const off = () => clearTimeout(t); h.onpointerdown = () => { off(); t = setTimeout(() => { box.style.display = 'block'; box.value = ''; box.focus(); }, 1500); }; h.onpointerup = h.onpointerleave = h.onpointercancel = off; h.oncontextmenu = e => e.preventDefault();
  box.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape'){ if (e.key === 'Enter') tryCheat(box.value); box.value = ''; box.blur(); } }; box.onblur = () => { if (box.value) tryCheat(box.value); box.value = ''; box.style.display = 'none'; }; }
$('bQuit').onclick = () => setState('title');
$('bEnd').onclick = () => { $('bCont').disabled = !hasSave(); setState('title'); };
$('qual').value = quality; $('qualv').textContent = Math.round(quality * 100) + '%'; $('sens').value = sens;
$('qual').oninput = () => { quality = +$('qual').value; $('qualv').textContent = Math.round(quality * 100) + '%'; try { localStorage.setItem('hm3_q', quality); } catch (e) {} resize(); };
$('voc').checked = VO.on; $('voc').onchange = () => { VO.on = $('voc').checked; if (!VO.on) stopVoices(); try { localStorage.setItem('hm3_v', VO.on ? 1 : 0); } catch (e) {} };
$('sens').oninput = () => { sens = +$('sens').value; try { localStorage.setItem('hm3_s', sens); } catch (e) {} };
$('shad').onchange = () => { flash.castShadow = $('shad').checked; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); };

// ===================================================================== TOUCH CONTROLS
// left thumb: a floating stick (push past the ring to run); right thumb: swipe to look; buttons for everything else
function goFullscreen(){ if (!TOUCH) return; const d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen; if (!rq || document.fullscreenElement) return;
  try { const p = rq.call(d, { navigationUI: 'hide' }); const lock = () => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch (e) {} }; if (p && p.then) p.then(lock, () => {}); else lock(); } catch (e) {} }
if (TOUCH){ document.body.classList.add('touch'); noLock = true; $('ctlTouch').style.display = 'block'; document.querySelector('#title .ctl').style.display = 'none'; $('sensL').textContent = 'Look sensitivity';
  const zone = $('tzone'), stick = $('tStick'), knob = $('tKnob'), R = 62; let sId = null, sx = 0, sy = 0, lId = null, lx = 0, ly = 0;
  touchReset = () => { sId = lId = null; tMove.x = tMove.y = 0; tMove.run = false; stick.classList.remove('on', 'run'); knob.style.transform = ''; stick.style.left = stick.style.top = ''; };
  zone.addEventListener('touchstart', e => { e.preventDefault(); if (state !== 'play') return;
    for (const t of e.changedTouches){ if (t.clientX < innerWidth * .45 && sId === null){ sId = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on'); knob.style.transform = ''; }
      else if (lId === null){ lId = t.identifier; lx = t.clientX; ly = t.clientY; } } }, { passive: false });
  zone.addEventListener('touchmove', e => { e.preventDefault(); if (state !== 'play') return;
    for (const t of e.changedTouches){
      if (t.identifier === sId){ let dx = t.clientX - sx, dy = t.clientY - sy; const d = Math.hypot(dx, dy); tMove.run = d > R * 1.3;
        if (d > R){ dx *= R / d; dy *= R / d; } knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; const m = Math.min(1, d / R), dz = m < .12 ? 0 : (m - .12) / .88;
        tMove.x = d ? dx / Math.min(d, R) * dz : 0; tMove.y = d ? dy / Math.min(d, R) * dz : 0; stick.classList.toggle('run', tMove.run && -tMove.y > .3); }
      else if (t.identifier === lId){ const k = .0052 * sens; turn((t.clientX - lx) * k, (t.clientY - ly) * k * .8); lx = t.clientX; ly = t.clientY; } } }, { passive: false });
  const end = e => { for (const t of e.changedTouches){ if (t.identifier === sId){ sId = null; tMove.x = tMove.y = 0; tMove.run = false; stick.classList.remove('on', 'run'); knob.style.transform = ''; stick.style.left = stick.style.top = ''; } else if (t.identifier === lId) lId = null; } };
  zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
  const btn = (id, fn) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); if (state === 'play') fn(); }, { passive: false });
    const up = e => { e.preventDefault(); b.classList.remove('down'); }; b.addEventListener('touchend', up); b.addEventListener('touchcancel', up); };
  btn('tAtk', () => attack()); btn('tUse', () => interact()); btn('tRel', () => reload()); btn('tLight', () => { player.light = !player.light; SFX.click(); });
  btn('tWpn', () => cycleWeapon()); btn('tHeal', () => useTincture()); btn('tTurn', () => { player.qturn = Math.PI; });
  btn('tBag', () => { invTab = 'items'; renderInv(); setState('inv'); }); btn('tPause', () => setState('pause'));
  for (const id of ['bNew', 'bCont', 'bLoad', 'bRestart', 'bResume']) $(id).addEventListener('click', goFullscreen);
  addEventListener('orientationchange', () => setTimeout(resize, 300));
}

// ===================================================================== MAIN LOOP
let last = performance.now(), fpsA = 60, ready = false;
function frame(now){
  requestAnimationFrame(frame); if (!ready) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now; fpsA = fpsA * .95 + (1 / Math.max(dt, .001)) * .05;
  if (state === 'play'){
    time += dt; stats.time += dt; runTimers(dt); }
  if (state === 'play'){ // a timer may just have started a cutscene
    if (player.qturn){ const s = Math.min(player.qturn, dt * 10); turn(s, 0); player.qturn -= s; if (player.qturn < .001) player.qturn = 0; }
    updatePlayer(dt); updateStalker(dt); updateCrawlers(dt); F.step(dt); stepShots(dt); tale.step(dt); updateRats(dt); stepRoots(dt); audioUpdate(dt); stepVoices();
    msgs.forEach(m => m.t -= dt); msgs = msgs.filter(m => m.t > 0);
    cam.hurt = Math.max(0, cam.hurt - dt * 1.5); cam.shake = Math.max(0, cam.shake - dt * 2.5); cam.muzzle = Math.max(0, cam.muzzle - dt * 12); cam.fade = Math.max(0, cam.fade - dt * 1.1);
    prompt = computePrompt(); hud();
  }
  if (state !== 'play' && state !== 'cine') hum(0);
  if (state === 'cine') stepCine(dt);
  else if (state === 'title'){ // slow drift over the yard behind the menu
    const t = now / 1000; camera.position.set(20 * TS + Math.sin(t * .05) * 6, 1.8, 26 * TS); camera.rotation.set(.05, Math.PI + Math.sin(t * .07) * .3, 0); flash.intensity = 0; bounce.intensity = 0; time = t;
  } else updateCamera(dt);
  updateLamps(dt); ambience(dt);
  grade.uniforms.uTime.value = now / 1000; grade.uniforms.uHurt.value = cam.hurt; grade.uniforms.uLow.value = player ? clamp((45 - player.hp) / 45, 0, 1) * (.75 + .25 * Math.sin(time * 5)) : 0; grade.uniforms.uFade.value = clamp(cam.fade, 0, 1); grade.uniforms.uFlash.value = cam.muzzle * .08;
  vPass.enabled = state !== 'cine';
  composer.render();
}

// ===================================================================== WHAT THE OTHER FILES MAY TOUCH
let F = null, tale = null, hands = null; const wetM = puddleMat;
const crayonTex = canvasTex(192, 256, (g, w, h) => { g.fillStyle = '#c9b98e'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; const l = (c, lw, ...p) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }; for (let i = 0; i < 14; i++) l('#24405c', 6, [6, 196 + i * 4], [60, 190 + i * 4 + (i % 3) * 3], [120, 198 + i * 4], [188, 192 + i * 4]); l('#1a1a1c', 13, [120, 60], [120, 190]); l('#1a1a1c', 7, [120, 90], [84, 130]); l('#1a1a1c', 7, [120, 90], [162, 128]); g.fillStyle = '#1a1a1c'; g.beginPath(); g.arc(120, 44, 19, 0, 7); g.fill(); g.fillStyle = '#c9a21c'; g.fillRect(111, 38, 6, 6); g.fillRect(123, 38, 6, 6); l('#8e221b', 9, [52, 150], [52, 192]); g.fillStyle = '#8e221b'; g.beginPath(); g.arc(52, 138, 11, 0, 7); g.fill(); });
const X = { THREE, TS, WH, TAU, DIRS, MW, MH, WALLC, STAIRC, DOORC, FLOORC, MOD, TEX, SkeletonUtils, NOISE_GLSL, scene, camera, statics, vScene, vCam, clamp, lerp, angDiff, lerpAng, rng, R, SFX, AU, at, isOut, outdoorTile, areaAt, buf, chunkAt, cull, canvasTex, pbr, place, addLamp, addItem, addUse, itemMesh, obstacles, glowTex, mossTex, paperTex, crayonTex, puddleMat, wetM, siltM, growTube, drawn, doors, dkey, setDoor, openDoor, makeRigged, playClip, pinHips, bodyTurn, boneAdd, opaque, los, moveEnt, canBe, bfs, isSafe, burst, panOf, foeSound, hum, noiseAt, crawlers, hitCrawler, hitStalker, callSilt, litAt, fires, FORMS, setForm, say, later, startCine, cue, shot, smooth, setState, setObjective, saveGame, openClock, get clock(){ return clock; }, paintClock, clockAt(h, q){ clkH = h; clkM = q; }, homecoming, opening, flash, flashRig, bounce, pick,
  hurt: hurtPlayer, scare(k){ if (time - (X.scT || -9) < 2.5) return; X.scT = time; cam.shake = Math.max(cam.shake, k); if (k > .35) SFX.stinger(); }, flicker(t){ cam.flick = t; }, onKill(){}, get cam(){ return cam; }, get player(){ return player; }, get stalker(){ return stalker; }, get flags(){ return flags; }, get inv(){ return inv; }, get stats(){ return stats; }, get notesFound(){ return notesFound; }, get time(){ return time; }, get state(){ return state; }, get ents(){ return ents; }, get eli(){ return eli; }, get hands(){ return hands; }, get F(){ return F; } };

// ===================================================================== BOOT
(async () => {
  try { await Promise.all([loadAll(), loadNoteFonts()]); } catch (e) { $('load').textContent = 'Failed to load assets: ' + e.message; console.error(e); return; }
  for (const c of MOD.abel.animations) CLIP[c.name] = c;
  buildWorld(); buildTrees(); buildProps(); dressWorld(X); buildStalker(); buildBoss(); hands = buildHands(X); F = buildFoes(X); X.candleUp = addLamp(6.5, 45.2, 1.6, 0xff9040, 4, 7, { flicker: .3 }); tale = buildTale(X); buildShots();
  for (const m of mk('z')){ const c = makeCrawler(); Object.assign(c, { id: 5000 + m.x * 100 + m.y, hx: m.x + .5, hy: m.y + .5, ph: R() * 6, a: 0, seep: false }); crawlers.push(c); }
  [[15, 10], [25, 15], [19, 9]].forEach(([x, y], i) => { const c = makeCrawler(); Object.assign(c, { id: 6000 + i, hx: x + .5, hy: y + .5, ph: i, a: 0, seep: true }); crawlers.push(c); });
  [[20.5, 45.6, 0], [35.2, 47.2, 0], [42.4, 44.4, 0], [33.0, 44.6, 0], [17.5, 15.4, 1], [27.2, 15.8, 1], [15.6, 10.1, 1], [5.0, 7.5, 1], [55, 41, 2], [57, 48, 2]].forEach(([x, y, k], i) => { const c = makeCrawler(); Object.assign(c, { id: 6100 + i, hx: x, hy: y, ph: i, a: 0, seep: false, ret: k === 1, spare: k === 2 }); crawlers.push(c); });
  { const c = makeCrawler(); Object.assign(c, { id: 6200, hx: 10.7, hy: 21.6, ph: 0, a: 0, seep: false, weak: true }); crawlers.push(c); } // by the shed: one weak one to learn the knife on
  makeIcons(); resetWorld(); cam.fade = 0;
  moonL.shadow.needsUpdate = true;
  // boxes with a material per face: draw the faces that share a material together
  scene.traverse(o => { const M = o.material, g = o.geometry; if (!o.isMesh || !Array.isArray(M) || !g.index || g.groups.length < 2 || g.userData.packed) return; const by = new Map(); for (const q of g.groups){ const m = M[q.materialIndex]; if (!by.has(m)) by.set(m, { i: q.materialIndex, a: [] }); const l = by.get(m).a; for (let k = q.start; k < q.start + q.count; k++) l.push(g.index.getX(k)); }
    if (by.size === g.groups.length) return; const n = g.clone(), ix = []; n.clearGroups(); for (const { i, a } of by.values()){ n.addGroup(ix.length, a.length, i); ix.push(...a); } n.setIndex(ix); n.userData.packed = 1; o.geometry = n; });
  renderer.compile(scene, camera);
  ready = true; requestAnimationFrame(frame); $("bNew").disabled = false; $('bCont').disabled = !hasSave(); $('load').textContent = ''; $('loadbar').style.visibility = 'hidden';
})();
window.__hm = { X, get __vis(){ return visited; }, get F(){ return F; }, get tale(){ return tale; }, get hands(){ return hands; }, get time(){ return time; }, isSafe, STAIRS, takeStairs, saveGame, loadGame, newGame, resetWorld, turnClock, setClock, map, later, reload, swapTo, cam, lamps, bfs, attack, VO, AU, say, voiceId, NOTE_TEXT, composer, startCine, transformScene, rowScene, beginBoss, endCine, paintNote, get cine(){ return cine; }, FORMS, ents, keys, turn, canBe, los, get eli(){ return eli; }, get stalkerC(){ return stalkerC; }, get player(){ return player; }, get stalker(){ return stalker; }, get flags(){ return flags; }, get inv(){ return inv; }, interact, fps: () => fpsA, get state(){ return state; }, get code(){ return codeDigits; }, tryLock, dial, setState, doors, crawlers, renderer, flash, flashRig, camera, scene };
