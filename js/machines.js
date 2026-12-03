/* Engineered machine models for the Armstrong concept site (Growthryders).
   Units: 1 scene unit = 100 mm.
   Pump: built from the published Series 4300 4x4x8 submittal (face-to-face 635 mm, 4" ANSI Class 125
   flanges, 215TC frame, max impeller 8.19 in) and ASME B16.1 Class 125 flange data
   (OD 9.00 in, bolt circle 7.50 in, 8 x 5/8 in bolts).
   ETS: an illustrative 4" packaged station: gasketed plate-and-frame exchanger, duty/standby 4300
   pumps, primary control valve, isolation, check valves, strainer, instruments, station controller.
   Requires global THREE (r128). */
(function (global) {
  const T = global.THREE;
  const IN = 0.254, MM = 0.01;

  /* ---------- materials: back faces render as hatched cut metal (section views) ---------- */
  function mat(opts, cut, plane) {
    const m = new T.MeshStandardMaterial(Object.assign({ side: T.DoubleSide, clippingPlanes: [plane] }, opts));
    m.color.convertSRGBToLinear();
    const cutCol = new T.Color(cut || 0xb9c0c6).convertSRGBToLinear();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.cutCol = { value: cutCol };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 cutCol;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if(!gl_FrontFacing){
            float h = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.09));
            diffuseColor.rgb = cutCol * (0.82 + 0.18 * h);
          }`);
    };
    return m;
  }
  function mats(plane) {
    const f = (o, c) => () => mat(o, c, plane);
    return {
      casing: f({ color: global.__neutral ? 0x3e5871 : 0xa3121f, metalness: 0.2, roughness: 0.38 }, 0xa7adb3),     // e-coated ductile iron
      motor: f({ color: global.__neutral ? 0x48657f : 0xab1523, metalness: 0.25, roughness: 0.34 }, 0xc8cdd2),
      dark: f({ color: 0x2b3036, metalness: 0.3, roughness: 0.45 }, 0xa7adb3),
      ss: f({ color: 0xdfe3e7, metalness: 1.0, roughness: 0.16 }, 0xeef0f2),          // stainless
      alu: f({ color: 0xc3c9cf, metalness: 0.9, roughness: 0.28 }, 0xe2e5e8),
      copper: f({ color: 0xb8683e, metalness: 1.0, roughness: 0.3 }, 0xd88a5e),
      sic: f({ color: 0x33373c, metalness: 0.2, roughness: 0.22 }, 0x5b5f64),
      galv: f({ color: 0x9aa3ab, metalness: 0.85, roughness: 0.36 }, 0xc4cad0),
      frame: f({ color: 0x3a4149, metalness: 0.35, roughness: 0.5 }, 0x9aa1a8),       // painted steel
      deck: f({ color: 0xc9ced3, metalness: 0.7, roughness: 0.45 }, 0xdfe2e5),
      plate: f({ color: 0xd3d8dd, metalness: 0.95, roughness: 0.22 }, 0xeef0f2),      // 316 plates
      rubber: f({ color: 0x15171a, metalness: 0.0, roughness: 0.85 }, 0x3a3d41),
      hot: f({ color: 0xb8323a, metalness: 0.25, roughness: 0.4 }, 0xe2a4a8),
      cold: f({ color: 0x2f6fae, metalness: 0.25, roughness: 0.4 }, 0xa4c2df),
      white: f({ color: 0xf1f2f3, metalness: 0.05, roughness: 0.5 }, 0xdddddd),
    };
  }

  /* ---------- geometry helpers ---------- */
  const V2 = (x, y) => new T.Vector2(x, y), V3 = (x, y, z) => new T.Vector3(x, y, z);
  function lathe(profile, seg = 72, phi = Math.PI * 2) { return new T.LatheGeometry(profile.map(p => V2(p[0], p[1])), seg, 0, phi); }
  function cyl(r, h, seg = 40, rt) { return new T.CylinderGeometry(rt === undefined ? r : rt, r, h, seg); }
  function varTube(points, rFn, tubSeg = 120, radSeg = 36) {
    const path = new T.CatmullRomCurve3(points, false, 'centripetal');
    const frames = path.computeFrenetFrames(tubSeg, false);
    const pos = [], nor = [], idx = [];
    for (let i = 0; i <= tubSeg; i++) {
      const t = i / tubSeg, P = path.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = rFn(t);
      for (let j = 0; j <= radSeg; j++) {
        const v = j / radSeg * Math.PI * 2, c = Math.cos(v), s = Math.sin(v);
        const n = new T.Vector3().addScaledVector(N, c).addScaledVector(B, s).normalize();
        pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r); nor.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < tubSeg; i++) for (let j = 0; j < radSeg; j++) { const a = i * (radSeg + 1) + j, b = a + radSeg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  // flip a geometry inside-out (for pipe bores: seen from inside they shade as metal, not as cut)
  function inward(g) {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const a = i + 3 + k, b = i + 6 + k; [p[a], p[b]] = [p[b], p[a]]; [n[a], n[b]] = [n[b], n[a]]; }
    for (let i = 0; i < n.length; i++) n[i] = -n[i];
    return g;
  }
  function mesh(g, m) { return new T.Mesh(g, m); }
  function hexBolt(len, dia, m) {
    const g = new T.Group();
    g.add(mesh(cyl(dia / 2, len, 10), m));
    const nut = mesh(new T.CylinderGeometry(dia * 0.92, dia * 0.92, dia * 0.85, 6), m); nut.position.y = len / 2 - dia * 0.4; g.add(nut);
    const nut2 = nut.clone(); nut2.position.y = -len / 2 + dia * 0.4; g.add(nut2);
    return g;
  }
  // orient a Y-up object along direction d
  const UP = V3(0, 1, 0);
  function alignY(o, d) { o.quaternion.setFromUnitVectors(UP, d.clone().normalize()); return o; }

  /* ---------- ASME B16.1 Class 125, 4 in flange (axis = local +Y, face at y=0) ---------- */
  function flange4(matBody, matBolt) {
    const OD = 9.0 * IN, BC = 7.5 * IN, TH = 0.94 * IN, BORE = 4.03 * IN, HUB = 5.31 * IN;
    const g = new T.Group();
    g.add(mesh(lathe([[BORE / 2, 0], [OD / 2, 0], [OD / 2, TH], [HUB / 2 + 0.06, TH], [HUB / 2, TH + 0.35], [BORE / 2, TH + 0.35]], 64), matBody));
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2, b = hexBolt(TH * 2.6, 0.625 * IN, matBolt);
      b.position.set(Math.cos(a) * BC / 2, TH * 0.5, Math.sin(a) * BC / 2); g.add(b);
    }
    return g;
  }

  /* ---------- bake: merge every static mesh of a part per material (fewer draw calls) ---------- */
  function bake(part) {
    part.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(part.matrixWorld).invert();
    const buckets = new Map(), drop = [];
    (function walk(o, top) { if (!top && o.userData.sub) return; visit(o); o.children.forEach(c => walk(c, false)); })(part, true);
    function visit(o) {
      if (!o.isMesh || o.isInstancedMesh || o.userData.keep || (o.material && o.material.userData.keep)) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const k = o.material.uuid; if (!buckets.has(k)) buckets.set(k, { m: o.material, gs: [] });
      buckets.get(k).gs.push(g); drop.push(o);
    }
    drop.forEach(o => o.parent.remove(o));
    // remove now-empty helper groups
    (function prune(o) { o.children.slice().forEach(prune); if (o !== part && o.type === 'Group' && o.children.length === 0 && !o.userData.keep && !o.userData.sub) o.parent.remove(o); })(part);
    buckets.forEach(({ m, gs }) => {
      let n = 0; gs.forEach(g => (n += g.attributes.position.count));
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
      gs.forEach(g => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); });
      const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(P, 3)); G.setAttribute('normal', new T.BufferAttribute(N, 3));
      G.computeBoundingSphere();
      part.add(new T.Mesh(G, m));
    });
    return part;
  }

  /* =================================================================================
     DESIGN ENVELOPE 4300 — 4x4x8 vertical in-line, 10 hp (215TC) permanent-magnet
     Origin: on the pump axis at the nozzle centreline. Flange faces at x = +/-317.5 mm.
     ================================================================================= */
  function buildPump4300(opts = {}) {
    const plane = opts.plane || new T.Plane(V3(0, 0, -1), 999);
    const F = mats(plane);
    const root = new T.Group(); root.name = 'DE4300';
    const M = { casing: F.casing(), motor: F.motor(), dark: F.dark(), ss: F.ss(), alu: F.alu(), sic: F.sic(), copper: F.copper(), galv: F.galv() };
    const parts = {};
    const add = (name, obj, explode, info, anchor) => { root.add(obj); parts[name] = Object.assign({ obj, home: obj.position.clone(), ex: V3(...explode), anchor: V3(...(anchor || [0, 0, 0])) }, info); return obj; };

    const FF = 635 * MM, HALF = FF / 2;
    const IMP_R = 8.19 * IN / 2;
    const PIPE_R = 4.5 * IN / 2;
    const BOWL_Y = -1.05;

    /* casing */
    const casing = new T.Group();
    const vp = [], a0 = Math.PI * 0.55;
    for (let i = 0; i <= 26; i++) { const t = i / 26, a = a0 + t * Math.PI * 1.92, rr = IMP_R + 0.22 + t * 0.32; vp.push(V3(Math.cos(a) * rr, 0, Math.sin(a) * rr)); }
    vp.push(V3(1.3, 0, 0.55), V3(1.9, 0, 0.12), V3(2.3, 0, 0.0));
    casing.add(mesh(varTube(vp, t => t < 0.9 ? 0.2 + t * 0.42 : 0.58, 140, 36), M.casing));
    casing.add(mesh(lathe([[0.62, -0.42], [IMP_R + 0.32, -0.42], [IMP_R + 0.52, -0.25], [IMP_R + 0.56, 0.25], [IMP_R + 0.4, 0.46], [0.9, 0.5], [0.9, 0.42], [IMP_R + 0.3, 0.38], [IMP_R + 0.44, 0.2], [IMP_R + 0.4, -0.2], [IMP_R + 0.22, -0.32], [0.62, -0.32]], 72), M.casing));
    casing.add(mesh(lathe([[0.0, BOWL_Y - 0.55], [0.95, BOWL_Y - 0.55], [1.12, BOWL_Y - 0.3], [1.1, BOWL_Y + 0.35], [0.62, -0.42], [0.55, -0.42], [1.0, BOWL_Y + 0.33], [1.02, BOWL_Y - 0.25], [0.88, BOWL_Y - 0.45], [0.0, BOWL_Y - 0.45]], 72), M.casing));
    const drain = mesh(cyl(0.12, 0.18, 6), M.galv); drain.position.set(0, BOWL_Y - 0.62, 0); casing.add(drain);
    const sp = [V3(-HALF + 0.3, 0, 0), V3(-2.2, 0, 0), V3(-1.45, -0.2, 0), V3(-1.05, BOWL_Y + 0.05, 0), V3(-0.6, BOWL_Y, 0)];
    casing.add(mesh(varTube(sp, t => PIPE_R + 0.04 + 0.12 * t, 90, 36), M.casing));
    const dn = mesh(cyl(PIPE_R + 0.05, HALF - 2.15, 40), M.casing); dn.rotation.z = Math.PI / 2; dn.position.set((HALF + 2.15) / 2 + 0.15, 0, 0); casing.add(dn);
    const fS = flange4(M.casing, M.galv); fS.rotation.z = -Math.PI / 2; fS.position.set(-HALF, 0, 0); casing.add(fS);
    const fD = flange4(M.casing, M.galv); fD.rotation.z = Math.PI / 2; fD.position.set(HALF, 0, 0); casing.add(fD);
    [-2.5, 2.5].forEach(x => { const p = mesh(cyl(0.09, 0.22, 6), M.galv); p.position.set(x, PIPE_R + 0.12, 0); casing.add(p); });
    for (let i = 0; i < 6; i++) { const rib = mesh(new T.BoxGeometry(0.08, 0.5, 0.36), M.casing); const a = i / 6 * Math.PI * 2 + 0.3; rib.position.set(Math.cos(a) * 1.0, BOWL_Y - 0.05, Math.sin(a) * 1.0); rib.rotation.y = -a; casing.add(rib); }
    casing.add(mesh(lathe([[0.55, BOWL_Y - 1.28], [1.05, BOWL_Y - 1.28], [1.05, BOWL_Y - 1.2], [0.85, BOWL_Y - 1.15], [0.7, BOWL_Y - 0.55], [0.55, BOWL_Y - 0.55]], 56), M.casing));
    add('casing', casing, [0, -1.6, 0], { name: 'Volute casing', spec: 'Ductile iron, e-coated · 4″ ANSI 125 flanges · 635 mm face to face', role: 'Turns the impeller’s speed into pressure and lines suction and discharge up on one pipe axis.' }, [0, -0.3, 1.6]);

    /* impeller */
    const imp = new T.Group();
    imp.add(mesh(lathe([[0.2, 0.18], [IMP_R, 0.12], [IMP_R, 0.16], [0.2, 0.24]], 72), M.ss));
    imp.add(mesh(lathe([[0.46, -0.22], [0.5, -0.12], [IMP_R, 0.0], [IMP_R, 0.04], [0.5, -0.08], [0.42, -0.22]], 72), M.ss));
    imp.add(mesh(lathe([[0.0, 0.24], [0.2, 0.24], [0.22, 0.0], [0.16, -0.12], [0.0, -0.14]], 40), M.ss));
    for (let i = 0; i < 7; i++) {
      const s = new T.Shape(), pts = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12, r = 0.26 + t * (IMP_R - 0.28), th = -t * 1.05; pts.push([Math.cos(th) * r, Math.sin(th) * r]); }
      s.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => s.lineTo(p[0], p[1]));
      for (let k = 12; k >= 0; k--) { const t = k / 12, r = 0.26 + t * (IMP_R - 0.28), th = -t * 1.05 + 0.07; s.lineTo(Math.cos(th) * r, Math.sin(th) * r); }
      const vane = mesh(new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 4 }), M.ss);
      vane.rotation.x = Math.PI / 2; vane.position.y = 0.17; const g = new T.Group(); g.add(vane); g.rotation.y = i / 7 * Math.PI * 2; imp.add(g);
    }
    imp.position.y = -0.02;
    add('impeller', imp, [0, 1.2, 0], { name: 'Impeller', spec: 'Closed impeller · Ø 208 mm max (8.19″)', role: 'Adds energy to the water. Its effective diameter is set in software, so one pump covers many duty points.' }, [IMP_R, 0.1, 0]);

    /* casing cover */
    const cover = new T.Group();
    cover.add(mesh(lathe([[0.18, 0.5], [IMP_R + 0.42, 0.5], [IMP_R + 0.42, 0.66], [0.6, 0.7], [0.42, 1.0], [0.42, 1.12], [0.18, 1.12]], 72), M.casing));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = hexBolt(0.4, 0.13, M.galv); b.position.set(Math.cos(a) * (IMP_R + 0.32), 0.6, Math.sin(a) * (IMP_R + 0.32)); cover.add(b); }
    add('cover', cover, [0, 1.9, 0], { name: 'Casing cover', spec: 'Ductile iron · 8 bolts · integral seal chamber', role: 'Closes the volute and holds the mechanical seal on the shaft line.' }, [IMP_R + 0.4, 0.6, 0]);

    /* mechanical seal */
    const seal = new T.Group();
    seal.add(mesh(cyl(0.3, 0.08, 40), M.sic));
    const r2 = mesh(cyl(0.28, 0.08, 40), M.sic); r2.position.y = 0.1; seal.add(r2);
    for (let k = 0; k < 5; k++) { const s2 = mesh(new T.TorusGeometry(0.22, 0.025, 6, 36), M.ss); s2.rotation.x = Math.PI / 2; s2.position.y = 0.2 + k * 0.05; seal.add(s2); }
    seal.position.y = 1.0;
    add('seal', seal, [0, 2.7, 0], { name: 'Mechanical seal', spec: 'Sintered silicon-carbide faces · stainless spring', role: 'Keeps water in where the rotating shaft leaves the casing.' }, [0.32, 0.05, 0]);

    /* shaft + coupling */
    const shaft = new T.Group();
    const sh = mesh(cyl(0.14, 2.35, 28), M.ss); sh.position.y = 1.35; shaft.add(sh);
    const cplA = mesh(cyl(0.42, 0.32, 36), M.alu); cplA.position.y = 2.25; shaft.add(cplA);
    const cplB = mesh(cyl(0.42, 0.32, 36), M.alu); cplB.position.y = 2.6; shaft.add(cplB);
    for (let i = 0; i < 4; i++) { const b = hexBolt(0.85, 0.1, M.galv); b.rotation.z = Math.PI / 2; b.position.set(i % 2 ? 0.2 : -0.2, 2.42, (i < 2 ? 1 : -1) * 0.22); shaft.add(b); }
    add('shaft', shaft, [0, 3.5, 0], { name: 'Shaft + split coupling', spec: '416 stainless shaft · high-tensile aluminium coupling', role: 'The split coupling lets the seal be replaced without lifting the motor or opening the pipework.' }, [0.45, 2.4, 0]);

    /* motor bracket */
    const stool = new T.Group();
    stool.add(mesh(lathe([[0.58, 1.12], [0.95, 1.12], [1.08, 1.22], [0.72, 1.45], [0.72, 2.75], [1.25, 3.0], [1.28, 3.12], [1.12, 3.12], [0.62, 2.85], [0.62, 1.45], [0.5, 1.22]], 72), M.casing));
    [1, -1].forEach(s => { const w = mesh(new T.BoxGeometry(0.62, 1.0, 0.05), M.dark); w.position.set(0, 2.15, s * 0.74); stool.add(w); });
    add('stool', stool, [0, 4.4, 0], { name: 'Motor bracket', spec: 'Cast iron · two guarded service windows', role: 'Carries the motor on the casing cover and gives access to the coupling and seal.' }, [0.75, 2.1, 0.7]);

    /* permanent-magnet motor */
    const motor = new T.Group();
    const MR = 12.13 * IN / 2, MB = 3.12, MLEN = 4.15;
    motor.add(mesh(lathe([[0.0, MB], [1.25, MB], [1.25, MB + 0.15], [MR, MB + 0.25], [MR, MB + MLEN - 0.25], [MR - 0.1, MB + MLEN], [0.0, MB + MLEN]], 72), M.motor));
    for (let i = 0; i < 36; i++) { const f = mesh(new T.BoxGeometry(0.05, MLEN - 0.7, 0.17), M.motor); const a = i / 36 * Math.PI * 2; f.position.set(Math.cos(a) * (MR + 0.06), MB + MLEN / 2, Math.sin(a) * (MR + 0.06)); f.rotation.y = -a; motor.add(f); }
    motor.add(mesh(lathe([[0.0, MB + MLEN], [MR + 0.1, MB + MLEN], [MR + 0.12, MB + MLEN + 0.65], [MR - 0.2, MB + MLEN + 0.85], [0.0, MB + MLEN + 0.88]], 72), M.dark));
    for (let i = 0; i < 18; i++) { const sl = mesh(new T.BoxGeometry(0.035, 0.03, 0.9), M.motor); sl.position.set(0, MB + MLEN + 0.89, 0); sl.rotation.y = i / 18 * Math.PI; motor.add(sl); }
    const eye = mesh(new T.TorusGeometry(0.2, 0.06, 10, 28), M.galv); eye.position.set(0, MB + MLEN + 1.12, 0); motor.add(eye);
    motor.add(mesh(lathe([[MR - 0.42, MB + 0.7], [MR - 0.12, MB + 0.7], [MR - 0.12, MB + MLEN - 0.7], [MR - 0.42, MB + MLEN - 0.7]], 60), M.copper));
    const rotor = mesh(cyl(MR - 0.55, MLEN - 1.5, 40), M.dark); rotor.position.y = MB + MLEN / 2; motor.add(rotor);
    for (let i = 0; i < 8; i++) { const mg = mesh(new T.BoxGeometry(0.06, MLEN - 1.6, 0.3), M.ss); const a = i / 8 * Math.PI * 2; mg.position.set(Math.cos(a) * (MR - 0.58), MB + MLEN / 2, Math.sin(a) * (MR - 0.58)); mg.rotation.y = -a; motor.add(mg); }
    const mshaft = mesh(cyl(0.16, MLEN, 20), M.ss); mshaft.position.y = MB + MLEN / 2; motor.add(mshaft);
    add('motor', motor, [0, 5.4, 0], { name: 'Permanent-magnet motor', spec: '10 hp · 215TC frame · Ø 308 mm · 1,800 rpm', role: 'Magnets on the rotor remove rotor losses, so efficiency stays high at part speed.' }, [MR + 0.1, MB + 2.2, 0]);

    /* integrated controller */
    const ctl = new T.Group();
    const W = 2.5, Hh = 2.9, D = 1.2;
    ctl.add(mesh(new T.BoxGeometry(W, Hh, D), M.dark));
    for (let i = 0; i < 11; i++) { const f = mesh(new T.BoxGeometry(0.06, Hh - 0.4, 0.38), M.alu); f.position.set(-W / 2 + 0.25 + i * 0.25, 0, -D / 2 - 0.19); ctl.add(f); }
    const scrMat = new T.MeshBasicMaterial({ color: 0x0a0d10, clippingPlanes: [plane] }); scrMat.userData.keep = true;
    const scr = new T.Mesh(new T.PlaneGeometry(1.9, 1.15), scrMat); scr.userData.keep = true;
    scr.position.set(0, 0.6, D / 2 + 0.005); ctl.add(scr);
    for (let i = 0; i < 4; i++) { const k = mesh(cyl(0.11, 0.06, 16), M.alu); k.rotation.x = Math.PI / 2; k.position.set(-0.6 + i * 0.4, -0.55, D / 2 + 0.03); ctl.add(k); }
    const ledMat = new T.MeshBasicMaterial({ color: 0x2fbf6a, clippingPlanes: [plane] }); ledMat.userData.keep = true;
    const led = new T.Mesh(new T.SphereGeometry(0.05, 10, 6), ledMat); led.position.set(1.15, 1.4, D / 2 + 0.02); ctl.add(led);
    for (let i = 0; i < 3; i++) { const g = mesh(cyl(0.12, 0.25, 6), M.galv); g.position.set(-0.8 + i * 0.8, -Hh / 2 - 0.12, 0); ctl.add(g); }
    ctl.position.set(0, MB + 2.3, MR + 0.32 + D / 2);
    add('controller', ctl, [0, 3.2, 2.6], { name: 'Integrated controller', spec: 'Sensorless variable speed · UL Type 12 / 4X', role: 'Reads power and speed to know flow and head without external sensors, and trims speed to the load.' }, [0, Hh / 2 + 0.2, 0]);

    Object.values(parts).forEach(p => bake(p.obj));
    root.userData = { parts, plane, dims: { FF, IMP_R, BOWL_Y, MB, MLEN, MR, HALF, PIPE_R }, screen: scr };
    return root;
  }

  /* flow path through the 4300 (pump-local coordinates) */
  function pumpFlowPoint(u, seed, out, d) {
    const HALF = d.HALF, BY = d.BOWL_Y, j = (seed - 0.5), k = ((seed * 9.7) % 1 - 0.5);
    if (u < 0.28) { const t = u / 0.28; out.set(-HALF - 2.4 + t * (HALF + 2.4 - 1.4), j * 0.6, k * 0.6); }
    else if (u < 0.42) { const t = (u - 0.28) / 0.14; out.set(-1.4 + t * 1.0, -t * (-BY) * 0.95 + j * 0.25, k * 0.4); }
    else if (u < 0.52) { const t = (u - 0.42) / 0.1; const r = (1 - t) * 0.5; const a = seed * 6.28; out.set(-0.4 * (1 - t) + Math.cos(a) * r * 0.6, BY + t * (-BY - 0.1), Math.sin(a) * r * 0.6); }
    else if (u < 0.8) { const t = (u - 0.52) / 0.28; const a = Math.PI * 0.55 + t * Math.PI * 1.92 + seed * 0.4; const r = 0.3 + t * (d.IMP_R + 0.3) + j * 0.1; out.set(Math.cos(a) * r, j * 0.2, Math.sin(a) * r); }
    else { const t = (u - 0.8) / 0.2; out.set(1.4 + t * (HALF + 2.4 - 1.4), j * 0.6, k * 0.6 + 0.45 * (1 - t)); }
    return out;
  }

  /* =================================================================================
     ENERGY TRANSFER STATION — packaged 4" plate heat exchanger skid
     x along the skid, y up, z across. Skid underside at y = 0.
     Primary (hot, district side) connections and secondary supply at the -x end,
     secondary return at the +x end.
     ================================================================================= */
  function buildETS() {
    const plane = new T.Plane(V3(0, 0, -1), 999);
    const F = mats(plane);
    const M = { frame: F.frame(), deck: F.deck(), plate: F.plate(), rubber: F.rubber(), hot: F.hot(), cold: F.cold(), galv: F.galv(), dark: F.dark(), alu: F.alu(), white: F.white(), casing: F.casing() };
    const root = new T.Group(); root.name = 'ETS';
    const parts = {};
    const add = (name, obj, ex, info, anchor) => { root.add(obj); parts[name] = Object.assign({ obj, home: obj.position.clone(), ex: V3(...ex), anchor: V3(...(anchor || [0, 0, 0])) }, info); return obj; };

    const R = 4.5 * IN / 2, BR = 1.5, WALL = 0.06;
    const Hc = 1.5, XL = -22.5, XR = 22.5, ZW = 7.4;
    const HXB = 2.1, PH = 16, PW = 6, NPL = 41, PITCH = 0.12, ZP = 1.8;
    const yB = HXB + 1.75, yT = HXB + PH - 1.75, yP = yB;
    const XF0 = -15.6, XF1 = -15.0, XP0 = XF1 + 0.06, XP1 = XP0 + NPL * PITCH, XPP0 = XP1 + 0.04, XPP1 = XPP0 + 0.5, XCOL = -5.0;
    const XNZ = XF0 - 1.25;                        // nozzle flange face
    const PX = 6, PZ = 4, HALF = 3.175;            // pumps (rotated 180°: suction faces +x)
    const XSH = 13.5, XDH = -2.5, ZRUN = -6;       // suction header, discharge header, discharge run line
    const PUMP_S = PX + HALF + 0.3, PUMP_D = PX - HALF - 0.3;

    /* ---- pipe builder: orthogonal polyline -> straight spools + long-radius elbows, with real bore ---- */
    function pipeRun(pts, m, grp) {
      const P = pts.map(p => V3(...p)), path = [];
      const segs = []; // straight segments [a,b]
      let start = P[0].clone();
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i].clone().sub(P[i - 1]).normalize(), b = P[i + 1].clone().sub(P[i]).normalize();
        const S = P[i].clone().addScaledVector(a, -BR), E = P[i].clone().addScaledVector(b, BR), C = S.clone().addScaledVector(b, BR);
        segs.push([start, S]); path.push(start.clone(), S.clone());
        // elbow: quarter torus mapped with basis (u = -b, v = a)
        const u = b.clone().negate(), v = a.clone(), w = new T.Vector3().crossVectors(u, v);
        const basis = new T.Matrix4().makeBasis(u, v, w).setPosition(C);
        const eo = mesh(new T.TorusGeometry(BR, R, 20, 18, Math.PI / 2), m); eo.applyMatrix4(basis); grp.add(eo);
        const ei = mesh(inward(new T.TorusGeometry(BR, R - WALL, 16, 18, Math.PI / 2)), m); ei.applyMatrix4(basis); grp.add(ei);
        for (let k = 1; k < 6; k++) { const t = k / 6 * Math.PI / 2; path.push(C.clone().addScaledVector(u, Math.cos(t) * BR).addScaledVector(v, Math.sin(t) * BR)); }
        start = E;
      }
      segs.push([start, P[P.length - 1].clone()]); path.push(start.clone(), P[P.length - 1].clone());
      segs.forEach(([a, b]) => {
        const d = b.clone().sub(a), L = d.length(); if (L < 1e-3) return;
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const o = alignY(mesh(new T.CylinderGeometry(R, R, L, 32, 1, true), m), d); o.position.copy(mid); grp.add(o);
        const ii = alignY(mesh(inward(new T.CylinderGeometry(R - WALL, R - WALL, L, 24, 1, true)), m), d); ii.position.copy(mid); grp.add(ii);
      });
      return path;
    }
    // inline helpers, all placed on a straight run at point p with axis d
    function pipeFlange(grp, p, d, m) { const f = alignY(flange4(m, M.galv), V3(...d)); f.position.copy(V3(...p)); grp.add(f); return f; }
    function butterfly(grp, p, d) { // wafer body between two flanges, lever with notch plate
      const g = new T.Group(); const ax = V3(...d).normalize();
      g.add(mesh(cyl(R + 0.42, 0.55, 36), M.dark));
      const disc = mesh(cyl(R - 0.04, 0.05, 28), M.alu); disc.rotation.x = Math.PI / 2; g.add(disc);
      const neck = mesh(cyl(0.16, 1.2, 14), M.dark); neck.rotation.x = Math.PI / 2; neck.position.z = R + 0.9; g.add(neck);
      const notch = mesh(new T.CylinderGeometry(0.9, 0.9, 0.06, 24, 1, false, 0, Math.PI / 2), M.galv); notch.rotation.x = Math.PI / 2; notch.position.z = R + 1.5; g.add(notch);
      const lever = mesh(new T.BoxGeometry(0.2, 2.4, 0.14), M.casing); lever.position.set(0, 1.0, R + 1.65); lever.rotation.z = -0.15; g.add(lever);
      const f1 = flange4(M.galv, M.galv); f1.position.y = 0.28; g.add(f1);
      const f2 = flange4(M.galv, M.galv); f2.rotation.x = Math.PI; f2.position.y = -0.28; g.add(f2);
      alignY(g, ax);
      // keep the stem pointing up (local +z -> world up) whatever the pipe direction
      if (Math.abs(ax.y) < 0.9) { const upLocal = V3(0, 0, 1).applyQuaternion(g.quaternion); const ang = Math.atan2(new T.Vector3().crossVectors(upLocal, UP).dot(ax), upLocal.dot(UP)); g.rotateOnWorldAxis(ax, ang); }
      g.position.copy(V3(...p)); grp.add(g); return g;
    }
    function checkValve(grp, p, d) {
      const g = new T.Group(); g.add(mesh(cyl(R + 0.36, 0.7, 36), M.dark));
      const ring = mesh(new T.TorusGeometry(R + 0.36, 0.05, 8, 36), M.galv); ring.rotation.x = Math.PI / 2; g.add(ring);
      const f1 = flange4(M.galv, M.galv); f1.position.y = 0.36; g.add(f1);
      const f2 = flange4(M.galv, M.galv); f2.rotation.x = Math.PI; f2.position.y = -0.36; g.add(f2);
      alignY(g, V3(...d)); g.position.copy(V3(...p)); grp.add(g); return g;
    }
    function strainer(grp, p, d) { // Y-strainer: body + 45° screen leg with cap and blow-down
      const g = new T.Group(); const body = mesh(cyl(R + 0.25, 2.0, 32), M.dark); g.add(body);
      const leg = mesh(cyl(R + 0.12, 1.8, 28), M.dark); leg.position.set(0, -0.35, -0.75); leg.rotation.x = -Math.PI / 4; g.add(leg);
      const cap = mesh(cyl(R + 0.28, 0.2, 6), M.galv); cap.position.set(0, -0.95, -1.38); cap.rotation.x = -Math.PI / 4; g.add(cap);
      const f1 = flange4(M.galv, M.galv); f1.position.y = 1.0; g.add(f1);
      const f2 = flange4(M.galv, M.galv); f2.rotation.x = Math.PI; f2.position.y = -1.0; g.add(f2);
      alignY(g, V3(...d)); g.position.copy(V3(...p)); grp.add(g); return g;
    }
    function controlValve(grp, p, d) { // 2-way globe body + bonnet + yoke + electric actuator
      const g = new T.Group();
      const body = mesh(new T.SphereGeometry(R + 0.55, 28, 18), M.dark); body.scale.set(1, 1.15, 1); g.add(body);
      const f1 = flange4(M.galv, M.galv); f1.rotation.z = -Math.PI / 2; f1.position.x = 1.0; g.add(f1);
      const f2 = flange4(M.galv, M.galv); f2.rotation.z = Math.PI / 2; f2.position.x = -1.0; g.add(f2);
      [[1, 0], [-1, 0]].forEach(([s]) => { const n = mesh(cyl(R, 0.5, 28), M.dark); n.rotation.z = Math.PI / 2; n.position.x = s * 0.75; g.add(n); });
      const bon = mesh(cyl(0.55, 0.8, 24), M.dark); bon.position.y = 1.3; g.add(bon);
      [-1, 1].forEach(s => { const y = mesh(new T.BoxGeometry(0.14, 1.6, 0.3), M.galv); y.position.set(s * 0.45, 2.4, 0); g.add(y); });
      const stem = mesh(cyl(0.06, 1.6, 10), M.alu); stem.position.y = 2.4; g.add(stem); g.userData.stem = stem;
      const act = mesh(new T.BoxGeometry(1.7, 1.4, 1.3), M.white); act.position.y = 3.9; g.add(act);
      const actCap = mesh(new T.BoxGeometry(1.75, 0.18, 1.35), M.casing); actCap.position.y = 4.65; g.add(actCap);
      const gl = mesh(cyl(0.12, 0.3, 6), M.galv); gl.rotation.z = Math.PI / 2; gl.position.set(0.95, 3.7, 0); g.add(gl);
      // align body: local +x -> pipe direction
      g.quaternion.setFromUnitVectors(V3(1, 0, 0), V3(...d).normalize());
      g.position.copy(V3(...p)); grp.add(g); return g;
    }
    function gauge(grp, p, up = 1) { // dial pressure gauge on siphon + isolation cock
      const g = new T.Group();
      const st = mesh(cyl(0.08, 0.9, 8), M.galv); st.position.y = 0.45; g.add(st);
      const cock = mesh(new T.BoxGeometry(0.22, 0.2, 0.22), M.galv); cock.position.y = 0.55; g.add(cock);
      const loop = mesh(new T.TorusGeometry(0.22, 0.04, 6, 20), M.galv); loop.position.set(0.0, 1.05, 0); g.add(loop);
      const dial = mesh(cyl(0.42, 0.18, 28), M.dark); dial.rotation.x = Math.PI / 2; dial.position.y = 1.65; g.add(dial);
      const face = mesh(cyl(0.37, 0.02, 28), M.white); face.rotation.x = Math.PI / 2; face.position.set(0, 1.65, 0.1); g.add(face);
      if (up < 0) g.rotation.z = Math.PI; g.position.copy(V3(...p)); grp.add(g); return g;
    }
    function tempSensor(grp, p) { // thermowell + transmitter head
      const g = new T.Group();
      const w = mesh(cyl(0.1, 0.7, 10), M.galv); w.position.y = 0.35; g.add(w);
      const head = mesh(cyl(0.3, 0.42, 20), M.white); head.position.y = 0.9; g.add(head);
      const lid = mesh(cyl(0.31, 0.06, 20), M.galv); lid.position.y = 1.12; g.add(lid);
      g.position.copy(V3(...p)); grp.add(g); return g;
    }

    /* ---- skid ---- */
    const skid = new T.Group();
    [-1, 1].forEach(s => {
      const web = mesh(new T.BoxGeometry(XR - XL, Hc, 0.08), M.frame); web.position.set(0, Hc / 2, s * (ZW - 0.04)); skid.add(web);
      [0.04, Hc - 0.04].forEach(y => { const fl = mesh(new T.BoxGeometry(XR - XL, 0.08, 0.65), M.frame); fl.position.set(0, y, s * (ZW - 0.33)); skid.add(fl); });
      [XL + 0.6, XR - 0.6].forEach(x => { const lug = mesh(new T.TorusGeometry(0.32, 0.09, 8, 20), M.galv); lug.position.set(x, Hc + 0.2, s * (ZW + 0.25)); skid.add(lug); });
    });
    for (let i = 0; i < 8; i++) { const c = mesh(new T.BoxGeometry(0.5, Hc - 0.2, 2 * ZW - 0.2), M.frame); c.position.set(XL + 0.4 + i * (XR - XL - 0.8) / 7, (Hc - 0.2) / 2 + 0.1, 0); skid.add(c); }
    const deck = mesh(new T.BoxGeometry(XR - XL, 0.06, 2 * ZW), M.deck); deck.position.y = Hc + 0.03; skid.add(deck);
    // pump plinths
    [-PZ, PZ].forEach(z => { const pl = mesh(new T.BoxGeometry(2.6, 0.08, 2.6), M.frame); pl.position.set(PX, Hc + 0.1, z); skid.add(pl); });
    add('skid', skid, [0, -1.4, 0], { name: 'Skid base', spec: 'Welded channel frame · checker-plate deck · 4 lifting lugs', role: 'Everything is built and pressure-tested on this frame in the factory, then set in place with one lift.' }, [XR - 3, Hc, ZW]);

    /* ---- plate heat exchanger ---- */
    const hx = new T.Group(); const hxParts = {};
    const framePlate = mesh(new T.BoxGeometry(XF1 - XF0, PH + 1.6, PW + 1.4), M.frame); framePlate.position.set((XF0 + XF1) / 2, Hc + (PH + 1.6) / 2, 0); hx.add(framePlate);
    const press = new T.Group(); press.add(mesh(new T.BoxGeometry(XPP1 - XPP0, PH + 0.9, PW + 1.4), M.frame));
    [-1, 1].forEach(s => { const roller = mesh(cyl(0.22, 0.4, 16), M.galv); roller.rotation.x = Math.PI / 2; roller.position.set(0, (PH + 0.9) / 2 + 0.25, s * 0.0); press.add(roller); });
    press.position.set((XPP0 + XPP1) / 2, HXB + PH / 2 + 0.2, 0); hx.add(press); hxParts.press = press;
    const col = mesh(new T.BoxGeometry(0.6, PH + 3.0, 1.0), M.frame); col.position.set(XCOL, Hc + (PH + 3.0) / 2, 0); hx.add(col);
    const colFoot = mesh(new T.BoxGeometry(1.6, 0.12, 1.8), M.frame); colFoot.position.set(XCOL, Hc + 0.06, 0); hx.add(colFoot);
    const cbar = mesh(new T.BoxGeometry(XCOL - XF1 + 0.3, 0.55, 0.4), M.galv); cbar.position.set((XF1 + XCOL) / 2, HXB + PH + 0.95, 0); hx.add(cbar);
    const gbar = mesh(new T.BoxGeometry(XCOL - XF1 + 0.3, 0.3, 0.3), M.galv); gbar.position.set((XF1 + XCOL) / 2, HXB - 0.3, 0); hx.add(gbar);
    // plate pack: instanced pressed plates (chevron bump map) + gaskets + the water in each channel
    const chev = document.createElement('canvas'); chev.width = 128; chev.height = 256; const cx = chev.getContext('2d');
    cx.fillStyle = '#808080'; cx.fillRect(0, 0, 128, 256); cx.strokeStyle = '#ffffff'; cx.lineWidth = 3;
    for (let y = -128; y < 384; y += 9) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(64, y + 34); cx.lineTo(128, y); cx.stroke(); }
    const chevTex = new T.CanvasTexture(chev); chevTex.wrapS = chevTex.wrapT = T.RepeatWrapping;
    const plateMat = F.plate(); plateMat.bumpMap = chevTex; plateMat.bumpScale = 0.035;
    const plateGeo = new T.BoxGeometry(0.035, PH, PW);
    const plates = new T.InstancedMesh(plateGeo, plateMat, NPL);
    const gasketGeo = new T.BoxGeometry(PITCH - 0.035, 0.16, PW - 0.04);           // top/bottom gasket strips
    const gasketSide = new T.BoxGeometry(PITCH - 0.035, PH - 0.3, 0.16);           // side strips
    const gaskets = new T.InstancedMesh(gasketGeo, M.rubber, (NPL - 1) * 2), gsides = new T.InstancedMesh(gasketSide, M.rubber, (NPL - 1) * 2);
    const fluidMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, clippingPlanes: [plane], side: T.DoubleSide, depthWrite: false });
    const fluid = new T.InstancedMesh(new T.BoxGeometry(PITCH - 0.05, PH - 0.5, PW - 0.4), fluidMat, NPL - 1);
    const cHot = new T.Color(0xd8424b).convertSRGBToLinear(), cCold = new T.Color(0x2f7fd0).convertSRGBToLinear();
    for (let i = 0; i < NPL - 1; i++) fluid.setColorAt(i, i % 2 ? cCold : cHot);
    fluid.visible = false;
    [plates, gaskets, gsides, fluid].forEach(o => { o.userData.keep = true; hx.add(o); });
    const plateX = new Float32Array(NPL);
    const dum = new T.Object3D();
    function layPack(open) { // open 0..1: plates spread along the carrying bar towards the column
      const span = (XCOL - 1.2) - XP0;
      for (let i = 0; i < NPL; i++) plateX[i] = XP0 + (i + 0.5) * PITCH * (1 - open) + open * (i + 0.5) * (span / NPL);
      for (let i = 0; i < NPL; i++) { dum.position.set(plateX[i], HXB + PH / 2, 0); dum.rotation.set(0, 0, 0); dum.scale.set(1, 1, 1); dum.updateMatrix(); plates.setMatrixAt(i, dum.matrix); }
      for (let i = 0; i < NPL - 1; i++) {
        const x = plateX[i] + PITCH / 2;                                              // gasket stays seated on plate i
        dum.position.set(x, HXB + 0.25, 0); dum.updateMatrix(); gaskets.setMatrixAt(i * 2, dum.matrix);
        dum.position.set(x, HXB + PH - 0.25, 0); dum.updateMatrix(); gaskets.setMatrixAt(i * 2 + 1, dum.matrix);
        dum.position.set(x, HXB + PH / 2, PW / 2 - 0.1); dum.updateMatrix(); gsides.setMatrixAt(i * 2, dum.matrix);
        dum.position.set(x, HXB + PH / 2, -PW / 2 + 0.1); dum.updateMatrix(); gsides.setMatrixAt(i * 2 + 1, dum.matrix);
        dum.position.set((plateX[i] + plateX[i + 1]) / 2, HXB + PH / 2, 0); dum.scale.set(1 - open, 1, 1); dum.updateMatrix(); fluid.setMatrixAt(i, dum.matrix); dum.scale.set(1, 1, 1);
      }
      [plates, gaskets, gsides, fluid].forEach(o => (o.instanceMatrix.needsUpdate = true));
      if (fluid.instanceColor) fluid.instanceColor.needsUpdate = true;
    }
    layPack(0);
    // tie rods (8) with nuts and washers
    const rods = new T.Group(); const rodLen = XPP1 - XF0 + 1.6;
    [HXB + 1.3, HXB + 5.6, HXB + 10.4, HXB + 14.7].forEach(y => [-1, 1].forEach(s => {
      const r = new T.Group();
      const bar = mesh(cyl(0.13, rodLen, 12), M.galv); bar.rotation.z = Math.PI / 2; r.add(bar);
      [-1, 1].forEach(e => { const nut = mesh(new T.CylinderGeometry(0.3, 0.3, 0.28, 6), M.galv); nut.rotation.z = Math.PI / 2; nut.position.x = e * (rodLen / 2 - 0.5); r.add(nut);
        const w = mesh(cyl(0.36, 0.06, 16), M.galv); w.rotation.z = Math.PI / 2; w.position.x = e * (rodLen / 2 - 0.68); r.add(w); });
      r.position.set((XF0 + XPP1) / 2, y, s * (PW / 2 + 0.38)); rods.add(r);
    }));
    hx.add(rods); hxParts.rods = rods; rods.userData.sub = press.userData.sub = true; bake(press); bake(rods);
    // nozzles on the frame plate: hot in (top, +z), hot out (bottom, +z), cold in (bottom, -z), cold out (top, -z)
    const ports = [[yT, ZP, M.hot], [yB, ZP, M.hot], [yB, -ZP, M.cold], [yT, -ZP, M.cold]];
    ports.forEach(([y, z, m]) => {
      const n = mesh(new T.CylinderGeometry(R, R, XF0 - XNZ, 32, 1, true), m); n.rotation.z = Math.PI / 2; n.position.set((XF0 + XNZ) / 2, y, z); hx.add(n);
      const nb = mesh(inward(new T.CylinderGeometry(R - WALL, R - WALL, XF0 - XNZ + 0.6, 24, 1, true)), m); nb.rotation.z = Math.PI / 2; nb.position.set((XF0 + XNZ) / 2 + 0.3, y, z); hx.add(nb);
      const f = flange4(m, M.galv); f.rotation.z = -Math.PI / 2; f.position.set(XNZ, y, z); hx.add(f);
      const ring = mesh(new T.TorusGeometry(R + 0.25, 0.12, 8, 28), M.rubber); ring.rotation.y = Math.PI / 2; ring.position.set(XP0 - 0.02, y, z); hx.add(ring);
    });
    const tag = mesh(new T.BoxGeometry(0.05, 1.2, 2.2), M.alu); tag.position.set(XF0 - 0.03, HXB + PH / 2, 0); hx.add(tag);
    add('hx', hx, [0, 0, 0], { name: 'Plate heat exchanger', spec: `Gasketed plate-and-frame · ${NPL} pressed 316 stainless plates · chevron pattern · 4 ports`, role: 'Hot and cold water run in alternating channels between the plates, in counter-flow, so heat crosses a few millimetres of steel without the two circuits ever mixing.' }, [-12, HXB + PH + 1.6, 0]);

    /* ---- piping ---- */
    const prim = new T.Group(), sec = new T.Group(), inl = new T.Group();
    const paths = {};
    // primary supply (hot in, top +z) and primary return (hot out, bottom +z)
    paths.priSup = pipeRun([[XL + 0.9, yT, ZP], [XNZ, yT, ZP]], M.hot, prim);
    paths.priRet = pipeRun([[XNZ, yB, ZP], [XL + 0.9, yB, ZP]], M.hot, prim);
    // secondary supply (cold out, top -z)
    paths.secSup = pipeRun([[XNZ, yT, -ZP], [XL + 0.9, yT, -ZP]], M.cold, sec);
    // secondary return from the +x end into the suction header
    paths.secRet = pipeRun([[XR - 0.9, yP, 0], [XSH + R, yP, 0]], M.cold, sec);
    // suction header (z -PZ .. +PZ) with branches into each pump suction
    paths.sucA = pipeRun([[XSH, yP, 0], [XSH, yP, -PZ], [PUMP_S, yP, -PZ]], M.cold, sec);
    pipeRun([[XSH, yP, 0], [XSH, yP, PZ], [PUMP_S, yP, PZ]], M.cold, sec);
    // discharge: pump B joins the header, pump A tees in, header runs out along z = ZRUN to the HX cold inlet
    const disMain = pipeRun([[PUMP_D, yP, PZ], [XDH, yP, PZ], [XDH, yP, ZRUN], [XL + 3.0, yP, ZRUN], [XL + 3.0, yP, -ZP], [XNZ, yP, -ZP]], M.cold, sec);
    pipeRun([[PUMP_D, yP, -PZ], [XDH + R - 0.05, yP, -PZ]], M.cold, sec);
    { const k = disMain.findIndex(p => p.z < -PZ + 0.01 && Math.abs(p.x - XDH) < 0.01); paths.disA = [V3(PUMP_D, yP, -PZ), V3(XDH, yP, -PZ)].concat(disMain.slice(k)); }
    // connection flanges at the skid ends
    [[XL + 0.9, yT, ZP, M.hot, prim], [XL + 0.9, yB, ZP, M.hot, prim], [XL + 0.9, yT, -ZP, M.cold, sec]].forEach(([x, y, z, m, g]) => pipeFlange(g, [x, y, z], [1, 0, 0], m));
    pipeFlange(sec, [XR - 0.9, yP, 0], [-1, 0, 0], M.cold);
    // mating flanges at the exchanger nozzles and the pump nozzles
    [[yT, ZP, M.hot, prim], [yB, ZP, M.hot, prim], [yB, -ZP, M.cold, sec], [yT, -ZP, M.cold, sec]].forEach(([y, z, m, g]) => pipeFlange(g, [XNZ, y, z], [-1, 0, 0], m));
    [-PZ, PZ].forEach(z => { pipeFlange(sec, [PX + HALF, yP, z], [1, 0, 0], M.cold); pipeFlange(sec, [PX - HALF, yP, z], [-1, 0, 0], M.cold); });
    // tee boss where pump A's discharge joins (drawn as a short saddle)
    const tee = mesh(new T.SphereGeometry(R + 0.06, 20, 14), M.cold); tee.position.set(XDH, yP, -PZ); sec.add(tee);
    const tee2 = mesh(new T.SphereGeometry(R + 0.06, 20, 14), M.cold); tee2.position.set(XSH, yP, 0); sec.add(tee2);
    add('primary', prim, [0, 0, 4.5], { name: 'Primary connections', spec: '4″ supply and return · district or plant side', role: 'Brings hot water from the energy source to the exchanger and sends it back cooler.' }, [XL + 2.5, yT + 1.2, ZP]);
    add('secondary', sec, [0, 0, 0], { name: 'Secondary piping', spec: '4″ Sch 40 · long-radius elbows · suction and discharge headers', role: 'The building loop: return water is pumped through the exchanger and leaves as supply.' }, [XDH, yP + 1.4, ZRUN]);

    /* ---- inline valves and instruments ---- */
    const cv = controlValve(inl, [XL + 5.2, yT, ZP], [1, 0, 0]);
    butterfly(inl, [XL + 2.4, yT, ZP], [1, 0, 0]);
    butterfly(inl, [XL + 3.4, yB, ZP], [-1, 0, 0]);
    butterfly(inl, [XL + 2.4, yT, -ZP], [-1, 0, 0]);
    butterfly(inl, [XR - 3.4, yP, 0], [-1, 0, 0]);
    strainer(inl, [XSH + 3.8, yP, 0], [-1, 0, 0]);
    [-PZ, PZ].forEach(z => {
      butterfly(inl, [(PUMP_S + XSH - BR) / 2 + 0.1, yP, z], [-1, 0, 0]);
      checkValve(inl, [PUMP_D - 1.25, yP, z], [-1, 0, 0]);
      butterfly(inl, [PUMP_D - 2.85, yP, z], [-1, 0, 0]);
    });
    tempSensor(inl, [XL + 4.0, yT + R, -ZP]);   // secondary supply temperature (control point)
    tempSensor(inl, [XR - 5.2, yP + R, 0]);     // secondary return temperature
    tempSensor(inl, [XL + 4.6, yB + R, ZP]);    // primary return temperature
    gauge(inl, [XSH, yP + R, 2.0]);             // suction header pressure
    gauge(inl, [XDH, yP + R, 2.0]);             // discharge header pressure
    add('valves', inl, [0, 3.2, 0], { name: 'Valves and instruments', spec: 'Primary control valve · lever butterflies · wafer checks · Y-strainer · temperature and pressure transmitters', role: 'The control valve meters primary flow to hold the secondary supply temperature; checks stop back-flow through the standby pump.' }, [XL + 5.2, yT + 4.9, ZP]);

    /* ---- duty / standby Design Envelope pumps ---- */
    const pumps = new T.Group(); const pumpList = [];
    [-PZ, PZ].forEach((z, i) => {
      const p = buildPump4300({ plane }); p.rotation.y = Math.PI; p.position.set(PX, yP, z); pumps.add(p); pumpList.push(p);
    });
    add('pumps', pumps, [0, 4.2, 0], { name: 'Duty + standby pumps', spec: '2 × Design Envelope 4300 · 4×4×8 · parallel sensorless control', role: 'One pump runs, one waits. The controllers share the load and swap duty to even out run hours.' }, [PX, yP + 9.5, 0]);

    /* ---- station controller ---- */
    const panel = new T.Group();
    const cab = mesh(new T.BoxGeometry(6.0, 11, 3.0), M.white); cab.position.set(0, 4.5 + 5.5, 0); panel.add(cab);
    const door = mesh(new T.BoxGeometry(5.6, 10.4, 0.06), M.white); door.position.set(0, 10, 1.53); panel.add(door);
    const roof = mesh(new T.BoxGeometry(6.2, 0.2, 3.2), M.dark); roof.position.y = 15.6; panel.add(roof);
    [-2.6, 2.6].forEach(x => { const leg = mesh(new T.BoxGeometry(0.4, 4.5, 0.4), M.frame); leg.position.set(x, 2.25, 0); panel.add(leg); });
    const hmiMat = new T.MeshBasicMaterial({ color: 0x0b1116, clippingPlanes: [plane] }); hmiMat.userData.keep = true;
    const hmi = new T.Mesh(new T.PlaneGeometry(3.4, 2.1), hmiMat); hmi.userData.keep = true; hmi.position.set(0, 12.2, 1.57); panel.add(hmi);
    [-1.2, 0, 1.2].forEach(x => { const lamp = mesh(cyl(0.22, 0.1, 16), M.dark); lamp.rotation.x = Math.PI / 2; lamp.position.set(x, 10.3, 1.58); panel.add(lamp); });
    const handle = mesh(new T.BoxGeometry(0.16, 1.4, 0.16), M.galv); handle.position.set(2.3, 9.6, 1.62); panel.add(handle);
    const cond = mesh(cyl(0.2, 4.5, 10), M.galv); cond.position.set(-2.0, 2.25, -1.0); panel.add(cond);
    panel.position.set(18, Hc, -5.6);
    add('panel', panel, [3.5, 0, -2.5], { name: 'Station controller', spec: 'Touch HMI · BACnet/Modbus to the BMS · duty rotation', role: 'Holds secondary supply temperature and differential pressure, and logs energy for the building owner.' }, [0, 15.9, 0]);

    Object.values(parts).forEach(p => { if (p.obj !== pumps) bake(p.obj); });

    root.userData = {
      parts, plane, pumps: pumpList, hmi, cv, fluid, layPack, plateX, hxParts,
      paths, dims: { R, Hc, HXB, PH, PW, NPL, PITCH, ZP, yB, yT, yP, XF0, XF1, XP0, XP1, XPP0, XPP1, XCOL, XNZ, XL, XR, ZW, PX, PZ, XSH, XDH, ZRUN, PUMP_S, PUMP_D, HALF },
    };
    return root;
  }

  /* ---------- live controller screen ---------- */
  function makeScreen(w = 640, h = 388) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    let last = '';
    function draw(s) {
      const key = JSON.stringify(s); if (key === last) return false; last = key;
      x.fillStyle = '#05090c'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#0f1a20'; x.fillRect(0, 0, w, 56);
      x.fillStyle = '#7fd3e6'; x.font = '600 26px Archivo, Arial, sans-serif'; x.fillText(s.title || (global.__neutral ? 'SMART PUMP' : 'DESIGN ENVELOPE'), 22, 38);
      x.fillStyle = s.led || '#4be08a'; x.beginPath(); x.arc(w - 30, 28, 9, 0, 7); x.fill();
      x.fillStyle = '#eef1f3'; x.font = '600 76px Archivo, Arial, sans-serif'; x.fillText(s.big, 22, 146);
      x.font = '400 28px Archivo, Arial, sans-serif';
      (s.rows || []).forEach((r, i) => { x.fillStyle = '#9aa6af'; x.textAlign = 'left'; x.fillText(r[0], 22, 206 + i * 40); x.fillStyle = '#eef1f3'; x.textAlign = 'right'; x.fillText(r[1], w - 22, 206 + i * 40); x.textAlign = 'left'; });
      x.fillStyle = '#1e2a31'; x.fillRect(22, h - 34, w - 44, 14); x.fillStyle = '#4be08a'; x.fillRect(22, h - 34, (w - 44) * (s.bar || 0), 14);
      tex.needsUpdate = true; return true;
    }
    return { canvas: c, tex, draw };
  }

  /* ---------- white studio: renderer, lights, env, soft contact shadow ---------- */
  function studio(canvas, o = {}) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!o.preserve, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || 0.86;
    renderer.localClippingEnabled = true;
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0xcfd4da, 0.32));
    const key = new T.DirectionalLight(0xfff6ec, 1.7); key.position.set(10, 18, 14); scene.add(key);
    const fill = new T.DirectionalLight(0xeef4ff, 0.7); fill.position.set(-14, 8, 6); scene.add(fill);
    const rim = new T.DirectionalLight(0xffffff, 0.9); rim.position.set(-6, 12, -16); scene.add(rim);
    // environment: bright studio with soft box lights so metals read as polished, not black
    const pm = new T.PMREMGenerator(renderer); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#e9ecef'); gr.addColorStop(0.47, '#b9bfc6'); gr.addColorStop(0.53, '#6e757d'); gr.addColorStop(1, '#a9afb6'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#ffffff'; g.fillRect(40, 30, 70, 120); g.fillRect(300, 20, 120, 70); g.fillRect(450, 60, 34, 110);
    g.fillStyle = '#8f969e'; g.fillRect(180, 40, 40, 90);
    const et = new T.CanvasTexture(cv); et.mapping = T.EquirectangularReflectionMapping; et.encoding = T.sRGBEncoding;
    scene.environment = pm.fromEquirectangular(et).texture; et.dispose(); pm.dispose();
    return { renderer, scene };
  }
  // soft contact shadow under a footprint (w x d), rounded ends
  function contactShadow(w, d, strength = 0.42, soft = 0.35) {
    const c = document.createElement('canvas'), S = 256; c.width = S; c.height = Math.max(16, Math.round(S * d / w)); const x = c.getContext('2d');
    const pad = soft * Math.min(c.width, c.height) * 0.9;
    x.filter = `blur(${pad * 0.5}px)`; x.fillStyle = `rgba(16,22,30,${strength})`;
    const rw = c.width - pad * 2, rh = c.height - pad * 2, r = Math.min(rw, rh) / 2;
    x.beginPath(); x.moveTo(pad + r, pad); x.arcTo(pad + rw, pad, pad + rw, pad + rh, r); x.arcTo(pad + rw, pad + rh, pad, pad + rh, r); x.arcTo(pad, pad + rh, pad, pad, r); x.arcTo(pad, pad, pad + rw, pad, r); x.fill();
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m;
  }

  global.AFT = { buildPump4300, buildETS, pumpFlowPoint, makeScreen, studio, contactShadow, mats, flange4, inward, IN, MM };
})(window);
