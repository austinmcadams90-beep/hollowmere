// Paints each note as a worn physical object: torn edges, folds, stains and handwriting, all drawn on a canvas.
const FONTS = { eli: 'Reenie Beanie', mae: 'Homemade Apple', grace: 'Schoolbell', abel: 'Covered By Your Grace', toll: 'Covered By Your Grace', print: 'Georgia', pastor: 'Georgia' };
export async function loadNoteFonts(){
  const files = { eli: 'reenie-beanie', mae: 'homemade-apple', grace: 'schoolbell', abel: 'covered-by-your-grace' };
  await Promise.all(Object.keys(files).map(async k => { try { const f = new FontFace(FONTS[k], 'url(assets/fonts/' + files[k] + '.woff2)'); await f.load(); document.fonts.add(f); } catch (e) {} })); // falls back to cursive
}
const STYLE = {
  q: { who: 'eli', w: 900, h: 1290, base: [214, 200, 164], ink: '#1d2236', size: 47, lead: 50, rules: '#8a94a8', folds: [1 / 3, 2 / 3], vfold: 0, stains: 5, wet: 1, tear: 13, corner: [0, 1, 0, 1], seed: 11 },
  r: { who: 'mae', w: 900, h: 1090, base: [205, 186, 142], ink: '#2b1c12', size: 31, lead: 57, ledger: 1, folds: [1 / 2], vfold: 1 / 2, stains: 4, nail: [.5, .045], tear: 17, corner: [1, 0, 0, 1], seed: 23 },
  u: { who: 'grace', w: 980, h: 1190, base: [190, 158, 112], ink: '#7a1d18', size: 50, lead: 64, fibre: 1, folds: [.52], vfold: 0, stains: 3, tear: 22, corner: [0, 0, 1, 1], seed: 37, crayon: 1 },
  v: { who: 'abel', w: 1000, h: 960, base: [142, 116, 78], ink: '#2a0705', size: 62, lead: 76, burlap: 1, folds: [], vfold: 0, stains: 6, tear: 26, corner: [1, 1, 0, 1], seed: 51, drips: 1 },
  w: { who: 'mae', w: 880, h: 960, base: [188, 176, 142], ink: '#23201c', size: 32, lead: 58, grid: 1, folds: [.5], vfold: .5, stains: 3, grease: 7, nail: [.48, .05], tear: 15, corner: [1, 0, 1, 0], seed: 67 },
  c: { who: 'mae', w: 820, h: 900, base: [208, 194, 156], ink: '#2b1c12', size: 32, lead: 58, folds: [.5], vfold: .5, stains: 3, tear: 13, corner: [0, 0, 1, 0], seed: 101 },
  l: { who: 'mae', w: 900, h: 1080, base: [210, 192, 148], ink: '#2a2018', size: 31, lead: 55, folds: [], vfold: .5, stains: 4, grease: 2, nail: [.5, .045], tear: 14, corner: [0, 1, 0, 1], seed: 97 },
  d: { who: 'mae', w: 920, h: 1200, base: [204, 188, 150], ink: '#28241f', size: 31, lead: 56, rules: '#94a2b4', margin: 1, folds: [], vfold: 0, stains: 4, wet: 1, tear: 20, corner: [1, 0, 0, 0], seed: 113 },
  e: { who: 'print', w: 760, h: 1080, base: [196, 178, 132], ink: '#1c1a16', size: 32, lead: 44, folds: [.5], vfold: 0, stains: 4, tear: 9, corner: [0, 1, 0, 0], seed: 127 },
  t: { who: 'toll', w: 900, h: 1080, base: [178, 164, 128], ink: '#1d2a30', size: 46, lead: 54, grid: 1, folds: [1 / 3, 2 / 3], vfold: 0, stains: 6, wet: 1, grease: 5, tear: 18, corner: [0, 1, 1, 0], seed: 139 },
  p: { who: 'pastor', w: 880, h: 1100, base: [200, 186, 146], ink: '#231612', size: 32, lead: 47, rules: '#a08a6a', margin: 1, folds: [], vfold: 0, stains: 5, wet: 1, tear: 24, corner: [1, 0, 0, 1], seed: 151 },
  k: { who: 'mae', w: 880, h: 1100, base: [212, 202, 170], ink: '#3a120e', size: 32, lead: 57, folds: [.5], vfold: 0, stains: 5, wet: 1, tear: 16, corner: [0, 0, 1, 1], seed: 163 },
  n: { who: 'mae', w: 880, h: 1060, base: [216, 207, 176], ink: '#28303c', size: 33, lead: 60, rules: '#94a2b4', margin: 1, spiral: 1, folds: [.46], vfold: 0, stains: 4, wet: 1, tear: 12, corner: [0, 1, 1, 0], seed: 83 },
};
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function noiseField(R, n){ const v = new Float32Array(n * n); for (let i = 0; i < v.length; i++) v[i] = R(); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), s = t => t * t * (3 - 2 * t), fx = s(x - xi), fy = s(y - yi), g = (a, b) => v[((b % n + n) % n) * n + (a % n + n) % n]; return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy; }; }
// the torn outline, as a polygon
function outline(S, R, W, H, pad){
  const nz = noiseField(R, 64), P = []; const edge = (x0, y0, x1, y1, nx, ny, k) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / 7);
    for (let i = 0; i < n; i++){ const t = i / n, u = t * L; let d = nz(u / 95 + k * 17, k) * S.tear * 1.1 + nz(u / 21 + k * 9, k + 5) * S.tear * .5 + R() * 3.2; const b = nz(u / 160 + k * 31, k + 9); if (b > .74) d += (b - .74) * S.tear * 9; // deeper bites
      P.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]); } };
  const a = pad, b = W - pad, c = H - pad, cut = i => S.corner[i] ? 34 + R() * 62 : 5; const k = [cut(0), cut(1), cut(2), cut(3)], j = () => .6 + R() * .8;
  edge(a + k[0], a, b - k[1], a, 0, 1, 0); edge(b - k[1], a, b, a + k[1] * j(), -.7, .7, 1); edge(b, a + k[1], b, c - k[2], -1, 0, 2); edge(b, c - k[2], b - k[2] * j(), c, -.7, -.7, 3);
  edge(b - k[2], c, a + k[3], c, 0, -1, 4); edge(a + k[3], c, a, c - k[3] * j(), .7, -.7, 5); edge(a, c - k[3], a, a + k[0], 1, 0, 6); edge(a, a + k[0], a + k[0], a, .7, .7, 7); return P; }
const trace = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
function wrap(g, text, max){ const out = []; for (const para of text.split('\n')){ if (!para.trim()){ out.push(''); continue; } let line = ''; for (const w of para.split(' ')){ const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line){ out.push(line); line = w; } else line = t; } out.push(line); } return out; }

export function paintNote(key, text){
  const S = STYLE[key], R = rng(S.seed), W = S.w, pad = 14, mx = S.burlap ? 92 : S.margin ? 138 : 92, top = S.spiral ? 150 : S.nail ? 128 : 112;
  const probe = mkCanvas(8, 8).getContext('2d'); probe.font = S.size + 'px "' + FONTS[S.who] + '", cursive'; if (S.crayon) text = text.replace(/\n*\([^)]*\)\s*$/, ''); // the picture itself is drawn below
  const lines = wrap(probe, text, W - mx - 78), digits = [];
  let hTxt = top; for (const l of lines) hTxt += l ? S.lead : S.lead * .52; const H = Math.max(S.h * .6, hTxt + (S.crayon ? 400 : 92)) | 0;
  const c = mkCanvas(W, H), g = c.getContext('2d'), P = outline(S, R, W, H, pad);
  // ---- the sheet: mottled fibre, aged toward the edges
  const q = 2, lw = Math.ceil(W / q), lh = Math.ceil(H / q), lo = mkCanvas(lw, lh), lg = lo.getContext('2d'), id = lg.createImageData(lw, lh), n1 = noiseField(R, 64), n2 = noiseField(R, 64);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++){ const X = x * q, Y = y * q; let v = (n1(X / 170, Y / 170) - .5) * 40 + (n2(X / 42, Y / 42) - .5) * 20 + (n1(X / 11 + 7, Y / 11) - .5) * 10 + (R() - .5) * 15;
    const e = Math.min(X, Y, W - X, H - Y) + (n2(X / 60, Y / 60) - .5) * 90; v -= Math.max(0, 1 - e / 120) * 52; let r = S.base[0] + v, gg = S.base[1] + v * 1.05, b = S.base[2] + v * 1.15;
    if (S.fibre){ const f = n1(X / 90, Y / 3.2) * 20 - 10; r += f; gg += f; b += f * .8; }
    if (S.burlap){ const wx = Math.abs(((X + Math.sin(Y / 40) * 2) % 9) / 9 - .5) * 2, wy = Math.abs(((Y + Math.sin(X / 50) * 2) % 9) / 9 - .5) * 2, over = ((X / 9 | 0) + (Y / 9 | 0)) & 1, t = over ? 1 - wx * wx : 1 - wy * wy; const k = .52 + t * .62; r *= k; gg *= k; b *= k; }
    const i = (y * lw + x) * 4; id.data[i] = r; id.data[i + 1] = gg; id.data[i + 2] = b; id.data[i + 3] = 255; }
  lg.putImageData(id, 0, 0); g.save(); trace(g, P); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(lo, 0, 0, W, H);
  // ---- printed rules, ledger columns or graph squares, half worn away
  g.lineWidth = 1.6; const worn = (x0, y0, x1, y1, col, a) => { g.strokeStyle = col; const L = Math.hypot(x1 - x0, y1 - y0), n = L / 26 | 0; for (let i = 0; i < n; i++){ g.globalAlpha = a * (.25 + R() * .85); g.beginPath(); g.moveTo(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); g.lineTo(x0 + (x1 - x0) * (i + 1) / n, y0 + (y1 - y0) * (i + 1) / n); g.stroke(); } g.globalAlpha = 1; };
  if (S.rules) for (let y = top + 10; y < H - 40; y += S.lead) worn(0, y, W, y, S.rules, .55);
  if (S.margin) worn(mx - 26, 0, mx - 26, H, '#b0584e', .6);
  if (S.ledger){ for (let y = top + 10; y < H; y += S.lead / 2) worn(0, y, W, y, '#7f9a86', .3); for (const x of [.12, .7, .83]) worn(W * x, 60, W * x, H, '#a8604e', .4); g.globalAlpha = .4; g.fillStyle = '#4e5a48'; g.font = 'bold 21px Georgia'; g.fillText('GRELL FEED & SEED', W * .14, 56); g.fillText('No. 0417', W * .72, 56); g.globalAlpha = 1; }
  if (S.grid){ for (let y = 0; y < H; y += 29) worn(0, y, W, y, '#6f8f9a', .28); for (let x = 0; x < W; x += 29) worn(x, 0, x, H, '#6f8f9a', .28); }
  // ---- stains under the ink
  const blot = (x, y, r, col, a, ring) => { g.save(); g.translate(x, y); g.rotate(R() * 6); g.scale(1, .65 + R() * .5); const pts = 44, off = R() * 50; g.beginPath(); for (let i = 0; i <= pts; i++){ const t = i / pts * Math.PI * 2, rr = r * (.8 + n1(Math.cos(t) * 1.6 + off, Math.sin(t) * 1.6 + off) * .42); g.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); } g.closePath();
    const gr = g.createRadialGradient(0, 0, r * .1, 0, 0, r * 1.1); gr.addColorStop(0, `rgba(${col},${a * .5})`); gr.addColorStop(.75, `rgba(${col},${a * .6})`); gr.addColorStop(1, `rgba(${col},${a})`); g.fillStyle = gr; g.fill(); if (ring){ g.strokeStyle = `rgba(${col},${a * 1.5})`; g.lineWidth = 3 + R() * 4; g.stroke(); } g.restore(); };
  g.globalCompositeOperation = 'multiply'; for (let i = 0; i < S.stains; i++) blot(R() * W, R() * H, 70 + R() * 190, i % 2 ? '120,82,38' : '96,74,46', .2 + R() * .2, R() < .75);
  if (S.grease) for (let i = 0; i < S.grease; i++) blot(R() * W, R() * H, 20 + R() * 80, '58,48,30', .3 + R() * .3, 0);
  { const x = W * (.2 + R() * .6), y = H * (.55 + R() * .3), r = 88; g.strokeStyle = 'rgba(84,50,18,.3)'; if (key === 'q' || key === 'n'){ for (let k = 0; k < 3; k++){ g.lineWidth = 2 + R() * 6; g.beginPath(); g.arc(x + R() * 4, y + R() * 4, r + R() * 5, R() * 6, R() * 6 + 4.4); g.stroke(); } } } // a cup stood here once
  g.globalCompositeOperation = 'source-over';
  // ---- handwriting: every word sits a little differently, ink thins and pools
  g.textBaseline = 'alphabetic'; let y = top; const crayon = ['#8e221b', '#2f4d8c', '#2f6b3a', '#7a4a1c', '#5b2f77'];
  for (let li = 0; li < lines.length; li++){ const l = lines[li]; if (!l){ y += S.lead * .52; continue; } const aside = /^\(/.test(l); let x = mx + (R() - .5) * 12; const slope = (R() - .5) * .014;
    const mine = !aside; g.font = mine ? S.size + 'px "' + FONTS[S.who] + '", cursive' : 'italic 25px Georgia, serif'; if (S.crayon) g.fillStyle = crayon[li % 5];
    for (let w of l.split(' ')){ const shout = S.who === 'mae' && /^[A-Z']{4,}[.,:]?$/.test(w); if (shout) w = w.toLowerCase(); g.save(); g.translate(x, y + slope * (x - mx) + (mine ? (R() - .5) * (S.burlap ? 9 : 4) : 0)); g.rotate(slope + (mine ? (R() - .5) * (S.burlap ? .06 : .02) : 0)); if (!S.crayon) g.fillStyle = mine ? S.ink : '#5a4a34'; const num = /^\d$/.test(w); // the digits that matter are gone over again and again
      const a = .74 + R() * .26; g.globalAlpha = a; g.fillText(w, 0, 0); if (S.crayon || S.burlap || num){ g.globalAlpha = a * .5; g.fillText(w, 1.4, .9); g.fillText(w, -1, 1.2); } if (num){ g.globalAlpha = .9; for (let k = 0; k < 3; k++) g.fillText(w, (R() - .5) * 3, (R() - .5) * 3); const m = g.measureText(w).width; g.strokeStyle = g.fillStyle; g.lineWidth = 2.5; for (let k = 0; k < 2; k++){ g.beginPath(); g.ellipse(m / 2, -S.size * .28, S.size * .62 + R() * 6, S.size * .56 + R() * 5, R() * .5, R(), 6.1 + R()); g.stroke(); } }
      const m = g.measureText(w + ' ').width; if (shout){ g.strokeStyle = S.ink; g.lineWidth = 2.6; for (const o of [9, 15]){ g.beginPath(); g.moveTo(-2, o + R() * 3); g.quadraticCurveTo(m / 2, o - 3 + R() * 5, m - 8, o + R() * 3); g.stroke(); } } g.restore(); if (num) digits.push([x + m / 2, y - S.size * .3]);
      if (S.drips && R() < .32){ const dx = x + R() * m * .8, len = 18 + R() * 74; g.strokeStyle = S.ink; g.lineCap = 'round'; g.globalAlpha = .75; g.lineWidth = 2 + R() * 3; g.beginPath(); g.moveTo(dx, y - 4); g.lineTo(dx + (R() - .5) * 3, y + len); g.stroke(); g.beginPath(); g.fillStyle = S.ink; g.arc(dx, y + len, 3.2 + R() * 2, 0, 7); g.fill(); }
      x += m; }
    y += S.lead; g.globalAlpha = 1; }
  if (S.crayon) drawing(g, R, W, y + 6, H);
  if (S.crayon){ g.globalCompositeOperation = 'destination-over'; g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 2600; i++){ g.fillStyle = `rgba(${S.base[0]},${S.base[1]},${S.base[2]},.5)`; g.fillRect(R() * W, R() * H, 1 + R() * 2.4, 1 + R() * 1.6); } } // wax skips over the grain
  if (S.wet) for (let i = 0; i < 3; i++){ const x = mx + R() * (W - 2 * mx), yy = top + R() * (H - top - 120), r = 34 + R() * 52; if (digits.some(([a, b]) => Math.hypot(a - x, b - yy) < 120)) continue; const s = mkCanvas(r * 2, r * 2), sg = s.getContext('2d'); sg.filter = 'blur(5px)'; sg.drawImage(c, x - r, yy - r, r * 2, r * 2, 0, 0, r * 2, r * 2); sg.filter = 'none'; sg.globalCompositeOperation = 'destination-in'; const gr = sg.createRadialGradient(r, r, r * .3, r, r, r); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, r * 2, r * 2); g.drawImage(s, x - r, yy + 2 - r); g.globalCompositeOperation = 'multiply'; blot(x, yy, r, '90,86,110', .16, 1); g.globalCompositeOperation = 'source-over'; } // where water got at the ink
  // ---- folds: a dark valley, a lit ridge and fibres worn white where they cross
  const fold = (vert, at) => { const L = vert ? H : W, p = at * (vert ? W : H); for (let i = 0; i < L; i += 5){ const w = p + Math.sin(i / 70) * 2.5 + (n1(i / 40, at * 9) - .5) * 5, a = .55 + n2(i / 30, at * 5) * .6; const put = (o, col, th) => { g.fillStyle = col; vert ? g.fillRect(w + o, i, th, 6) : g.fillRect(i, w + o, 6, th); };
      put(-15, `rgba(40,26,10,${.05 * a})`, 15); put(-6, `rgba(40,26,10,${.11 * a})`, 6); put(-1.5, `rgba(48,30,12,${.5 * a})`, 2.2); put(1, `rgba(255,248,225,${.34 * a})`, 2.4); put(3, `rgba(255,248,225,${.09 * a})`, 13); if (R() < .16) put(-3 + R() * 3, `rgba(246,238,214,${.5 + R() * .3})`, 2 + R() * 4); } };
  for (const f of S.folds) fold(false, f); if (S.vfold) fold(true, S.vfold);
  g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 16; i++){ let x = R() * W, yy = R() * H, a = R() * 6; g.strokeStyle = `rgba(70,50,24,${.1 + R() * .16})`; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x, yy); for (let k = 0; k < 7; k++){ a += (R() - .5) * 1.1; x += Math.cos(a) * 26; yy += Math.sin(a) * 26; g.lineTo(x, yy); } g.stroke(); } // fine crumpling
  for (let i = 0; i < 90; i++){ g.fillStyle = `rgba(38,28,16,${.15 + R() * .5})`; g.beginPath(); g.arc(R() * W, R() * H, .8 + R() ** 4 * 9, 0, 7); g.fill(); } // foxing and grit
  if (key === 'r' || key === 'v') for (let k = 0; k < 4; k++){ const x = W * (key === 'r' ? .8 : .12) + k * 26, yy = H * (key === 'r' ? .82 : .84) - Math.sin(k) * 14; g.fillStyle = 'rgba(66,10,6,.42)'; g.beginPath(); g.ellipse(x, yy, 13, 21, .2, 0, 7); g.fill(); g.fillStyle = 'rgba(66,10,6,.2)'; g.fillRect(x - 11, yy + 8, 21, 60 + R() * 50); } // dragged fingertips
  g.globalCompositeOperation = 'source-over'; g.restore();
  // ---- the torn rim: scorched brown inside, pale fibres outside
  g.save(); trace(g, P); g.clip(); g.filter = 'blur(9px)'; g.strokeStyle = 'rgba(52,32,12,.8)'; g.lineWidth = 20; trace(g, P); g.stroke(); g.filter = 'none'; g.strokeStyle = S.burlap ? 'rgba(170,140,96,.6)' : 'rgba(240,230,204,.75)'; g.lineWidth = 3.2; trace(g, P); g.stroke(); g.restore();
  if (S.burlap){ g.strokeStyle = 'rgba(128,102,66,.9)'; g.lineWidth = 1.7; for (let i = 0; i < 150; i++){ const [x, yy] = P[R() * P.length | 0]; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + (R() - .5) * 12, yy + (R() - .5) * 12, x + (x < W / 2 ? -1 : 1) * R() * 12 * (Math.abs(x - W / 2) > W * .4), yy + (yy < H / 2 ? -1 : 1) * R() * 12); g.stroke(); } }
  // ---- holes punched clean through
  const hole = (x, yy, r, rust) => { if (digits.some(([a, b]) => Math.hypot(a - x, b - yy) < 90)) return; if (rust){ g.globalCompositeOperation = 'source-atop'; const gr = g.createRadialGradient(x, yy, r, x, yy, r * 7); gr.addColorStop(0, 'rgba(96,40,12,.85)'); gr.addColorStop(1, 'rgba(96,40,12,0)'); g.fillStyle = gr; g.fillRect(x - r * 7, yy - r * 7, r * 14, r * 20); } g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); for (let i = 0; i <= 14; i++){ const t = i / 14 * 6.283, rr = r * (.75 + R() * .5); g.lineTo(x + Math.cos(t) * rr, yy + Math.sin(t) * rr); } g.fill(); g.globalCompositeOperation = 'source-over'; };
  if (S.nail){ hole(W * S.nail[0], H * S.nail[1] + 14, 8, 1); g.globalCompositeOperation = 'destination-out'; g.beginPath(); const x = W * S.nail[0], yy = H * S.nail[1] + 14; g.moveTo(x - 5, yy); g.lineTo(x + 3, 0); g.lineTo(x + 16, 0); g.lineTo(x + 6, yy); g.fill(); g.globalCompositeOperation = 'source-over'; } // ripped down off its nail
  if (S.spiral) for (let x = 60; x < W - 40; x += 54){ hole(x, 44, 11); if (R() < .6){ g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(x - 8, 44); g.lineTo(x - 13 + R() * 6, 0); g.lineTo(x + 15, 0); g.lineTo(x + 8, 44); g.fill(); g.globalCompositeOperation = 'source-over'; } }
  for (let i = 0; i < (S.burlap ? 5 : 2); i++) hole(W * (.1 + R() * .8), H * (S.folds[0] || .3 + R() * .5) + (R() - .5) * 8, 3 + R() * 6);
  return c;
}
// Grace's picture: Papa, very tall, beside the cage, with the river under everything
function drawing(g, R, W, y0, H){
  const cr = (pts, col, w = 8) => { for (let p = 0; p < 3; p++){ g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; g.globalAlpha = .42; g.lineWidth = w * (.6 + R() * .5); g.beginPath(); pts.forEach(([x, y], i) => { const X = x + (R() - .5) * 7, Y = y + (R() - .5) * 7; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); } g.globalAlpha = 1; };
  const b = H - 82, t = Math.max(y0, b - 330), m = W * .33, hh = b - t;
  const scrib = (x0, x1, a, z, col, w = 9) => { const pts = []; for (let i = 0; i <= 26; i++) pts.push([i % 2 ? x1 : x0, a + (z - a) * i / 26]); cr(pts, col, w); };
  cr([[60, b], [W * .3, b - 8], [W * .6, b + 6], [W - 70, b - 4]], '#2f6b3a', 10); for (let k = 0; k < 2; k++) cr(Array.from({ length: 24 }, (_, i) => [70 + i * (W - 150) / 23, b + 24 + k * 18 + (i % 2 ? 7 : -7)]), '#1c1c22', 9);
  scrib(m - 26, m + 30, t + hh * .3, t + hh * .68, '#1b1a1e', 11); cr([[m - 12, t + hh * .68], [m - 20, b]], '#1b1a1e', 12); cr([[m + 16, t + hh * .68], [m + 24, b]], '#1b1a1e', 12); // coat and legs
  cr([[m - 26, t + hh * .33], [m - 66, t + hh * .56], [m - 72, t + hh * .8]], '#1b1a1e', 9); cr([[m + 30, t + hh * .33], [m + 74, t + hh * .52], [m + 112, t + hh * .6]], '#1b1a1e', 9);
  for (const [hx, hy, s] of [[m - 72, t + hh * .8, -1], [m + 112, t + hh * .6, 1]]) for (let f = 0; f < 4; f++) cr([[hx, hy], [hx + s * (4 + f * 7), hy + 26 - f * 5]], '#1b1a1e', 5); // too many fingers, too long
  cr(Array.from({ length: 19 }, (_, i) => [m + 2 + Math.cos(i / 3) * 30, t + hh * .17 + Math.sin(i / 3) * 36]), '#1b1a1e', 6); for (const e of [-11, 13]) scrib(m + e - 6, m + e + 6, t + hh * .11, t + hh * .16, '#c9a21c', 5); cr([[m - 15, t + hh * .235], [m - 4, t + hh * .21], [m + 7, t + hh * .24], [m + 18, t + hh * .21]], '#8e221b', 6);
  const cx = W * .56, cw = 176, ct = t + hh * .4; cr([[cx, ct], [cx + cw, ct], [cx + cw, b], [cx, b], [cx, ct]], '#5a5a60', 9); for (let i = 1; i < 6; i++) cr([[cx + cw * i / 6, ct], [cx + cw * i / 6, b]], '#5a5a60', 6);
  const s = cx + cw / 2; cr(Array.from({ length: 13 }, (_, i) => [s + Math.cos(i / 1.9) * 15, ct + 58 + Math.sin(i / 1.9) * 16]), '#2f4d8c', 5); cr([[s, ct + 74], [s, b - 44], [s - 18, b - 6]], '#2f4d8c', 6); cr([[s, b - 44], [s + 18, b - 6]], '#2f4d8c', 6); cr([[s - 26, ct + 80], [s, ct + 96], [s + 26, ct + 80]], '#2f4d8c', 6); // someone small, inside
}
