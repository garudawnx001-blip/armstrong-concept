/* Design Envelope 4300 page + home hero (same model, same opening shot). */
(function () {
  const T = THREE, A = AFT, ease = VEase;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = $('#c'); if (!canvas) return;
  const stage = canvas.closest('.stage'), poster = stage.querySelector('.poster'), layer = stage.querySelector('.callouts');
  const isPage = !!$('#modes');
  const still = new URLSearchParams(location.search).get('still');

  /* ---- energy model (illustrative affinity-law example) ---- */
  const P100 = 7.5, RPM = 1800;
  const energy = q => { const sp = Math.sqrt(0.3 + 0.7 * q * q); return { sp, de: P100 * sp ** 3, cs: P100 * (0.6 + 0.4 * q), head: 18 * (0.3 + 0.7 * q * q) }; };

  /* ---- scene ---- */
  const st = { cut: 0, flow: 0, ex: 0, dims: 0 }, goal = { cut: 0, flow: 0, ex: 0, dims: 0 };
  let load = 0.8, spinA = 0;
  const V = Viewer({ canvas, stage, poster: still ? null : poster, preserve: !!still, autoRotate: true, onFrame, onRendered, onLive });
  const rig = new T.Group(); V.scene.add(rig);
  const pump = A.buildPump4300(); const Y0 = 2.33; pump.position.y = Y0; rig.add(pump);
  const PD = pump.userData, D = PD.dims, plane = PD.plane, parts = PD.parts;
  const F = A.mats(plane);
  // short 4" pipe spools so it reads as an in-line pump
  const galv = F.galv();
  [-1, 1].forEach(s => {
    const len = 2.6, x = s * (D.HALF + len / 2);
    const o = new T.Mesh(new T.CylinderGeometry(D.PIPE_R, D.PIPE_R, len, 40, 1, true), galv); o.rotation.z = Math.PI / 2; o.position.set(x, Y0, 0); rig.add(o);
    const i = new T.Mesh(A.inward(new T.CylinderGeometry(D.PIPE_R - 0.06, D.PIPE_R - 0.06, len, 32, 1, true)), galv); i.rotation.z = Math.PI / 2; i.position.set(x, Y0, 0); rig.add(i);
    const f = A.flange4(galv, galv); f.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; f.position.set(s * D.HALF, Y0, 0); rig.add(f);
  });
  const shadow = A.contactShadow(8.5, 5.2, 0.34, 0.42); shadow.position.y = 0.005; V.scene.add(shadow);
  const shadow2 = A.contactShadow(17, 2.4, 0.08, 0.5); shadow2.position.y = 0.004; V.scene.add(shadow2);

  // live controller screen
  const scr = A.makeScreen(); PD.screen.material = new T.MeshBasicMaterial({ map: scr.tex, clippingPlanes: [plane] });

  // flow particles (round sprites, normal blending: readable on white)
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); const t = new T.CanvasTexture(c); return t; })();
  const NF = 650, fpos = new Float32Array(NF * 3), seeds = Array.from({ length: NF }, (_, i) => (i * 0.618034) % 1);
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fpos, 3));
  const fm = new T.PointsMaterial({ color: new T.Color(0x1f6fd0).convertSRGBToLinear(), size: 0.13, map: dot, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: [plane] });
  const flow = new T.Points(fg, fm); flow.position.y = Y0; flow.frustumCulled = false; V.scene.add(flow);

  // dimension lines (drawing style)
  const dimG = new T.Group(); V.scene.add(dimG);
  const dimMat = new T.LineBasicMaterial({ color: new T.Color(0x0f1419).convertSRGBToLinear(), transparent: true, opacity: 0 });
  function dimLine(a, b, ext) { // a,b endpoints; ext: [dx,dy,dz] extension direction to object
    const P = []; const A3 = new T.Vector3(...a), B3 = new T.Vector3(...b), d = B3.clone().sub(A3).normalize(), e = new T.Vector3(...ext).normalize();
    P.push(A3, B3);
    [A3, B3].forEach(p => { P.push(p.clone().addScaledVector(e, 0.12), p.clone().addScaledVector(e, -0.75)); const t1 = p.clone().addScaledVector(d, 0.14).addScaledVector(e, 0.14), t2 = p.clone().addScaledVector(d, -0.14).addScaledVector(e, -0.14); P.push(t1, t2); });
    const g = new T.BufferGeometry().setFromPoints(P); dimG.add(new T.LineSegments(g, dimMat));
  }
  const zf = 1.75, yF = Y0 + 1.75;
  dimLine([-D.HALF, yF, zf], [D.HALF, yF, zf], [0, 1, 0]);
  dimLine([D.HALF + 1.05, Y0 - 4.5 * 0.254, zf], [D.HALF + 1.05, Y0 + 4.5 * 0.254, zf], [1, 0, 0]);
  const yM = Y0 + D.MB + D.MLEN + 1.25;
  dimLine([-D.MR, yM, 0.9], [D.MR, yM, 0.9], [0, 1, 0]);

  /* ---- callouts ---- */
  const C = Callouts(layer, document.getElementById('marks'));
  const order = ['casing', 'impeller', 'cover', 'seal', 'shaft', 'stool', 'motor', 'controller'];
  order.forEach((k, i) => { const p = parts[k]; const left = i % 2 === 1; p.co = C.add(`<b>${p.name}</b>`, '', left ? 'left' : 'right'); if (left) p.anchor.x = -Math.abs(p.anchor.x) - 0.2; });
  const dimCo = [
    { it: C.add('<b>635 mm</b>face to face', 'dim'), pos: [0, yF + 0.05, zf] },
    { it: C.add('<b>Ø 229 mm</b>Class 125 flange', 'dim'), pos: [D.HALF + 1.05, Y0 + 0.4, zf] },
    { it: C.add('<b>Ø 308 mm</b>motor, 215TC frame', 'dim'), pos: [0.4, yM + 0.05, 0.9] },
    { it: C.add('<b>8 × ⅝″ bolts</b>on 190.5 mm circle', 'dim'), pos: [-D.HALF - 0.02, Y0 + 0.86, 0.36] },
  ];
  dimCo.forEach(d => d.it.pos.set(...d.pos));
  const flowCo = [
    { it: C.add('<b>Suction</b>in on the pipe axis', 'cold'), pos: [-D.HALF - 1.6, Y0 + 0.7, 0] },
    { it: C.add('<b>Impeller eye</b>water turns up into the vanes', 'cold'), pos: [-0.2, Y0 - 0.55, 0] },
    { it: C.add('<b>Volute</b>speed becomes pressure', 'cold', 'left'), pos: [-1.0, Y0 + 0.1, -0.6] },
    { it: C.add('<b>Discharge</b>out on the same axis', 'cold'), pos: [D.HALF + 1.6, Y0 + 0.7, 0] },
  ];
  flowCo.forEach(d => d.it.pos.set(...d.pos));
  const secCo = [
    [C.add('<b>Impeller</b>closed · Ø 208 mm max', '', 'left'), [-0.55, Y0 + 0.02, 0]],
    [C.add('<b>Volute</b>ductile iron, e-coated'), [1.45, Y0 - 0.15, 0]],
    [C.add('<b>Mechanical seal</b>silicon-carbide faces', '', 'left'), [-0.28, Y0 + 1.04, 0]],
    [C.add('<b>Split coupling</b>seal change without lifting the motor'), [0.42, Y0 + 2.42, 0]],
    [C.add('<b>Permanent-magnet rotor</b>', '', 'left'), [-0.95, Y0 + D.MB + 1.6, 0]],
    [C.add('<b>Stator windings</b>'), [D.MR - 0.27, Y0 + D.MB + 2.9, 0]],
  ].map(([it, pos]) => (it.pos.set(...pos), it));

  /* ---- modes ---- */
  const CTRL_Z = D.MR + 0.32 + 0.6;
  const MODES = {
    overview: { view: { th: 0.78, ph: 1.2, target: [0, 4.9, 0], fit: 6.4 }, auto: 1 },
    dims: { view: { th: 0.0, ph: 1.4, target: [0, 4.6, 0], fit: 7.2 }, dims: 1, room: 1.2 },
    section: { view: { th: 0.3, ph: 1.32, target: [0, 4.6, 0], fit: 6.2 }, cut: 1, secLabels: 1, room: 1.15, shift: 0.17 },
    flow: { view: { th: 0.5, ph: 1.05, target: [0, 2.6, 0], fit: 5.0 }, cut: 1, flow: 1, flowLabels: 1, room: 1.3, shift: 0.16 },
    exploded: { view: { th: 0.85, ph: 1.3, target: [0, 9.3, 0], fit: 12.4 }, ex: 1, labels: order },
    control: { view: { th: 0.14, ph: 1.4, target: [0, Y0 + D.MB + 2.3, CTRL_Z], fit: 2.5 } },
  };
  let mode = 'overview', focus = null;
  function setMode(m, instant) {
    mode = m; focus = null; const M = MODES[m];
    goal.cut = M.cut || 0; goal.flow = M.flow || 0; goal.ex = M.ex || 0; goal.dims = M.dims || 0;
    const wide = stage.clientWidth >= 640, room = wide && M.room ? M.room : 1;
    V.setView(Object.assign({}, M.view, { fit: M.view.fit * room, shift: wide && M.shift ? M.shift : 0 }), instant); V.setAuto(M.auto ? 1 : 0);
    order.forEach(k => (parts[k].co.on = !!(M.labels && M.labels.includes(k))));
    dimCo.forEach(d => (d.it.on = !!M.dims)); flowCo.forEach(d => (d.it.on = !!M.flowLabels)); secCo.forEach(it => (it.on = !!M.secLabels));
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
    order.forEach(n => (parts[n].co.on = n === k));
    // final exploded position of this part
    const pos = p.home.clone().add(p.ex); const old = p.obj.position.clone(); p.obj.position.copy(pos); pump.updateMatrixWorld(true);
    box.setFromObject(p.obj); box.getBoundingSphere(sph); p.obj.position.copy(old); pump.updateMatrixWorld(true);
    V.setView({ target: [sph.center.x, sph.center.y, sph.center.z], fit: Math.max(1.4, sph.radius * 1.25) });
    $$('.parts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === k));
    C.refresh();
  }

  /* ---- per frame ---- */
  const tmp = new T.Vector3();
  function onFrame(dt, t) {
    let busy = false;
    const k = 1 - Math.exp(-dt * 3.2);
    for (const key in st) { const d = goal[key] - st[key]; if (Math.abs(d) > 1e-3) { st[key] += d * k; busy = true; } else st[key] = goal[key]; }
    const cut = ease(st.cut);
    plane.constant = cut > 0.002 ? lerp(4.2, 0.0, cut) : 999;
    // staggered explode, bottom to top
    order.forEach((n, i) => { const p = parts[n], e = ease((st.ex - i * 0.035) / (1 - 0.035 * 7)); p.obj.position.copy(p.home).addScaledVector(p.ex, e); });
    const e = energy(load);
    const spinning = st.cut > 0.01 || st.ex > 0.01;
    if (spinning) { spinA += dt * (2 + 18 * e.sp) * (1 - 0.6 * ease(st.ex)); parts.impeller.obj.rotation.y = spinA; parts.shaft.obj.rotation.y = spinA; parts.motor.obj.rotation.y = 0; }
    fm.opacity = ease(st.flow) * 0.95; dimMat.opacity = ease(st.dims);
    dimG.visible = st.dims > 0.01;
    if (st.flow > 0.01) {
      const sp = 0.08 + 0.12 * e.sp;
      for (let i = 0; i < NF; i++) { const u = (seeds[i] + t * sp) % 1; A.pumpFlowPoint(u, seeds[(i * 7) % NF], tmp, D); fpos[i * 3] = tmp.x; fpos[i * 3 + 1] = tmp.y; fpos[i * 3 + 2] = tmp.z; }
      fg.attributes.position.needsUpdate = true; busy = true;
    }
    scr.draw({ big: Math.round(RPM * e.sp).toLocaleString('en-IN') + ' rpm', rows: [['FLOW', Math.round(load * 100) + ' %'], ['POWER', e.de.toFixed(1) + ' kW'], ['MODE', 'SENSORLESS']], bar: load });
    return busy || spinning;
  }
  function onRendered(cam, w, h) {
    order.forEach(n => { const p = parts[n]; p.co.pos.copy(p.obj.position).add(p.anchor); p.co.pos.y += Y0; });
    return C.place(V, w, h, rig);
  }
  function onLive() { if (mode === 'overview') { V.setAuto(0); setTimeout(() => mode === 'overview' && V.setAuto(1), 1400); } }

  /* ---- UI ---- */
  $$('.mode').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $$('.parts button').forEach(b => b.addEventListener('click', () => focusPart(b.dataset.part)));
  const zi = $('#zin'), zo = $('#zout'), zr = $('#zreset');
  zi && zi.addEventListener('click', () => V.zoomBy(0.8)); zo && zo.addEventListener('click', () => V.zoomBy(1.25));
  zr && zr.addEventListener('click', () => focus ? focusPart(focus) : setMode(mode));
  const sl = $('#load');
  function readLoad() {
    if (!sl) return; load = +sl.value / 100; sl.style.setProperty('--p', ((sl.value - sl.min) / (sl.max - sl.min) * 100) + '%');
    const e = energy(load);
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('#vLoad', sl.value + '%'); set('#vRpm', Math.round(RPM * e.sp).toLocaleString('en-IN') + ' rpm');
    set('#vDe', e.de.toFixed(2) + ' kW'); set('#vCs', e.cs.toFixed(2) + ' kW'); set('#vSave', Math.max(0, Math.round((1 - e.de / e.cs) * 100)) + '%');
    V.invalidate();
  }
  sl && sl.addEventListener('input', readLoad); readLoad();
  if (isPage && location.hash && MODES[location.hash.slice(1)]) setMode(location.hash.slice(1), true); else setMode('overview', true);
  if (still) { stage.classList.add('still-mode'); V.setAuto(0); }
  window.__view = { V, setMode, focusPart };
})();
