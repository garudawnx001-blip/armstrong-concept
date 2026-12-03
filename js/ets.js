/* Energy Transfer Station page. */
(function () {
  const T = THREE, A = AFT, ease = VEase;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = $('#c'); if (!canvas) return;
  const stage = canvas.closest('.stage'), poster = stage.querySelector('.poster'), layer = stage.querySelector('.callouts');
  const still = new URLSearchParams(location.search).get('still');

  const st = { cut: 0, flow: 0, ex: 0 }, goal = { cut: 0, flow: 0, ex: 0 };
  const V = Viewer({ canvas, stage, poster: still ? null : poster, preserve: !!still, autoRotate: true, onFrame, onRendered, onLive, limits: { zMin: 0.3, zMax: 1.6 } });
  const ets = A.buildETS(); V.scene.add(ets);
  const U = ets.userData, D = U.dims, parts = U.parts, plane = U.plane;
  const sh = A.contactShadow(D.XR - D.XL + 3, 2 * D.ZW + 3, 0.36, 0.22); sh.position.y = 0.005; V.scene.add(sh);

  // screens
  const hmi = A.makeScreen(); U.hmi.material = new T.MeshBasicMaterial({ map: hmi.tex, clippingPlanes: [plane] });
  const pScr = U.pumps.map(p => { const s = A.makeScreen(); p.userData.screen.material = new T.MeshBasicMaterial({ map: s.tex, clippingPlanes: [plane] }); return s; });

  /* ---- counter-flow particle routes: pipe -> port -> one plate channel -> port -> pipe ---- */
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const chX = i => (U.plateX[i] + U.plateX[i + 1]) / 2;
  function hxLeg(i, yin, yout, zin, zout, zs) {
    const x = chX(i), dir = Math.sign(yout - yin);
    return [V3(D.XNZ, yin, zin), V3(D.XP0, yin, zin), V3(x, yin, zin), V3(x, yin + dir * 1.3, zs), V3(x, yout - dir * 1.3, zs), V3(x, yout, zout), V3(D.XP0, yout, zout), V3(D.XNZ, yout, zout)];
  }
  const P = U.paths, routes = [];
  const NPL = D.NPL;
  for (let i = 0; i < NPL - 1; i++) {
    const zs = ((i * 0.37) % 1 - 0.5) * (D.PW - 1.4);
    if (i % 2 === 0) routes.push({ hot: true, pts: P.priSup.concat(hxLeg(i, D.yT, D.yB, D.ZP, D.ZP, zs), P.priRet) });
    else routes.push({ hot: false, pts: P.secRet.concat(P.sucA, [V3(D.PUMP_S, D.yP, -D.PZ), V3(D.PUMP_D, D.yP, -D.PZ)], P.disA, hxLeg(i, D.yB, D.yT, -D.ZP, -D.ZP, zs), P.secSup) });
  }
  routes.forEach(r => { r.cum = [0]; for (let k = 1; k < r.pts.length; k++) r.cum.push(r.cum[k - 1] + r.pts[k].distanceTo(r.pts[k - 1])); r.len = r.cum[r.cum.length - 1]; });
  function at(r, s, out) {
    let lo = 0, hi = r.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.cum[m] <= s) lo = m; else hi = m; }
    const t = (s - r.cum[lo]) / Math.max(1e-6, r.cum[hi] - r.cum[lo]); return out.copy(r.pts[lo]).lerp(r.pts[hi], t);
  }
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.fill(); return new T.CanvasTexture(c); })();
  function makeFlow(hot) {
    const rs = routes.filter(r => r.hot === hot), n = hot ? 520 : 760, pos = new Float32Array(n * 3), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.PointsMaterial({ color: new T.Color(hot ? 0xd8424b : 0x2f7fd0).convertSRGBToLinear(), size: 0.62, map: dot, alphaTest: 0.4, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; V.scene.add(pts);
    const ps = Array.from({ length: n }, (_, i) => ({ r: rs[i % rs.length], s: ((i * 0.6180339) % 1) }));
    return { pos, g, m, ps, n };
  }
  const flows = [makeFlow(true), makeFlow(false)];

  /* ---- callouts ---- */
  const C = Callouts(layer, document.getElementById('marks'));
  const mk = (html, pos, cls, side) => { const it = C.add(html, cls, side); it.pos.set(...pos); return it; };
  const HXT = D.HXB + D.PH;
  const groups = {
    hx: [
      mk('<b>Frame plate</b>fixed · carries all four nozzles', [D.XF0 - 0.1, D.HXB + D.PH * 0.7, 3.4]),
      mk(`<b>Plate pack</b>${NPL} pressed stainless plates`, [(D.XP0 + D.XP1) / 2, HXT - 0.4, 3.0]),
      mk('<b>Pressure plate</b>slides back to open the pack', [D.XPP1, D.HXB + D.PH * 0.45, 3.6]),
      mk('<b>Tie rods</b>set the compressed pack length', [D.XPP1 + 0.6, D.HXB + 5.6, D.PW / 2 + 0.38]),
      mk('<b>Carrying bar</b>plates hang from it', [(D.XF1 + D.XCOL) / 2 + 2.2, HXT + 1.2, 0]),
      mk('<b>Support column</b>', [D.XCOL, D.HXB + D.PH * 0.3, 0.5]),
    ],
    section: [
      mk('<b>Hot channel</b>primary water, top to bottom', [chX(18), D.HXB + D.PH * 0.62, 0], 'hot'),
      mk('<b>Cold channel</b>building water, bottom to top', [chX(21), D.HXB + D.PH * 0.38, 0], 'cold'),
      mk('<b>Gasket</b>seals each channel, no mixing', [chX(26), HXT - 0.25, 0]),
    ],
    flow: [
      mk('<b>Primary supply</b>hot in from the plant', [D.XL + 1.4, D.yT, D.ZP], 'hot', 'left'),
      mk('<b>Primary return</b>cooled, back to the plant', [D.XL + 1.4, D.yB, D.ZP], 'hot', 'left'),
      mk('<b>Secondary supply</b>warmed, out to the building', [D.XL + 4.5, D.yT, -D.ZP], 'cold', 'right'),
      mk('<b>Secondary return</b>from the building', [D.XR - 1.6, D.yP, 0], 'cold'),
      mk('<b>Duty pump</b>running', [D.PX, D.yP + 8.8, -D.PZ], 'cold'),
    ],
    pumps: [
      mk('<b>Duty pump</b>running at 1,412 rpm', [D.PX, D.yP + 8.8, -D.PZ]),
      mk('<b>Standby pump</b>ready, swaps duty to share hours', [D.PX, D.yP + 8.8, D.PZ]),
      mk('<b>Check valve</b>stops back-flow through the idle pump', [D.PUMP_D - 1.25, D.yP + 0.9, D.PZ]),
      mk('<b>Isolation valve</b>service one pump while the other runs', [(D.PUMP_S + D.XSH - 1.5) / 2 + 0.1, D.yP + 2.6, D.PZ]),
    ],
    controls: [
      mk('<b>Primary control valve</b>meters hot water to hold supply temperature', [D.XL + 5.2, D.yT + 4.7, D.ZP]),
      mk('<b>Supply temperature</b>the control point', [D.XL + 4.0, D.yT + 1.7, -D.ZP]),
      mk('<b>Return temperature</b>', [D.XR - 5.2, D.yP + 1.7, 0]),
      mk('<b>Discharge pressure</b>', [D.XDH, D.yP + 2.4, 2.0]),
      mk('<b>Y-strainer</b>protects plates and pumps', [D.XSH + 3.8, D.yP - 1.0, 0]),
      mk('<b>Station controller</b>BMS-connected touch panel', [18, D.Hc + 15.9, -5.6]),
    ],
  };
  const partOrder = ['hx', 'primary', 'secondary', 'valves', 'pumps', 'panel', 'skid'];
  partOrder.forEach(k => { const p = parts[k]; p.co = C.add(`<b>${p.name}</b>`); });

  /* ---- modes ---- */
  const MODES = {
    overview: { view: { th: 0.42, ph: 1.16, target: [0, 7.6, 0], fit: 19.5 }, auto: 1 },
    hx: { view: { th: 0.92, ph: 1.28, target: [-10.8, 10.6, 0.4], fit: 11.2 }, labels: 'hx', room: 1.2, shift: 0.15 },
    section: { view: { th: 0.06, ph: 1.4, target: [-11.4, 10.2, 0], fit: 10.2 }, cut: 1, labels: 'section', room: 1.1, shift: 0.17 },
    flow: { view: { th: 0.36, ph: 1.08, target: [0, 7.5, 0], fit: 20 }, flow: 1, labels: 'flow' },
    pumps: { view: { th: Math.PI + 0.62, ph: 1.2, target: [6.5, 6.8, 0], fit: 8.8 }, flow: 1, labels: 'pumps' },
    controls: { view: { th: 0.36, ph: 1.02, target: [0, 7.5, 0], fit: 20 }, labels: 'controls' },
    exploded: { view: { th: 0.7, ph: 1.12, target: [-1.5, 10.5, 0], fit: 26 }, ex: 1, parts: 1 },
  };
  let mode = 'overview', focus = null;
  function setMode(m, instant) {
    mode = m; focus = null; const M = MODES[m];
    goal.cut = M.cut || 0; goal.flow = M.flow || 0; goal.ex = M.ex || 0;
    const wide = stage.clientWidth >= 640, room = wide && M.room ? M.room : 1;
    V.setView(Object.assign({}, M.view, { fit: M.view.fit * room, shift: wide && M.shift ? M.shift : 0 }), instant); V.setAuto(M.auto ? 1 : 0);
    Object.entries(groups).forEach(([k, list]) => list.forEach(it => (it.on = M.labels === k)));
    partOrder.forEach(k => (parts[k].co.on = !!M.parts));
    $$('.mode').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
    $$('[data-pane]').forEach(p => (p.hidden = p.dataset.pane !== m));
    $$('.parts button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    const hint = stage.querySelector('.hint'); if (hint && !instant) hint.style.opacity = 0;
    C.refresh(); V.invalidate();
  }
  const box = new T.Box3(), sph = new T.Sphere();
  function focusPart(k) {
    if (mode !== 'exploded') setMode('exploded');
    focus = k; const p = parts[k];
    partOrder.forEach(n => (parts[n].co.on = n === k));
    const old = p.obj.position.clone(); p.obj.position.copy(p.home).add(p.ex); ets.updateMatrixWorld(true);
    box.setFromObject(p.obj); box.getBoundingSphere(sph); p.obj.position.copy(old); ets.updateMatrixWorld(true);
    V.setView({ target: [sph.center.x, sph.center.y, sph.center.z], fit: clamp(sph.radius * 0.95, 4, 26) });
    $$('.parts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === k));
    C.refresh();
  }

  /* ---- per frame ---- */
  const press = U.hxParts.press, rods = U.hxParts.rods, pressHome = press.position.x;
  const rodHome = rods.children.map(r => r.position.z);
  let lastOpen = -1, spin = 0;
  const tmp = new T.Vector3();
  function onFrame(dt, t) {
    let busy = false;
    const k = 1 - Math.exp(-dt * 2.8);
    for (const key in st) { const d = goal[key] - st[key]; if (Math.abs(d) > 1e-3) { st[key] += d * k; busy = true; } else st[key] = goal[key]; }
    const cut = ease(st.cut);
    plane.constant = cut > 0.002 ? lerp(8.2, 0.0, cut) : 999;
    U.fluid.visible = st.cut > 0.02;
    // exploded / opened: rods out first, then the pack opens, then the rest lifts away
    const e = st.ex;
    const eRod = ease(e / 0.45), eOpen = ease((e - 0.25) / 0.55), eRest = ease((e - 0.1) / 0.9);
    rods.children.forEach((r, i) => { r.position.z = rodHome[i] + Math.sign(rodHome[i]) * 2.6 * eRod; r.position.y = 0; });
    press.position.x = pressHome + eOpen * ((D.XCOL - 1.0) - (D.XPP1)) ;
    if (Math.abs(eOpen - lastOpen) > 1e-4) { U.layPack(eOpen); lastOpen = eOpen; }
    ['primary', 'secondary', 'valves', 'pumps', 'panel', 'skid'].forEach((n, i) => { const p = parts[n]; p.obj.position.copy(p.home).addScaledVector(p.ex, ease((eRest - i * 0.04) / 0.8)); });
    // flow
    const f = ease(st.flow);
    flows.forEach(F => {
      F.m.opacity = f; F.g.setDrawRange(0, f > 0.01 ? F.n : 0);
      if (f > 0.01) {
        const v = 7.5 * dt;
        for (let i = 0; i < F.n; i++) { const p = F.ps[i]; p.s = (p.s * p.r.len + v) % p.r.len / p.r.len; at(p.r, p.s * p.r.len, tmp); F.pos[i * 3] = tmp.x; F.pos[i * 3 + 1] = tmp.y; F.pos[i * 3 + 2] = tmp.z; }
        F.g.attributes.position.needsUpdate = true; busy = true;
      }
    });
    // duty pump runs whenever water moves
    if (f > 0.01) { spin += dt * 16 * f; const pp = U.pumps[0].userData.parts; pp.impeller.obj.rotation.y = spin; pp.shaft.obj.rotation.y = spin; }
    const stem = U.cv.userData.stem; if (stem) stem.position.y = 2.4 + (f > 0.01 ? Math.sin(t * 0.9) * 0.08 : 0);
    hmi.draw({ title: 'STATION', big: '45.0 °C', rows: [['RETURN', '38.6 °C'], ['ΔP', '82 kPa'], ['DUTY', 'PUMP A']], bar: 0.62 });
    pScr[0].draw({ big: '1,412 rpm', rows: [['FLOW', '78 %'], ['MODE', 'DUTY']], bar: 0.78 });
    pScr[1].draw({ big: 'STANDBY', rows: [['HOURS', 'BALANCED'], ['MODE', 'AUTO']], bar: 0, led: '#e0b84b' });
    return busy;
  }
  function onRendered(cam, w, h) {
    partOrder.forEach(n => { const p = parts[n]; p.co.pos.copy(p.obj.position).add(p.anchor); });
    return C.place(V, w, h, ets);
  }
  function onLive() { if (mode === 'overview') { V.setAuto(0); setTimeout(() => mode === 'overview' && V.setAuto(1), 1400); } }

  $$('.mode').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $$('.parts button').forEach(b => b.addEventListener('click', () => focusPart(b.dataset.part)));
  const zi = $('#zin'), zo = $('#zout'), zr = $('#zreset');
  zi && zi.addEventListener('click', () => V.zoomBy(0.8)); zo && zo.addEventListener('click', () => V.zoomBy(1.25));
  zr && zr.addEventListener('click', () => focus ? focusPart(focus) : setMode(mode));
  if (location.hash && MODES[location.hash.slice(1)]) setMode(location.hash.slice(1), true); else setMode('overview', true);
  if (still) V.setAuto(0);
  window.__view = { V, setMode, focusPart };
})();
