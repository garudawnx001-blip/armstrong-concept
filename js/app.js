(function () {
  const T = THREE, A = window.AFT;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const ease = x => (x = Math.max(0, Math.min(1, x)), x * x * (3 - 2 * x));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------- onboarding intro ---------------- */
  $$('.intro-word span').forEach((s, i) => s.style.setProperty('--i', i));
  const intro = $('#intro'), bar = $('#introBar');
  let introDone = false;
  function finishIntro() { if (introDone) return; introDone = true; bar.style.width = '100%'; setTimeout(() => intro.classList.add('done'), reduce ? 0 : 450); }
  setTimeout(() => (bar.style.width = '55%'), 300);
  setTimeout(finishIntro, reduce ? 200 : 2600);

  /* ---------------- energy model (illustrative) ---------------- */
  const P100 = 7.5, RPM = 1800, HEAD = 18;
  function energy(q) { const sp = Math.sqrt(0.3 + 0.7 * q * q); return { sp, de: P100 * sp ** 3, cs: P100 * (0.6 + 0.4 * q), head: HEAD * (0.3 + 0.7 * q * q) }; }

  /* ---------------- PUMP: hero + scroll story ---------------- */
  const pc = $('#pumpCanvas');
  const P = A.studio(pc, { fogNear: 26, fogFar: 70 });
  const pump = A.buildPump4300(); const Y0 = 2.33; pump.position.y = Y0; P.scene.add(pump);
  const PD = pump.userData, CLIP = PD.CLIP;
  // short 4" pipe stubs on each side (cut together with the pump)
  const pipeMat = A.MAT.galv();
  [-1, 1].forEach(s => { const g = new T.CylinderGeometry(4.5 * A.IN / 2, 4.5 * A.IN / 2, 4.2, 40, 1, true); const m = new T.Mesh(g, pipeMat); m.rotation.z = Math.PI / 2; m.position.set(s * (PD.dims.HALF + 2.35), Y0, 0); m.castShadow = true; P.scene.add(m);
    const f = A.MAT.galv(); const fl = new T.Mesh(new T.CylinderGeometry(9 * A.IN / 2, 9 * A.IN / 2, 0.24, 48), f); fl.rotation.z = Math.PI / 2; fl.position.set(s * (PD.dims.HALF + 0.36), Y0, 0); P.scene.add(fl); });
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 200);
  // controller screen
  const scr = A.makeScreen(); PD.screen.material = new T.MeshBasicMaterial({ map: scr.tex, clippingPlanes: [CLIP] });
  // flow particles
  const NF = 900, fpos = new Float32Array(NF * 3), seeds = Array.from({ length: NF }, () => Math.random());
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fpos, 3));
  const fm = new T.PointsMaterial({ color: 0x5fd3e6, size: 0.075, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
  const flow = new T.Points(fg, fm); flow.position.y = Y0; P.scene.add(flow);
  // labels
  const pl = $('#pumpLabels');
  Object.values(PD.parts).forEach(p => { const d = document.createElement('div'); d.className = 'lab'; d.innerHTML = p.label; pl.appendChild(d); p.el = d; });
  const dimLab = document.createElement('div'); dimLab.className = 'lab'; dimLab.innerHTML = '<b>635 mm</b> face to face · 4″ ANSI 125'; pl.appendChild(dimLab);
  const boltLab = document.createElement('div'); boltLab.className = 'lab'; boltLab.innerHTML = '<b>8 × ⅝″</b> on 190.5 mm bolt circle'; pl.appendChild(boltLab);

  // camera keyframes by scroll progress
  const K = [
    { p: 0.00, pos: [17.5, 10.5, 23.0], look: [0, 4.6, 0] },
    { p: 0.17, pos: [10.5, 4.6, 13.0], look: [1.0, 2.6, 0] },
    { p: 0.33, pos: [3.0, 7.5, 20.5], look: [0, 4.4, 0] },
    { p: 0.50, pos: [-3.5, 5.2, 16.5], look: [0, 2.6, 0] },
    { p: 0.66, pos: [19.0, 12.5, 26.0], look: [0, 8.2, 0] },
    { p: 0.83, pos: [-14.0, 9.0, 19.5], look: [0, 4.6, 0] },
    { p: 1.00, pos: [16.0, 9.0, 20.5], look: [0, 4.6, 0] },
  ];
  const vA = new T.Vector3(), vB = new T.Vector3(), look = new T.Vector3();
  function camAt(p, t) {
    let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
    const a = K[i], b = K[i + 1], u = ease((p - a.p) / (b.p - a.p));
    vA.fromArray(a.pos).lerp(vB.fromArray(b.pos), u); cam.position.copy(vA);
    look.fromArray(a.look).lerp(vB.fromArray(b.look), u);
    const drift = reduce ? 0 : Math.sin(t * 0.25) * 0.5; cam.position.x += drift; cam.lookAt(look);
  }
  let progress = 0, target = 0;
  const story = $('#pump');
  function readScroll() { const r = story.getBoundingClientRect(); const span = r.height - innerHeight; target = Math.max(0, Math.min(1, -r.top / span)); }
  addEventListener('scroll', readScroll, { passive: true }); readScroll();
  const steps = $$('.step'), hint = $('#scrollHint');
  let impA = 0;
  const tmp = new T.Vector3();
  function placeLabel(el, x, y, z, show, rect) { tmp.set(x, y, z).project(cam); el.classList.toggle('on', show && tmp.z < 1); el.style.left = ((tmp.x + 1) / 2 * rect.width) + 'px'; el.style.top = ((1 - tmp.y) / 2 * rect.height) + 'px'; }

  function pumpFrame(t, dt, pOverride) {
    progress = pOverride !== undefined ? pOverride : progress + (target - progress) * Math.min(1, dt * 6);
    const p = progress, step = Math.min(5, Math.floor(p * 6 + 0.02));
    steps.forEach((s, i) => s.classList.toggle('on', i === step)); if (hint) hint.style.opacity = p > 0.03 ? 0 : 1;
    camAt(p, t);
    // phases
    const cut = ease((p - 0.30) / 0.08) * (1 - ease((p - 0.62) / 0.06));
    const fl = ease((p - 0.46) / 0.06) * (1 - ease((p - 0.62) / 0.05));
    const ex = ease((p - 0.63) / 0.09) * (1 - ease((p - 0.84) / 0.08));
    CLIP.constant = cut > 0.002 ? lerp(4.5, 0.0, cut) : 999;
    Object.values(PD.parts).forEach(q => q.obj.position.copy(q.home).addScaledVector(q.ex, ex));
    // speed: full at start, follows load story at the end
    const q = p > 0.84 ? lerp(1.0, 0.55, ease((p - 0.86) / 0.1)) : 1.0;
    const e = energy(q);
    impA += dt * (reduce ? 0 : 1) * (4 + 26 * e.sp);
    PD.parts.impeller.obj.rotation.y = impA; PD.parts.shaft.obj.rotation.y = impA;
    scr.draw({ big: Math.round(RPM * e.sp).toLocaleString('en-IN') + ' rpm', rows: [['FLOW', Math.round(q * 100) + ' %'], ['POWER', e.de.toFixed(1) + ' kW'], ['MODE', 'SENSORLESS']], bar: q });
    fm.opacity = 0.9 * fl;
    if (fl > 0.01) { const sp = 0.1 + 0.18 * e.sp; for (let i = 0; i < NF; i++) { const u = (seeds[i] + t * sp) % 1; A.pumpFlowPoint(u, seeds[(i * 7) % NF], tmp, PD.dims); fpos[i * 3] = tmp.x; fpos[i * 3 + 1] = tmp.y; fpos[i * 3 + 2] = tmp.z; } fg.attributes.position.needsUpdate = true; }
    P.renderer.render(P.scene, cam);
    const rect = pc.getBoundingClientRect();
    Object.values(PD.parts).forEach(q2 => { const o = q2.obj.position, an = q2.anchor; placeLabel(q2.el, o.x + an.x, o.y + an.y + Y0, o.z + an.z, ex > 0.7, rect); });
    placeLabel(dimLab, 0, Y0 - 0.9, 1.6, step === 1, rect);
    placeLabel(boltLab, PD.dims.HALF + 0.2, Y0 + 1.3, 0.4, step === 1, rect);
  }

  function sizeTo(r, c, camera, shift) { const b = c.getBoundingClientRect(); r.setSize(b.width, b.height, false); camera.aspect = b.width / Math.max(1, b.height); camera.fov = camera.aspect < 0.8 ? 50 : 30;
    if (shift && camera.aspect > 1.1) camera.setViewOffset(b.width, b.height, -b.width * 0.2, 0, b.width, b.height); else if (shift && camera.aspect < 0.8) camera.setViewOffset(b.width, b.height, 0, b.height * 0.12, b.width, b.height); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); }
  new ResizeObserver(() => sizeTo(P.renderer, pc, cam, true)).observe(pc); sizeTo(P.renderer, pc, cam, true);

  /* ---------------- ENERGY BENCH ---------------- */
  const load = $('#load');
  function bench() {
    const q = +load.value / 100, e = energy(q);
    $('#loadVal').textContent = load.value + '%';
    $('#kSpeed').textContent = Math.round(RPM * e.sp).toLocaleString('en-IN') + ' rpm';
    $('#kHead').textContent = e.head.toFixed(1) + ' m';
    $('#kDe').textContent = e.de.toFixed(2) + ' kW'; $('#kCs').textContent = e.cs.toFixed(2) + ' kW';
    $('#kSave').textContent = Math.max(0, Math.round((1 - e.de / e.cs) * 100)) + '%';
    const W = 520, H = 320, L = 48, R = 505, Tp = 20, B = 280, x = v => L + (v - 0.3) / 0.7 * (R - L), y = v => B - v / P100 * (B - Tp);
    let d1 = '', d2 = ''; for (let i = 0; i <= 50; i++) { const v = 0.3 + 0.7 * i / 50, k = energy(v); d1 += (i ? 'L' : 'M') + x(v).toFixed(1) + ' ' + y(k.cs).toFixed(1); d2 += (i ? 'L' : 'M') + x(v).toFixed(1) + ' ' + y(k.de).toFixed(1); }
    $('#curve').innerHTML = `
      <g font-family="IBM Plex Mono, monospace" font-size="11" fill="#9ba4ad">
        ${[0, 2.5, 5, 7.5].map(v => `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" stroke="#262c33"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
        ${[0.3, 0.5, 0.7, 0.9, 1].map(v => `<text x="${x(v)}" y="${B + 18}" text-anchor="middle">${Math.round(v * 100)}%</text>`).join('')}
        <text x="${L}" y="${Tp - 6}">kW</text><text x="${R}" y="${B + 34}" text-anchor="end">flow</text>
      </g>
      <path d="${d1}" fill="none" stroke="#9ba4ad" stroke-width="2" stroke-dasharray="5 4"/>
      <path d="${d2}" fill="none" stroke="#ff4f5c" stroke-width="3"/>
      <line x1="${x(q)}" x2="${x(q)}" y1="${y(e.cs)}" y2="${y(e.de)}" stroke="#5ee08a" stroke-width="3"/>
      <circle cx="${x(q)}" cy="${y(e.de)}" r="5" fill="#ff4f5c"/><circle cx="${x(q)}" cy="${y(e.cs)}" r="4.5" fill="#9ba4ad"/>
      <text x="${x(0.33)}" y="${y(energy(0.33).cs) - 10}" font-family="IBM Plex Mono, monospace" font-size="11" fill="#9ba4ad">constant speed</text>
      <text x="${x(0.4)}" y="${y(energy(0.4).de) + 22}" font-family="IBM Plex Mono, monospace" font-size="11" fill="#ff4f5c">Design Envelope</text>`;
  }
  load.addEventListener('input', bench); bench();

  /* ---------------- numbers ---------------- */
  const nums = $$('.num');
  nums.forEach(n => { const v = +n.dataset.to; n.textContent = (n.dataset.pre || '') + v.toLocaleString('en-US'); });
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const n = e.target, v = +n.dataset.to, t0 = performance.now();
      (function step(now) { const k = ease((now - t0) / 1400); n.textContent = (n.dataset.pre || '') + Math.round(v * k).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); })(t0); }), { threshold: 0.6 });
    nums.forEach(n => io.observe(n));
  }

  /* ---------------- ENERGY TRANSFER STATION ---------------- */
  const ec = $('#etsCanvas');
  const E = A.studio(ec, { fogNear: 60, fogFar: 140 });
  const ets = A.buildETS(); E.scene.add(ets); ets.position.set(0, 0, 0);
  const ED = ets.userData, EC = ED.CLIP;
  const ecam = new T.PerspectiveCamera(32, 1, 0.1, 400); ecam.position.set(30, 22, 36);
  const ctrl = new T.OrbitControls(ecam, ec); ctrl.target.set(0, 5, 0); ctrl.enableDamping = true; ctrl.maxPolarAngle = Math.PI * 0.48; ctrl.minDistance = 18; ctrl.maxDistance = 80; ctrl.autoRotate = !reduce; ctrl.autoRotateSpeed = 0.5;
  const escr = A.makeScreen(); ED.parts.panel.obj.userData.screen.material = new T.MeshBasicMaterial({ map: escr.tex, clippingPlanes: [EC] });
  ED.parts.pumps.obj.children.forEach(p => { const s = A.makeScreen(); p.userData.screen.material = new T.MeshBasicMaterial({ map: s.tex }); p.userData._scr = s; });
  // particles along hot / cold curves
  const curves = [[ED.curves.hotIn, 0xff5a4a, 1], [ED.curves.hotOut, 0xff8a5a, -1], [ED.curves.coldIn, 0x5fb8ff, 1], [ED.curves.sucHdr, 0x5fb8ff, 1], [ED.curves.coldOut, 0x9fe0ff, -1]];
  const flows = curves.map(([c, col, dir]) => { const n = 160, arr = new Float32Array(n * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(arr, 3));
    const m = new T.PointsMaterial({ color: col, size: 0.32, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }); const pts = new T.Points(g, m); E.scene.add(pts); return { c, arr, g, m, n, dir, s: Array.from({ length: n }, () => Math.random()) }; });
  const el = $('#etsLabels');
  Object.values(ED.parts).forEach(p => { const d = document.createElement('div'); d.className = 'lab'; d.innerHTML = p.label; el.appendChild(d); p.el = d; });
  let etsMode = 'assembled', eEx = 0, eFl = 0;
  $$('[data-ets]').forEach(b => b.addEventListener('click', () => { etsMode = b.dataset.ets; $$('[data-ets]').forEach(x => x.classList.toggle('on', x === b)); }));
  new ResizeObserver(() => sizeTo(E.renderer, ec, ecam)).observe(ec); sizeTo(E.renderer, ec, ecam);
  let etsVisible = true;
  if ('IntersectionObserver' in window) new IntersectionObserver(es => (etsVisible = es[0].isIntersecting)).observe(ec);
  function etsFrame(t, dt) {
    eEx += ((etsMode === 'exploded' ? 1 : 0) - eEx) * Math.min(1, dt * 3);
    eFl += ((etsMode === 'flow' ? 1 : 0) - eFl) * Math.min(1, dt * 3);
    Object.values(ED.parts).forEach(q => q.obj.position.copy(q.home).addScaledVector(q.ex, ease(eEx)));
    flows.forEach(f => { f.m.opacity = 0.95 * ease(eFl); if (eFl > 0.01) { for (let i = 0; i < f.n; i++) { let u = (f.s[i] + t * 0.12) % 1; if (f.dir < 0) u = 1 - u; const P2 = f.c.getPointAt(u); f.arr[i * 3] = P2.x + (f.s[(i * 5) % f.n] - 0.5) * 0.5; f.arr[i * 3 + 1] = P2.y + (f.s[(i * 3) % f.n] - 0.5) * 0.5; f.arr[i * 3 + 2] = P2.z + (f.s[(i * 11) % f.n] - 0.5) * 0.5; } f.g.attributes.position.needsUpdate = true; } });
    escr.draw({ title: 'STATION', big: '7.0 °C', rows: [['RETURN', '12.4 °C'], ['ΔP', '82 kPa'], ['PUMP', 'DUTY A']], bar: 0.62 });
    ED.parts.pumps.obj.children.forEach((p, i) => p.userData._scr.draw({ big: i ? 'STANDBY' : '1,412', rows: [], bar: i ? 0 : 0.6 }));
    ctrl.update(); E.renderer.render(E.scene, ecam);
    const rect = ec.getBoundingClientRect();
    Object.values(ED.parts).forEach(q => { const o = q.obj.position, an = q.anchor; placeLabelE(q.el, o.x + an.x, o.y + an.y, o.z + an.z, eEx > 0.7, rect); });
  }
  function placeLabelE(e2, x, y, z, show, rect) { tmp.set(x, y, z).project(ecam); e2.classList.toggle('on', show && tmp.z < 1 && Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1); e2.style.left = ((tmp.x + 1) / 2 * rect.width) + 'px'; e2.style.top = ((1 - tmp.y) / 2 * rect.height) + 'px'; }

  /* ---------------- loop ---------------- */
  const clock = new T.Clock();
  function loop() { const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const r = pc.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) pumpFrame(t, dt);
    if (etsVisible) etsFrame(t, dt);
    requestAnimationFrame(loop); }
  loop();
  window.__aft = { pumpFrame, etsFrame, P, E, cam, ecam, setEts: m => { etsMode = m; } };
})();
