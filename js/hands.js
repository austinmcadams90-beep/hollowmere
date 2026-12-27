// What Nora sees of herself: two hands in cut-off work gloves, the cuffs of a canvas coat, and whatever they are holding.
// The hand is the WebXR generic hand (MIT). Its joints arrive as a flat list; here they are threaded into real fingers so they can close on things.
export function buildHands(X){
  const { THREE, MOD, TEX, vScene, vCam, glowTex, clamp, lerp, itemMesh, NOISE_GLSL } = X;
  const box = new THREE.Box3(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FING = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'], SEG = ['-metacarpal', '-phalanx-proximal', '-phalanx-intermediate', '-phalanx-distal', '-tip'], TSEG = ['-metacarpal', '-phalanx-proximal', '-phalanx-distal', '-tip'];
  const coat = TEX.denim_fabric, hide = TEX.fabric_leather_02;

  // ---- one hand, wrist at the origin, fingers toward -z, back of the hand up
  function makeHand(){
    const o = X.SkeletonUtils.clone(MOD.hand_r.scene); o.updateMatrixWorld(true); let mesh = null; const b = {}; o.traverse(k => { if (k.isSkinnedMesh) mesh = k; b[k.name] = k; });
    const B = n => b[n] || b[n.replace(/-/g, '_')], wrist = B('wrist'), inv = wrist.matrixWorld.clone().invert();
    // which finger, how far along it, how far round the back and how far from its middle line: everything the skin needs to know
    const geo = mesh.geometry = mesh.geometry.clone(), P = geo.attributes.position, N = geo.attributes.normal, n = P.count, info = new Float32Array(n * 4), p = V(), q = V(), a = V(), d = V(), up = V(), rt = V(); const chains = [...FING.map(f => SEG.map(s => B(f + s))), TSEG.map(s => B('thumb' + s))];
    for (let i = 0; i < n; i++){ p.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); let best = 9, bs = 0, bu = 0, bl = 0;
      chains.forEach((c, ci) => { for (let k = 0; k < c.length - 1; k++){ c[k].getWorldPosition(a); c[k + 1].getWorldPosition(d).sub(a); const L = d.length(), t = clamp(q.copy(p).sub(a).dot(d) / (L * L), 0, k === c.length - 2 ? 1.5 : 1), dd = q.copy(p).sub(a).addScaledVector(d, -t).length(); if (dd < best){ best = dd; bs = k + t + (ci === 4 ? 1 : 0); up.setFromMatrixColumn(c[k].matrixWorld, 1).normalize(); rt.setFromMatrixColumn(c[k].matrixWorld, 0).normalize(); q.fromBufferAttribute(N, i); bu = q.dot(up); bl = p.clone().sub(a).dot(rt); } } });
      info[i * 4] = bs; info[i * 4 + 1] = bu; info[i * 4 + 2] = bl; info[i * 4 + 3] = best; }
    geo.setAttribute('aF', new THREE.BufferAttribute(info, 4));
    for (const c of chains){ wrist.attach(c[0]); for (let k = 0; k < c.length - 1; k++) c[k].attach(c[k + 1]); }
    const m = new THREE.MeshStandardMaterial({ map: hide.diff, normalMap: hide.nor, roughness: .74, metalness: 0 }); m.normalScale.set(.5, .5);
    m.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 aF; varying vec4 vF; varying vec3 vR;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = aF; vR = position; float glv = 1. - smoothstep(1.95, 2.1, aF.x); transformed += objectNormal * .0011 * glv;');
      sh.fragmentShader = 'varying vec4 vF; varying vec3 vR;\n' + NOISE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `
        float n1 = vn3(vR * 90.), n2 = vn3(vR * 320.), n3 = vn3(vR * 1100.); float hem = 2.02 + (n2 - .5) * .1; float glove = 1. - smoothstep(hem - .02, hem + .02, vF.x);
        vec4 lt = texture2D(map, vMapUv * 3.); vec3 leather = lt.rgb * vec3(.62, .44, .3) * (.45 + .75 * n1); leather *= 1. - .5 * smoothstep(.55, .8, vn3(vR * 40. + 7.)); leather *= 1. - .55 * smoothstep(hem - .16, hem - .09, vF.x) * smoothstep(hem, hem - .05, vF.x);
        float st = smoothstep(.0009, .0004, abs(abs(vF.z) - .0065)) * step(.35, fract(vF.x * 9.)) * step(1., vF.x); leather = mix(leather, vec3(.42, .36, .26), st * .55);
        vec3 skin = mix(vec3(.55, .315, .215), vec3(.67, .43, .32), n1); skin = mix(skin, vec3(.58, .23, .17), .45 * smoothstep(3., 4., vF.x)); // blood in the fingertips
        float cr = 0.; for (float j = 3.; j < 3.5; j += 1.) cr += exp(-pow((vF.x - j) * 13., 2.)); skin *= 1. - cr * .22 * (.5 + n2); skin *= .9 + .16 * n3; 
        float grime = smoothstep(.45, .85, vn3(vR * 60. + 11.) * .7 + n2 * .4); skin = mix(skin, vec3(.12, .085, .06), grime * .62);
        float nl = smoothstep(3.32, 3.42, vF.x) * (1. - smoothstep(4.02, 4.16, vF.x)) * smoothstep(.42, .68, vF.y) * (1. - smoothstep(.0052, .0066, abs(vF.z))); float rim = nl * (1. - nl) * 4.;
        vec3 nail = mix(vec3(.66, .43, .36), vec3(.75, .68, .56), smoothstep(3.92, 4., vF.x)); nail *= .8 + .2 * n1; skin = mix(skin, nail, nl); skin = mix(skin, vec3(.07, .045, .035), clamp(rim * .75 + smoothstep(3.98, 4.08, vF.x) * nl * .8, 0., 1.)); // dirt packed under them
        diffuseColor.rgb *= mix(skin * .5, leather * .75, glove);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(.56, .3, nl), .82, glove);').replace('#include <normal_fragment_maps>', `vec3 mapN = texture2D(normalMap, vNormalMapUv * 3.).xyz * 2. - 1.; mapN.xy *= normalScale * mix(.7, 1.5, glove); normal = normalize(tbn * mapN);`); };
    mesh.material = m; mesh.frustumCulled = false; const root = new THREE.Group(); o.matrixAutoUpdate = false; { const m0 = V().setFromMatrixPosition(chains[1][0].matrixWorld), f = V().setFromMatrixPosition(chains[1][1].matrixWorld).sub(m0).normalize(), u0 = V().setFromMatrixColumn(chains[1][0].matrixWorld, 1), r0 = f.clone().cross(u0).normalize(), u1 = r0.clone().cross(f), bs0 = new THREE.Matrix4().makeBasis(r0, u1, f.clone().negate()).setPosition(m0.addScaledVector(f, -.036)); o.updateMatrix(); o.matrix.premultiply(bs0.invert()); } o.matrixWorldNeedsUpdate = true; root.add(o);
    // ---- wrist, glove cuff and the sleeve running back off screen
    const prof = [], cl = new THREE.Group(); for (let i = 0; i <= 26; i++){ const t = i / 26; prof.push(new THREE.Vector2(.0375 + t * .026 + Math.sin(t * 31) * .0016 * (1 - t * .5) + Math.sin(t * 13 + 1) * .0022 + (i < 2 ? .003 : 0), t * .42)); } const sg = new THREE.LatheGeometry(prof, 30), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++){ const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), an = Math.atan2(z, x), k = 1 + Math.sin(an * 3 + y * 46) * .022 + Math.sin(an * 5 - y * 80) * .014; sp.setXYZ(i, x * k * .94, y, z * k * .86); } sg.computeVertexNormals(); const su = sg.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * 2.2, su.getY(i) * 3.6);
    const cm = new THREE.MeshStandardMaterial({ map: coat.diff, normalMap: coat.nor, color: 0x5d5a48, roughness: .95, side: THREE.DoubleSide }); const sl = new THREE.Mesh(sg, cm); sl.rotation.x = Math.PI / 2; sl.position.set(0, .001, .034); cl.add(sl);
    const hemR = new THREE.Mesh(new THREE.TorusGeometry(.0395, .0034, 8, 30), cm); hemR.scale.set(.94, .86, 1); hemR.position.z = .037; cl.add(hemR); const strap = new THREE.Mesh(new THREE.TorusGeometry(.0305, .0035, 8, 26), new THREE.MeshStandardMaterial({ map: hide.diff, color: 0x4a3524, roughness: .8 })); strap.scale.set(1.02, .8, 2.4); strap.position.z = .016; cl.add(strap); root.add(cl);
    const rest = {}; for (const c of chains) for (const k of c) rest[k.name] = k.quaternion.clone();
    const H = { root, mesh, chains, rest, cuff: cl, cur: null }; const qx = new THREE.Quaternion(), ax = V(1, 0, 0), ay = V(0, 1, 0);
    // pose: per finger [knuckle, middle, tip] curl in radians and a sideways spread; thumb the same with an extra turn
    H.set = pose => { H.cur = pose; chains.forEach((c, ci) => { const f = ci === 4 ? pose.t : pose.f[ci]; c.forEach((bn, k) => { bn.quaternion.copy(rest[bn.name]); if (ci === 4){ if (k < 3 && f[k]) bn.quaternion.multiply(qx.setFromAxisAngle(ax, -f[k])); if (k === 0){ bn.quaternion.multiply(qx.setFromAxisAngle(ay, f[3] || 0)); if (f[4]) bn.quaternion.multiply(qx.setFromAxisAngle(V(0, 0, 1), f[4])); } } else if (k >= 1 && k <= 3){ if (k === 1 && f[3]) bn.quaternion.multiply(qx.setFromAxisAngle(ay, f[3])); bn.quaternion.multiply(qx.setFromAxisAngle(ax, -f[k - 1])); } }); }); };
    H.mix = (a, b, k) => { const L = (p, q) => p.map((v, i) => lerp(v, q[i] ?? v, k)); H.set({ f: a.f.map((x, i) => L(x, b.f[i])), t: L(a.t, b.t) }); };
    return H;
  }
  const POSE = {
    open: { f: [[.15, .2, .1, .08], [.12, .22, .12, 0], [.16, .24, .14, -.06], [.2, .28, .16, -.14]], t: [.05, .1, .1, 0] },
    fist: { f: [[1.25, 1.45, .8, 0], [1.3, 1.5, .85, 0], [1.32, 1.5, .85, 0], [1.3, 1.45, .8, 0]], t: [.45, .55, .6, -.35, .2] },
    knife: { f: [[1.05, 1.35, .7, 0], [1.2, 1.4, .75, 0], [1.28, 1.42, .8, 0], [1.3, 1.4, .8, 0]], t: [.35, .5, .55, -.3, .25] },
    pistol: { f: [[.72, 1.05, .6, .02], [1.05, 1.3, .7, 0], [1.12, 1.35, .72, 0], [1.18, 1.35, .72, 0]], t: [.2, .2, .15, -.1, .1] },
    torch: { f: [[.95, 1.25, .75, 0], [1.05, 1.3, .8, 0], [1.1, 1.3, .8, 0], [1.12, 1.3, .8, 0]], t: [.14, .28, .34, .1, 0] },
    cradle: { f: [[.55, .75, .45, .05], [.6, .8, .5, 0], [.62, .8, .5, 0], [.62, .78, .5, -.05]], t: [.1, .15, .2, .1, 0] },
    wrist: { f: [[.5, .8, .5, .05], [.95, 1.15, .6, 0], [1.0, 1.2, .62, 0], [1.05, 1.2, .62, 0]], t: [.2, .3, .3, -.15, .1] },
  };
  const L = makeHand(), Rh = makeHand(); const left = new THREE.Group(), right = new THREE.Group(); { const mir = new THREE.Group(); mir.scale.x = -1; mir.add(L.root); left.add(mir); right.add(Rh.root); } vCam.add(left, right);
  // ---- the things in them; every weapon points down -z with its grip near the origin
  const W = {}, wpn = {}; const fit = (name, len, axis = 'z') => { const g = new THREE.Group(), o = MOD[name].scene.clone(true); box.setFromObject(o); const s = box.getSize(V()); o.scale.setScalar(len / s[axis]); box.setFromObject(o); o.position.sub(box.getCenter(V())); g.add(o); o.traverse(m => { if (m.isMesh) m.frustumCulled = false; }); return g; };
  const flashS = (s, x, y, z, g) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd090, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); f.scale.set(s, s, s); f.position.set(x, y, z); g.add(f); return f; };
  const mk = (k, inner, flash) => { const g = new THREE.Group(); g.add(inner); vCam.add(g); wpn[k] = g; g.visible = false; W[k] = { g, inner, flash: flash && flashS(...flash, g) }; return inner; };
  mk('knife', itemMesh('knife')); mk('pistol', fit('pistol', .19), [.2, 0, .032, -.15]); mk('shotgun', fit('shotgun', .74), [.32, 0, .05, -.45]);
  const hp = mk('harpoon', fit('harpoon', .86)); hp.children[0].rotation.y = Math.PI; { const u = W.harpoon.u = { uGone: { value: 0 } }; hp.traverse(m => { if (m.isMesh){ m.material = m.material.clone(); m.material.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = 'varying vec3 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position;'); sh.fragmentShader = 'varying vec3 vL; uniform float uGone;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (uGone > .5 && vL.z > .245) discard;'); }; } }); }
  const fl = mk('flare', fit('flaregun', .23), [.26, 0, .05, -.18]); fl.children[0].rotation.y = Math.PI;
  const torch = new THREE.Group(); { const blk = new THREE.MeshStandardMaterial({ color: 0x1b1d1e, metalness: .55, roughness: .42 }), worn = new THREE.MeshStandardMaterial({ color: 0x8a857c, metalness: .9, roughness: .35 }); const pr = [[0, .1], [.0165, .1], [.0175, .096], [.0175, .078], [.016, .076]]; for (let i = 0; i < 17; i++){ const z = .07 - i * .0065; pr.push([.0168, z], [.0168, z - .003], [.0155, z - .0038], [.0155, z - .006]); } pr.push([.0168, -.045], [.018, -.05], [.027, -.074], [.0285, -.078], [.0285, -.102], [.027, -.104], [.0255, -.1], [0, -.092]);
    const b = new THREE.Mesh(new THREE.LatheGeometry(pr.map(([r, z]) => new THREE.Vector2(r, -z)), 28), blk); b.rotation.x = -Math.PI / 2; const ring = new THREE.Mesh(new THREE.TorusGeometry(.0287, .0011, 6, 30), worn); ring.position.z = -.079; const sw = new THREE.Mesh(new THREE.BoxGeometry(.008, .005, .018), worn); sw.position.set(0, .0185, -.038); torch.add(b, ring, sw); torch.traverse(m => m.frustumCulled = false); } const lens = flashS(.13, 0, 0, -.1, torch); lens.material.color.set(0xfff0d0); vCam.add(torch);
  // where everything sits: weapon in view, each hand relative to the weapon (or the torch), all as [x, y, z, rx, ry, rz]
  // hands are placed by the middle of the fist: [grip x, y, z, rx, ry, rz], thumb up at rz -1.5 (right) or +1.5 (left)
  const RIG = {
    knife: { at: [.17, -.15, -.40, .42, .12, -.1], R: [0, -.004, .07, .25, .75, -1.95], rp: POSE.knife, torch: 1 },
    pistol: { at: [.115, -.105, -.40, 0, .05, 0], R: [.004, -.034, .058, -.05, .02, -1.5], rp: POSE.pistol, torch: 1 },
    shotgun: { at: [.13, -.15, -.46, .03, .1, 0], R: [.004, -.03, .12, -.35, .2, -1.35], rp: POSE.wrist, L: [0, -.022, -.13, .25, -.95, 2.8], lp: POSE.cradle },
    harpoon: { at: [.14, -.15, -.50, .03, .09, 0], R: [.004, -.045, .2, -.35, .2, -1.35], rp: POSE.wrist, L: [0, -.03, -.12, .25, -.95, 2.8], lp: POSE.cradle },
    flare: { at: [.12, -.105, -.40, .02, .05, 0], R: [.004, -.045, .075, -.1, .02, -1.5], rp: POSE.pistol, torch: 1 },
  };
  // the torch lies along the palm, thumb on top of it, fingers closing underneath; the wrist gives a little so the arm comes from below
  const TORCH = { at: [-.19, -.15, -.42, .15, -.05, 0], L: [.003, -.005, .035, -.105, -.322, 1.429], lp: POSE.torch, wrist: [.05, .2] }, GR = new THREE.Matrix4().makeTranslation(0, .03, .098);
  const eul = new THREE.Euler(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pa = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), one = V(1, 1, 1); const mat = (a, out) => out.compose(pa.set(a[0], a[1], a[2]), qa.setFromEuler(eul.set(a[3], a[4], a[5], 'YXZ')), one);
  const put = (o, parent, a) => { mat(a, m2).multiply(GR).premultiply(parent.matrix); m2.decompose(o.position, o.quaternion, o.scale); };
  let shown = 'knife', swap = 0, reachT = 0, idle = 0;
  function step(dt, s){ // s: weapon, bob, sway, reload (0..1 or -1), recoil, swing, light, cine
    idle += dt; if (s.weapon !== shown){ swap = Math.min(1, swap + dt * 6); if (swap >= 1) shown = s.weapon; } else swap = Math.max(0, swap - dt * 4.5); reachT = Math.max(0, reachT - dt * 2.1);
    const r = RIG[shown], G = W[shown], bx = Math.cos(s.bob * .5) * .01, by = Math.sin(s.bob) * .008 + Math.sin(idle * 1.5) * .0022, rl = s.reload >= 0 ? s.reload : -1, tilt = rl >= 0 ? Math.sin(Math.min(1, rl * 1.15) * Math.PI) ** .7 : 0, dn = swap * swap * .34, k = s.swing > 0 ? Math.sin((1 - s.swing) * Math.PI) : 0, big = shown === 'shotgun' || shown === 'harpoon'; for (const n in W) W[n].g.visible = n === shown;
    const a = r.at.slice(); a[0] += bx + s.sway * .1; a[1] += by - dn - tilt * (big ? .03 : .045); a[2] += s.recoil * (big ? .055 : .045); a[3] += s.recoil * (big ? .13 : .24) - s.swayP * .2 + tilt * (big ? -.3 : .42) - dn * 1.6; a[4] += s.sway * .3 + tilt * (big ? .22 : .28); a[5] += tilt * (big ? .35 : -.4);
    if (shown === 'knife'){ a[0] -= k * .23; a[1] += k * .09; a[2] -= k * .15; a[3] -= k * .55; a[4] += k * 1.1; }
    if (s.low){ a[1] -= s.low * .3; a[3] -= s.low * .7; }
    mat(a, G.g.matrix); G.g.matrix.decompose(G.g.position, G.g.quaternion, G.g.scale); put(right, G.g, r.R); if (Rh.cur !== r.rp) Rh.set(r.rp);
    // the left hand: on the fore-end, or around the torch; it does the reloading, and it is the one that reaches for things
    const re = Math.sin(reachT * Math.PI) ** .8 * (reachT > 0 ? 1 : 0); torch.visible = !!r.torch && re < .5; let base, la;
    if (r.torch){ const t = TORCH.at.slice(); t[0] += bx * .7 + s.sway * .13; t[1] += by * 1.2 - dn * .4 - (rl >= 0 ? tilt * .34 : 0) - re * .1; t[3] -= s.swayP * .25; t[4] += s.sway * .35; if (s.low) t[1] -= s.low * .3; mat(t, torch.matrix); torch.matrix.decompose(torch.position, torch.quaternion, torch.scale); base = torch; la = TORCH.L; } else { base = G.g; la = r.L; }
    put(left, base, la); const hold = r.torch && rl < 0 ? 1 - re : 0; L.cuff.rotation.set(TORCH.wrist[0] * hold, TORCH.wrist[1] * hold, 0); const lp = r.torch ? TORCH.lp : r.lp;
    if (rl >= 0){ // down to the pocket, back up with something, press it home
      const w = big ? 1 : .9, u = rl, out = u < .4 ? Math.sin(Math.min(1, u / .4) * Math.PI / 2) : 1 - Math.sin(Math.min(1, (u - .4) / .42) * Math.PI / 2), push = u > .78 ? Math.sin((u - .78) / .22 * Math.PI) * .02 : 0; const tgt = big ? [0, .0, r.R[2] - .16, .3, -.8, 2.5] : [0, -.095, .07, .35, -.7, 2.7]; put(left, G.g, tgt); left.position.y -= out * .3 * w - push; left.position.x -= out * .12; left.position.z += out * .08; L.set(POSE.cradle); }
    else if (re > 0){ left.position.lerp(pa.set(-.1, -.13 + .02 * Math.sin(reachT * 9), -.33), re); qb.setFromEuler(eul.set(.2, -.35, .75, 'YXZ')); left.quaternion.slerp(qb, re); L.mix(lp, reachT > .45 ? POSE.open : POSE.torch, re); }
    else if (L.cur !== lp) L.set(lp);
    left.visible = right.visible = true;
    lens.material.opacity = s.light ? .13 : 0; for (const n in W) if (W[n].flash){ W[n].flash.material.opacity = n === shown ? Math.min(1, s.muzzle) : 0; W[n].flash.material.rotation = Math.random() * 6; } W.harpoon.u.uGone.value = s.bolt ? 0 : 1; }
  return { step, reach(){ reachT = 1; }, RIG, TORCH, POSE, L, R: Rh, W, wpn, torch, left, right };
}
