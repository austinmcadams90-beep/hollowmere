// The things that live past the iron gate.
//   mudhounds  swim under the boardwalk with only their eyes showing, circle, then come up out of the water at you
//   the Choir  has no eyes: it hunts what it hears. Walk and it goes on singing. Run, or fire a gun, and it comes
//   the Guests move only while you are not looking, or while you have no light to look with
//   the Heart  of the Mire, under the chapel, and the three taproots that feed it
export function buildFoes(X){
  const { THREE, TS, MOD, scene, clamp, lerp, angDiff, lerpAng, SFX, SkeletonUtils, makeRigged, playClip, pinHips, bodyTurn, at, isOut, opaque, los, moveEnt, bfs, glowTex, puddleMat, siltM, growTube, drawn, rng, NOISE_GLSL, doors, dkey, TAU } = X;
  const foes = [], P = () => X.player, v = new THREE.Vector3(), box = new THREE.Box3();
  const dist = f => Math.hypot(P().x - f.x, P().y - f.y), pan = f => X.panOf(f.x, f.y);
  const tint = (R, c, rough) => { for (const o of R.meshes){ o.material = o.material.clone(); o.material.color.setRGB(...c); o.material.roughness = rough; o.material.roughnessMap = null; o.material.metalness = 0; o.material.metalnessMap = null; } };
  const base = (kind, id, x, y, hp, o) => { const f = { kind, id, x, y, hx: x, hy: y, hp, hp0: hp, a: o.a || 0, a0: o.a || 0, dead: 0, dt: 0, active: true, cool: 0, stag: 0, t: 0, ph: X.R() * 6, state: 'idle', burn: 0, hitR: .27, ht: 1.2, blood: 0x020202, ...o }; foes.push(f); scene.add(f.g); return f; };

  // ===================================================================== MUDHOUNDS
  let houndSrc = null;
  function addHound(id, x, y, o = {}){
    const src = MOD.hound, g = new THREE.Group(), tilt = new THREE.Group(), inner = new THREE.Group(), m = SkeletonUtils.clone(src.scene); inner.add(m); tilt.add(inner); g.add(tilt); inner.rotation.y = Math.PI;
    if (!houndSrc){ inner.updateMatrixWorld(true); box.setFromObject(m, true); houndSrc = { h: box.max.y - box.min.y, y: box.min.y }; } const sc = 1.12 / houndSrc.h; inner.scale.setScalar(sc); inner.position.y = -houndSrc.y * sc;
    const mixer = new THREE.AnimationMixer(m), act = mixer.clipAction(src.animations[0]); act.play(); act.time = X.R() * 2; const bones = {}, meshes = []; m.traverse(k => { if (k.isBone) bones[k.name] = k; if (k.isMesh){ k.castShadow = k.receiveShadow = true; k.frustumCulled = false; meshes.push(k); } });
    const f = base('hound', id, x, y, 4, { g, tilt, mixer, act, bones, meshes, ht: .7, hitR: .34, state: 'lurk', lvl: -.7, side: X.R() < .5 ? 1 : -1, ...o }); tint(f, [.42, .44, .40], .5);
    f.eyes = [-1, 1].map(s => { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8e6b8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); e.scale.setScalar(.075); e.position.set(s * .07, .86, .93); tilt.add(e); return e; });
    const rip = f.rip = new THREE.Mesh(new THREE.RingGeometry(.3, .36, 26), new THREE.MeshBasicMaterial({ color: 0x5a6a68, transparent: true, opacity: 0, depthWrite: false })); rip.rotation.x = -Math.PI / 2; rip.position.y = -.3; g.add(rip); return f; }
  const wade = (x, y, r) => { for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!isOut(at(Math.floor(x + a), Math.floor(y + b)))) return false; return true; };
  const prowl = (f, dx, dy) => { let m = 0; if (wade(f.x + dx, f.y, .22)){ f.x += dx; m += Math.abs(dx); } if (wade(f.x, f.y + dy, .22)){ f.y += dy; m += Math.abs(dy); } return m; };
  let packT = 0; // one of them commits at a time
  function stepHound(f, dt){
    const p = P(), d = dist(f), toP = Math.atan2(p.y - f.y, p.x - f.x), ter = at(Math.floor(f.x), Math.floor(f.y)), wet = ter === '~' || ter === '%', out = X.outdoorTile(Math.floor(p.x), Math.floor(p.y)); let mv = 0, sp = 0, want = wet ? -.74 : ter === '+' ? .08 : 0, pitch = 0;
    const go = (a, s) => { const n = prowl(f, Math.cos(a) * s * dt, Math.sin(a) * s * dt); f.a = lerpAng(f.a, a, dt * 7); mv = n / dt; sp = s; return n; };
    f.t += dt; f.cool -= dt;
    if (f.state === 'lurk'){ // just eyes, sliding along under the walk
      f.wt = (f.wt || 0) - dt; if (f.wt <= 0){ f.wt = 3 + Math.random() * 4; f.wa = Math.random() * TAU; } const home = Math.hypot(f.hx - f.x, f.hy - f.y); if (home > 3) f.wa = Math.atan2(f.hy - f.y, f.hx - f.x); if (f.wt > 1.5) go(f.wa, .35);
      if (out && d < 7.5){ f.state = 'circle'; f.t = 0; f.lead = 2.6 + Math.random() * 2.2; SFX.growl(.55, pan(f)); X.foeSound('hound', .5, f); } }
    else if (f.state === 'circle'){ const ring = 3.4, ta = toP + f.side * 1.45 - clamp((d - ring) * .55, -1, 1) * f.side; if (go(ta, 1.35) < .3 * 1.35 * dt) f.side *= -1;
      if (!out || d > 12){ f.state = 'lurk'; } else if (f.t > f.lead && packT <= 0 && los(f.x, f.y, p.x, p.y) && d < 6){ f.state = 'charge'; f.t = 0; packT = 2.4; X.foeSound('hound', 1, f); SFX.growl(.9, pan(f)); } }
    else if (f.state === 'charge'){ go(toP, 2.5); if (f.t > 3.4 || !out){ f.state = 'break'; f.t = 0; } else if (d < 1.35 && f.stag <= 0){ f.state = 'leap'; f.t = 0; f.la = toP; f.hitDone = 0; SFX.swish(); if (wet) splash(f, 1); } }
    else if (f.state === 'leap'){ const k = f.t / .55; f.a = f.la; prowl(f, Math.cos(f.la) * 2.5 * dt, Math.sin(f.la) * 2.5 * dt); mv = 2; sp = 2.6; want += Math.sin(Math.min(1, k) * Math.PI) * .75; pitch = -Math.cos(Math.min(1, k) * Math.PI) * .5; if (d < .55 && !f.hitDone && k > .25){ f.hitDone = 1; X.hurt(15, f); SFX.hit(); } if (k >= 1){ f.state = 'break'; f.t = 0; if (wet) splash(f, .7); } }
    else if (f.state === 'break'){ go(toP + Math.PI + f.side * .5, 2.2); if (f.t > 1.3){ f.state = 'circle'; f.t = 0; f.lead = 1.6 + Math.random() * 2.4; } }
    if (f.stag > 0){ f.stag -= dt; if (f.state === 'charge' || f.state === 'leap'){ f.state = 'break'; f.t = 0; } }
    const was = f.lvl; f.lvl = lerp(f.lvl, want, clamp(dt * (f.state === 'leap' ? 16 : 7), 0, 1)); if (was < -.4 && f.lvl >= -.4) splash(f, 1); if (was > -.4 && f.lvl <= -.4) splash(f, .6);
    f.g.position.set(f.x * TS, f.lvl, f.y * TS); f.g.rotation.y = lerpAng(f.g.rotation.y, Math.PI / 2 - f.a, dt * 9); const run = mv > 1.6; f.gal = (f.gal || 0) + mv * dt * 5.2; f.tilt.rotation.x = lerp(f.tilt.rotation.x, pitch + (run && f.state !== 'leap' ? Math.sin(f.gal) * .13 : 0), clamp(dt * 12, 0, 1)); f.tilt.position.y = run ? Math.abs(Math.sin(f.gal * .5)) * .07 : 0;
    f.act.timeScale = f.state === 'leap' ? .6 : clamp(mv * 2.1, .25, 5); f.mixer.update(dt); for (const e of f.eyes) e.material.opacity = (f.state === 'lurk' ? .5 : .95) * (Math.sin(X.time * 1.7 + f.ph) > .97 ? 0 : 1);
    f.rip.material.opacity = f.lvl < -.4 ? .22 * (1 - (X.time * .9 + f.ph) % 1) : 0; f.rip.scale.setScalar(1 + ((X.time * .9 + f.ph) % 1) * 2.4); f.rip.position.y = -.3 - f.lvl;
    if (mv > .8 && !wet){ f.step = (f.step || 0) + mv * dt; if (f.step > .5){ f.step = 0; SFX.stomp(clamp(.4 - d * .05, 0, .3), pan(f)); } } }
  function splash(f, k){ const s = clamp(1.1 - dist(f) / 10, 0, 1) * k; if (s > 0) SFX.splash(s * .7, pan(f)); X.burst(f.x, -.1, f.y, 0x5a6a68); X.burst(f.x, .1, f.y, 0x2a3432); }

  // ===================================================================== THE CHOIR
  function addChoir(id, x, y, o = {}){
    const big = o.big || 1, R = makeRigged('choir', (1.86 + X.R() * .14) * big), g = new THREE.Group(); g.add(R.root); tint(R, big > 1 ? [.40, .36, .35] : [.5, .52, .5], .62); R.acts.idle.time = X.R() * 12; const f = base('choir', id, x, y, 5, { g, R, state: 'sing', wind: 0, ht: 1.4 * big, ...o }); f.hp = f.hp0 = o.hp || 5; return f; }
  // every noise in the parish comes through here
  function hear(x, y, r){ for (const f of foes){ if (f.kind !== 'choir' || f.dead || !f.active || f.gone) continue; const d = Math.hypot(f.x - x, f.y - y); if (d > r * (los(f.x, f.y, x, y) ? 1 : .55) || X.areaAt(f.x, f.y) !== X.areaAt(x, y)) continue; f.nx = x; f.ny = y; if (f.state !== 'hunt' && f.state !== 'strike'){ if (f.state !== 'turn'){ f.state = 'turn'; f.t = 0; f.late = Math.random() * .5; } } else f.t = 0; } }
  function stepChoir(f, dt){
    const p = P(), R = f.R, d = dist(f), toP = Math.atan2(p.y - f.y, p.x - f.x), big = f.big || 1, inSafe = X.isSafe(p.x, p.y); let mv = 0, clip = 'idle', ts = 1, scream = 0; f.t += dt; f.cool -= dt; f.stag -= dt;
    const go = (tx, ty, s) => { let mx = tx, my = ty; if (!los(f.x, f.y, tx, ty)){ f.rep = (f.rep || 0) - dt; if (f.rep <= 0){ f.path = bfs(Math.floor(f.x), Math.floor(f.y), Math.floor(tx), Math.floor(ty)); f.rep = .35; } if (!f.path) return 0; const dd = doors[dkey(...f.path)]; if (dd && !dd.open) return 0; mx = f.path[0] + .5; my = f.path[1] + .5; }
      const dx = mx - f.x, dy = my - f.y, l = Math.hypot(dx, dy); if (l < .05) return 0; const st = Math.min(l, s * dt), ox = f.x, oy = f.y; moveEnt(f, dx / l * st, dy / l * st, .2); let m = Math.hypot(f.x - ox, f.y - oy); if (m < st * .3){ f.side = f.side || 1; moveEnt(f, -dy / l * st * f.side, dx / l * st * f.side, .2); m = Math.hypot(f.x - ox, f.y - oy); if (m < st * .3) f.side *= -1; } f.a = Math.atan2(dy, dx); mv = m / dt; return m; };
    if (d < .72 && !inSafe && (f.state === 'sing' || f.state === 'return') && Math.hypot(p.vx, p.vy) > .15){ f.state = 'turn'; f.t = .6; f.late = 0; f.nx = p.x; f.ny = p.y; } // you brushed against it
    if (f.state === 'turn'){ f.a = lerpAng(f.a, Math.atan2(f.ny - f.y, f.nx - f.x), dt * 3.5); if (f.t > .8 + f.late){ f.state = 'hunt'; f.t = 0; f.scream = .9; X.foeSound('choir', clamp(1.25 - d / 14, .25, 1), f); if (d < 6) X.scare(.5); } }
    else if (f.state === 'hunt'){ if (d < 1.5 && !inSafe && los(f.x, f.y, p.x, p.y)){ f.nx = p.x; f.ny = p.y; f.t = 0; }
      if (d < .62 && f.cool <= 0 && f.stag <= 0){ f.state = 'strike'; f.wind = .6; } else { const l = Math.hypot(f.nx - f.x, f.ny - f.y); if (l > .35 && f.stag <= 0) go(f.nx, f.ny, big > 1 ? 1.5 : 1.75); else if (f.t > 3.2){ f.state = 'return'; f.t = 0; } if (f.t > 9) f.state = 'return'; } }
    else if (f.state === 'strike'){ f.a = lerpAng(f.a, toP, dt * 5); f.wind -= dt; if (f.wind <= .12 && !f.hitDone){ f.hitDone = 1; if (d < .85 && f.stag <= 0){ X.hurt(big > 1 ? 24 : 17, f); SFX.hit(); } } if (f.wind <= -.45){ f.state = 'hunt'; f.t = 0; f.cool = .7; f.hitDone = 0; } }
    else if (f.state === 'return'){ if (f.route){ f.state = 'sing'; } else { const l = Math.hypot(f.hx - f.x, f.hy - f.y); if (l < .15 || f.t > 20){ f.state = 'sing'; } else go(f.hx, f.hy, .5); } }
    else if (f.route){ const w = f.route[f.ri = (f.ri || 0) % f.route.length]; if (Math.hypot(w[0] - f.x, w[1] - f.y) < .3){ f.rest = (f.rest || 0) + dt; if (f.rest > 2.5){ f.rest = 0; f.ri++; } } else go(w[0], w[1], .45); }
    else f.a = lerpAng(f.a, f.a0, dt * 1.5);
    const ms = mv * TS; f.scream = Math.max(0, (f.scream || 0) - dt); if (f.state === 'strike'){ if (R.cur !== 'slash'){ playClip(R, 'slash', .12, 1.1); R.acts.slash.time = 1.5; } }
    else { f.wk = mv > .05 ? .25 : (f.wk || 0) - dt; if (f.wk > 0){ clip = ms > 1.7 ? 'run' : 'walk'; ts = clip === 'run' ? clamp(ms / (1.7 * big), .7, 2) : clamp(ms / (.62 * big), .6, 1.7); } playClip(R, clip, .22, ts); }
    R.mixer.update(dt); pinHips(R); const sing = f.state === 'sing' || f.state === 'return' ? 1 : 0; f.singK = lerp(f.singK ?? 1, sing, clamp(dt * 3, 0, 1)); const t = X.time + f.ph, tw = f.state === 'turn' ? Math.sin(t * 38) * .14 : 0;
    bodyTurn(R, 'Spine01', -.1 * f.singK - (f.scream > 0 ? .4 : 0) - clamp(f.stag, 0, .4) * 1.2, 0, Math.sin(t * .9) * .07 * f.singK); bodyTurn(R, 'Head', -.28 * f.singK + Math.sin(t * 1.8) * .04 - (f.scream > 0 ? .5 + Math.sin(t * 60) * .05 : 0), tw * 2, Math.sin(t * .6) * .2 + tw);
    if (f.state === 'hunt') for (const [b, s] of [['L_Upperarm', 1], ['R_Upperarm', -1]]) bodyTurn(R, b, -.75 + Math.sin(t * 5 + s) * .2, 0, s * .15);
    if (mv > .2){ f.step = (f.step || 0) + mv * dt; if (f.step > (big > 1 ? .5 : .42)){ f.step = 0; SFX.stomp(clamp(.5 - d * .05, 0, .4) * big, pan(f)); if (big > 1 && d < 4) X.cam.shake = Math.max(X.cam.shake, .15); } }
    f.g.position.set(f.x * TS, 0, f.y * TS); f.g.rotation.y = lerpAng(f.g.rotation.y, Math.PI / 2 - f.a, dt * 7); }

  // ===================================================================== THE SUPPER GUESTS
  function addGuest(id, x, y, o = {}){
    const R = makeRigged('guest', 1.8 + X.R() * .1), g = new THREE.Group(); g.add(R.root); tint(R, [.46, .44, .4], .85); const f = base('guest', id, x, y, 4, { g, R, state: 'stand', ht: 1.3, blood: 0x6a5a34, awake: !o.seat && !o.asleep, pose0: X.R() * 14, ...o }); f.g.rotation.y = Math.PI / 2 - f.a; f.hint = 0; return f; }
  function sit(R){ for (const [s, q] of [['L_', 1], ['R_', -1]]){ bodyTurn(R, s + 'Thigh', -1.45, 0, q * .06); R.root.updateMatrixWorld(true); bodyTurn(R, s + 'Calf', 1.42, 0, 0); bodyTurn(R, s + 'Upperarm', -.55, 0, -q * .05); bodyTurn(R, s + 'Forearm', -.75, 0, 0); } }
  const watched = f => { const p = P(); if (!los(p.x, p.y, f.x, f.y)) return false; const d = dist(f); return Math.abs(angDiff(Math.atan2(f.y - p.y, f.x - p.x), p.a)) < (d < 1.4 ? 1.05 : .86) && (p.light || X.litAt(f.x, f.y) || d < .5); };
  // a held pose: the mixer skips tracks that have not changed, so the turns added on top have to be taken off by hand
  const keep = R => { R.sn = R.sn || Object.values(R.bones).map(b => [b, new THREE.Quaternion(), new THREE.Vector3()]); for (const s of R.sn){ s[1].copy(s[0].quaternion); s[2].copy(s[0].position); } }, back = R => { if (R.sn) for (const s of R.sn){ s[0].quaternion.copy(s[1]); s[0].position.copy(s[2]); } };
  const hold = (R, t) => { back(R); if (R.held !== t){ R.acts.idle.time = t + .01; R.mixer.update(0); R.acts.idle.time = t; R.mixer.update(0); keep(R); R.held = t; } };
  function stepGuest(f, dt){
    const p = P(), R = f.R, d = dist(f), t = X.time + f.ph; f.cool -= dt; f.t += dt;
    if (f.seat && !f.awake){ hold(R, f.pose0); pinHips(R); sit(R); const look = f.stare ? clamp(angDiff(Math.atan2(p.y - f.y, p.x - f.x), f.a), -1.2, 1.2) : 0; if (f.stare && !watched(f)) f.hk = lerp(f.hk || 0, look, clamp(dt * 6, 0, 1)); bodyTurn(R, 'Head', .3 - (f.stare ? .3 : 0), -(f.hk || 0), .1 * Math.sin(f.ph * 9)); R.root.position.y = -.42; f.g.position.set(f.x * TS, 0, f.y * TS); f.g.rotation.y = Math.PI / 2 - f.a; return; }
    R.root.position.y = lerp(R.root.position.y, 0, clamp(dt * 5, 0, 1));
    const saw = watched(f); let mv = 0;
    if (f.awake && !saw && f.cool <= 0 && d < 13 && !X.isSafe(p.x, p.y) && X.areaAt(f.x, f.y) === X.areaAt(p.x, p.y)){
      f.moved = 1; let mx = p.x, my = p.y, ok = 1; if (!los(f.x, f.y, p.x, p.y)){ f.rep = (f.rep || 0) - dt; if (f.rep <= 0){ f.path = bfs(Math.floor(f.x), Math.floor(f.y), Math.floor(p.x), Math.floor(p.y)); f.rep = .4; } const dd = f.path && doors[dkey(...f.path)]; if (!f.path || (dd && !dd.open)) ok = 0; else { mx = f.path[0] + .5; my = f.path[1] + .5; } }
      const dx = mx - f.x, dy = my - f.y, l = Math.hypot(dx, dy), s = (f.pace || 1.55) * dt; if (ok && l > .05 && d > .55){ const ox = f.x, oy = f.y; moveEnt(f, dx / l * Math.min(s, l), dy / l * Math.min(s, l), .2); let m = Math.hypot(f.x - ox, f.y - oy); if (m < s * .3){ f.side = f.side || 1; moveEnt(f, -dy / l * s * f.side, dx / l * s * f.side, .2); m = Math.hypot(f.x - ox, f.y - oy); if (m < s * .3) f.side *= -1; } mv = m / dt; f.a = lerpAng(f.a, Math.atan2(p.y - f.y, p.x - f.x), dt * 12); f.step = (f.step || 0) + m; if (f.step > .55){ f.step = 0; SFX.straw(clamp(.75 - d * .07, .08, .6), pan(f)); } }
      if (d < .62){ // it was behind you the whole time
        X.hurt(20, f); SFX.hit(); X.foeSound('guest', 1, f); f.cool = 3.2; f.reach = 1; if (!f.knock){ const a = Math.atan2(f.y - p.y, f.x - p.x); f.back = 1; f.x -= 0; } } }
    if (saw && f.moved){ f.moved = 0; if (d < 5){ X.scare(clamp(.75 - d * .1, .15, .6)); SFX.guest(clamp(.9 - d * .12, .2, .8), pan(f)); } f.fz = Math.random(); }
    if (mv > .05){ back(R); playClip(R, 'walk', .1, 1.9); R.mixer.update(dt); keep(R); R.held = -1; f.reach = lerp(f.reach || 0, d < 3 ? 1 : .2, clamp(dt * 4, 0, 1)); }
    else if (!f.dress){ f.dress = 1; hold(R, f.pose0); } else back(R);
    pinHips(R); const k = f.reach || 0; bodyTurn(R, 'Head', .08, 0, (f.fz ? f.fz - .5 : Math.sin(f.ph * 9) * .5) * .75); for (const [b, s] of [['L_', 1], ['R_', -1]]){ bodyTurn(R, b + 'Upperarm', -1.35 * k, 0, s * .1 * k); bodyTurn(R, b + 'Forearm', -.35 * k, 0, 0); }
    f.g.position.set(f.x * TS, 0, f.y * TS); f.g.rotation.y = lerpAng(f.g.rotation.y, Math.PI / 2 - f.a, dt * 20); }

  // ===================================================================== THE HEART OF THE MIRE
  const HX = 55.5, HY = 45; let heart = null; const taps = [];
  function pulseMat(){ const u = { uT: { value: 0 }, uHit: { value: 0 }, uGlow: { value: 1 }, uSwell: { value: .06 } }; const m = new THREE.MeshPhysicalMaterial({ color: 0x140a0a, roughness: .72, clearcoat: .12, clearcoatRoughness: .5, emissive: 0x000000 });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = 'uniform float uT, uSwell; varying vec3 vO;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = position; float bt = pow(max(0., sin(uT * 2.6)), 6.) + .6 * pow(max(0., sin(uT * 2.6 - .7)), 8.); transformed += normal * bt * uSwell;');
      sh.fragmentShader = 'uniform float uT, uHit, uGlow; varying vec3 vO;\n' + NOISE_GLSL + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float n1 = vn3(vO * 5. + 3.), n2 = vn3(vO * 11.); float vein = 1. - smoothstep(.0, .09, abs(n1 - .5)); float bt = pow(max(0., sin(uT * 2.6 - vO.y * 1.5)), 5.); totalEmissiveRadiance += vec3(.55, .035, .01) * vein * (.25 + bt * 1.5) * (.5 + n2) * uGlow + vec3(.9, .3, .1) * uHit;'); }; m.userData.u = u; return m; }
  function lump(r, seed, sx, sy, sz){ const g = new THREE.SphereGeometry(r, 64, 40), p = g.attributes.position, rr = rng(seed), c = []; for (let i = 0; i < 9; i++) c.push([new THREE.Vector3(rr() - .5, rr() - .5, rr() - .5).normalize(), .2 + rr() * .35]); for (let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let k = 1; for (const [d, a] of c) k += Math.max(0, n.dot(d) - .55) * a; k += Math.sin(n.x * 9 + seed) * Math.sin(n.y * 11) * Math.sin(n.z * 8) * .06; v.copy(n).multiplyScalar(r * k); p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); } g.computeVertexNormals(); return g; }
  function addHeart(){
    const rr = rng(404), g = new THREE.Group(), m = pulseMat(), core = new THREE.Mesh(lump(.95, 7, 1, 1.05, 1), m); core.position.y = 1.5; core.castShadow = core.receiveShadow = true; g.add(core);
    for (let i = 0; i < 26; i++){ const up = i % 2, a = i / 26 * TAU + rr(), pts = [new THREE.Vector3(Math.cos(a) * .5, 1.5 + (up ? .5 : -.5), Math.sin(a) * .5)]; for (let k = 1; k <= 5; k++){ const t = k / 5; pts.push(new THREE.Vector3(Math.cos(a + t * (rr() - .5)) * (.7 + t * (1.2 + rr() * 2.6)), up ? 2 + t * 1.1 : lerp(1, .02, Math.min(1, t * 1.6)), Math.sin(a + t * (rr() - .5)) * (.7 + t * (1.2 + rr() * 2.6)))); } g.add(growTube(pts, .05 + rr() * .1, 34)); }
    heart = base('heart', 7900, HX, HY, 32, { g, mat: m, hitR: .5, ht: 1.5, blood: 0x300403, closed: 1, still: 1 }); heart.lamp = X.addLamp(HX, HY, 1.7, 0xff3a1c, 0, 13, { flicker: 0 }); g.position.set(HX * TS, 0, HY * TS);
    [[51.6, 40.6], [59.4, 41], [55, 49.4]].forEach(([x, y], i) => { const tg = new THREE.Group(), tm = pulseMat(), sac = new THREE.Mesh(lump(.42, 20 + i, .9, 1.25, .9), tm); sac.position.y = 1.25; sac.castShadow = true; tg.add(sac);
      for (let k = 0; k < 9; k++){ const a = k / 9 * TAU, tw = 1.4 + rr(), pts = []; for (let j = 0; j <= 6; j++){ const t = j / 6, r = .2 + Math.abs(t - .42) * (.5 + rr() * .5); pts.push(new THREE.Vector3(Math.cos(a + tw * t) * r, 3.05 * (1 - t), Math.sin(a + tw * t) * r)); } tg.add(growTube(pts, .05 + rr() * .05, 30)); }
      const lash = []; for (let k = 0; k < 3; k++){ const pts = []; for (let j = 0; j <= 6; j++) pts.push(new THREE.Vector3(Math.sin(j * .9 + k) * .16, .3 + Math.sin(j / 6 * 3) * (.7 + k * .2), j / 6 * 2.7)); const L = growTube(pts, .055, 36); drawn(L, 0); tg.add(L); lash.push(L); }
      const f = base('tap', 7901 + i, x, y, 12, { g: tg, mat: tm, lash, hitR: .38, ht: 1.3, blood: 0x300403, still: 1 }); f.lamp = X.addLamp(x, y, 1.3, 0xff4422, 0, 7, { flicker: 0 }); tg.position.set(x * TS, 0, y * TS); taps.push(f); }); }
  function stepTap(f, dt){ const U = f.mat.userData.u, d = dist(f); U.uT.value += dt * (1 + (f.hp0 - f.hp) * .08); U.uHit.value = Math.max(0, U.uHit.value - dt * 3); f.lamp.base = f.dead ? 0 : 4 + 3 * Math.max(0, Math.sin(U.uT.value * 2.6)); f.cool -= dt;
    if (f.wind > 0){ f.wind -= dt; const k = clamp(1 - f.wind / .8, 0, 1); U.uGlow.value = 1 + k * 3; if (f.wind <= 0){ f.whip = .5; SFX.swish(); SFX.gurgle(.7, pan(f)); if (d < 1.7 && Math.abs(angDiff(Math.atan2(P().y - f.y, P().x - f.x), f.la)) < .5){ X.hurt(12, f); SFX.hit(); } } }
    else { U.uGlow.value = lerp(U.uGlow.value, 1, dt * 3); if (d < 1.65 && f.cool <= 0 && !(f.whip > 0)){ f.wind = .8; f.cool = 2.8; f.la = Math.atan2(P().y - f.y, P().x - f.x); } }
    f.whip = Math.max(0, (f.whip || 0) - dt); const e = f.whip > 0 ? Math.sin((1 - f.whip / .5) * Math.PI) : 0; f.lash.forEach((L, i) => { drawn(L, e); L.rotation.y = Math.PI / 2 - (f.la || 0) + (i - 1) * .22; }); }
  function stepHeart(f, dt){ const U = f.mat.userData.u; f.closed = taps.some(t => !t.dead) ? 1 : 0; U.uT.value += dt * (f.closed ? 1 : 1.9); U.uHit.value = Math.max(0, U.uHit.value - dt * 3); U.uGlow.value = lerp(U.uGlow.value, f.closed ? .35 : 2.1, dt); U.uSwell.value = f.closed ? .05 : .11; f.lamp.base = (f.closed ? 5 : 11) * (.6 + .6 * Math.max(0, Math.sin(U.uT.value * 2.6)));
    f.bt = (f.bt || 0) + dt * (f.closed ? 1 : 1.9) * 2.6; if (f.bt > TAU){ f.bt -= TAU; SFX.heart(clamp(1 - dist(f) / 14, .1, .8)); }
    if (!f.closed && !f.dead){ f.call = (f.call ?? 3) - dt; if (f.call <= 0){ f.call = 9; X.callSilt([[51.2, 47.6], [59.6, 47.8], [52, 43], [59, 43.4]], 1); SFX.roar(.6, pan(f)); X.cam.shake = .5; } } }

  // ===================================================================== SHARED
  function hit(f, d, how){ if (f.dead || (f.kind === 'heart' && f.closed)){ if (f.kind === 'heart') SFX.gurgle(.3, pan(f)); return; }
    if (f.kind === 'guest'){ f.awake = true; if (f.seat){ f.seat = 0; } if (how === 'fire') d *= 2.5; } if (f.kind === 'choir' && (f.state === 'sing' || f.state === 'return')){ d *= how === 'harpoon' || how === 'knife' ? 2 : 1; f.nx = P().x; f.ny = P().y; f.state = 'turn'; f.t = .5; f.late = 0; }
    f.hp -= d; f.stag = f.kind === 'choir' && f.big ? .2 : .42; if (f.mat) f.mat.userData.u.uHit.value = .8; f.kind === 'guest' ? SFX.straw(.7, pan(f)) : SFX.gurgle(.5, pan(f)); if (f.kind === 'hound') X.foeSound('yelp', .7, f);
    if (f.hp <= 0){ f.dead = 1; f.dt = 0; f.burn = Math.min(f.burn, 1.2); (X.flags.killed = X.flags.killed || []).push(f.id); X.stats.kills++; X.onKill(f); } }
  function stepDead(f, dt){ f.dt += dt; const t = f.dt; f.g.visible = true;
    if (f.kind === 'hound'){ f.tilt.rotation.z = lerp(f.tilt.rotation.z, 1.45 * f.side, clamp(dt * 6, 0, 1)); f.act.timeScale = Math.max(0, 1.5 - t * 2); f.mixer.update(dt); f.lvl -= dt * (t > 2 ? .35 : f.lvl < -.2 ? .4 : 0); f.g.position.y = f.lvl; f.eyes.forEach(e => e.material.opacity = Math.max(0, .8 - t)); if (t > 4.5) bye(f); }
    else if (f.kind === 'tap' || f.kind === 'heart'){ const U = f.mat.userData.u, k = clamp(t / 1.8, 0, 1); U.uGlow.value = 3 * (1 - k); U.uHit.value = Math.max(0, U.uHit.value - dt * 3); f.lamp.base = 12 * (1 - k); if (f.kind === 'tap'){ f.g.children[0].scale.setScalar(Math.max(.05, 1 - k)); f.g.children.forEach((m, i) => { if (i && m.userData.n) drawn(m, 1 - k * .75); }); if (t > 2){ f.dead = 2; f.lamp.off = 1; } } else if (t > 2) f.dead = 2; }
    else { const R = f.R; if (R.cur !== 'fall'){ playClip(R, 'fall', .18, 1.3); R.acts.fall.time = .9; } R.mixer.update(dt); pinHips(R); if (t > 2.6) R.root.position.y -= dt * .28; if (t > 5) bye(f); } }
  const bye = f => { f.dead = 2; f.g.visible = false; };
  // fire: anything can burn
  const flames = []; function flame(){ const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); scene.add(s); flames.push(s); s.visible = false; return s; } for (let i = 0; i < 36; i++) flame();
  function drawFire(list){ let n = 0; for (const [x, h, y, r, k] of list){ for (let i = 0; i < 9 && n < flames.length; i++, n++){ const s = flames[n], t = (X.time * (1.4 + i * .13) + i * .37 + x) % 1, a = i * 2.4; s.visible = true; s.position.set(x * TS + Math.cos(a) * r * (1 - t * .6), h * (.25 + (i % 3) * .38) + t * .7, y * TS + Math.sin(a) * r * (1 - t * .6)); s.scale.set(.42 * (1 - t * .6), .75 * (1 - t * .4), 1); s.material.opacity = (1 - t) * .75 * k; } } for (; n < flames.length; n++) flames[n].visible = false; }
  function step(dt){ packT -= dt; const burn = []; let hum = 0, humP = 0;
    for (const f of foes){ if (!f.active || f.gone || f.dead === 2){ f.g.visible = f.dead === 2 && f.still && dist(f) < 24; continue; }
      const d = dist(f); if (d > 24){ f.g.visible = false; if (f.lamp) f.lamp.off = 1; continue; } f.g.visible = true; if (f.lamp) f.lamp.off = 0;
      if (f.burn > 0){ f.burn -= dt; burn.push([f.x, f.ht * 1.2, f.y, .26, clamp(f.burn, 0, 1)]); if (!f.dead){ f.bt2 = (f.bt2 || 0) + dt; if (f.bt2 > .5){ f.bt2 = 0; hit(f, .55, 'fire'); } } }
      if (f.dead){ stepDead(f, dt); continue; }
      if (f.kind === 'hound') stepHound(f, dt); else if (f.kind === 'choir'){ stepChoir(f, dt); if (f.state === 'sing' || f.state === 'return'){ const h = clamp(1 - d / 11, 0, 1) ** 1.5; if (h > hum){ hum = h; humP = pan(f); } } } else if (f.kind === 'guest') stepGuest(f, dt); else if (f.kind === 'tap') stepTap(f, dt); else stepHeart(f, dt); }
    if (X.stalker.burn > 0){ const S = X.stalker; S.burn -= dt; burn.push([S.x, 2, S.y, .35, clamp(S.burn, 0, 1)]); S.bt2 = (S.bt2 || 0) + dt; if (S.bt2 > .5){ S.bt2 = 0; if (!['dormant', 'down'].includes(S.state)) X.hitStalker(.4, 1); } }
    for (const c of X.crawlers) if (c.burn > 0 && c.active && c.dead !== 2){ c.burn -= dt; burn.push([c.x, c.risen ? 1.5 : .5, c.y, .28, clamp(c.burn, 0, 1)]); c.bt2 = (c.bt2 || 0) + dt; if (c.bt2 > .5 && !c.dead){ c.bt2 = 0; X.hitCrawler(c, .5); } }
    for (const b of X.fires()) burn.push(b); drawFire(burn); X.hum(hum, humP); }
  function reset(){ packT = 0; for (const f of foes){ Object.assign(f, { x: f.hx, y: f.hy, a: f.a0, hp: f.hp0, dead: 0, dt: 0, stag: 0, cool: 0, wind: 0, whip: 0, burn: 0, t: 0, gone: 0, moved: 0, reach: 0, hk: 0, path: null, state: f.kind === 'hound' ? 'lurk' : f.kind === 'choir' ? 'sing' : 'stand' }); if (f.kind === 'hound'){ f.lvl = -.74; f.tilt.rotation.set(0, 0, 0); } if (f.kind === 'guest'){ f.seat = f.seat0; f.awake = !f.seat0 && !f.asleep; f.stare = 0; f.dress = 0; f.R.root.position.y = 0; playClip(f.R, 'idle', 0); } if (f.kind === 'choir'){ f.R.root.position.y = 0; playClip(f.R, 'idle', 0); f.ri = 0; }
      if (f.still){ f.g.children.forEach(m => { if (m.userData.n && !(f.lash || []).includes(m)) drawn(m, 1); }); f.g.children[0].scale.setScalar(1); if (f.lamp) f.lamp.off = 0; } if (f.when) f.gone = 1; f.g.visible = false; } }
  const wake = (sel, o = {}) => foes.filter(f => sel.includes(f.id)).forEach(f => { Object.assign(f, { gone: 0, awake: true, seat: 0, cool: 1.2, ...o }); });
  addHeart();
  return { foes, taps, get heart(){ return heart; }, addHound, addChoir, addGuest, hear, hit, step, reset, wake, watched, sit, hold, HX, HY };
}
