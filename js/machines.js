/* Engineered machine models for the Armstrong concept site (GarudawnX).
   Units: 1 scene unit = 100 mm.  Built from the published Series 4300 4x4x8 submittal
   (face-to-face 635 mm, 4" ANSI Class 125 flanges, 215TC frame, max impeller 8.19 in)
   and ASME B16.1 Class 125 flange data (OD 9.00 in, bolt circle 7.50 in, 8 x 5/8 in bolts).
   Requires global THREE (r128). */
(function (global) {
  const T = global.THREE;
  const IN = 0.254;                // inches -> scene units (100 mm)
  const MM = 0.01;                 // mm -> scene units

  /* ---------- section-aware materials: back faces render as machined cut metal ---------- */
  const CLIP = new T.Plane(new T.Vector3(0, 0, -1), 999);   // cutaway plane, parked far away
  function mat(opts, cut) {
    const m = new T.MeshStandardMaterial(Object.assign({ side: T.DoubleSide, clippingPlanes: [CLIP], clipShadows: true }, opts));
    const cutCol = new T.Color(cut || 0xb9c0c6);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.cutCol = { value: cutCol };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 cutCol;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if(!gl_FrontFacing){
            float h = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.09));
            diffuseColor.rgb = cutCol * (0.86 + 0.14 * h);
          }`);
    };
    return m;
  }
  const MAT = {
    casing:  () => mat({ color: 0x8f111b, metalness: 0.25, roughness: 0.42 }, 0x9aa1a8),   // e-coated ductile iron
    motor:   () => mat({ color: 0x9a1220, metalness: 0.3,  roughness: 0.38 }, 0xc8cdd2),
    dark:    () => mat({ color: 0x1b1e22, metalness: 0.35, roughness: 0.5 },  0x9aa1a8),
    ss:      () => mat({ color: 0xd4d8dc, metalness: 1.0,  roughness: 0.18 }, 0xe8ebee),   // stainless (impeller, shaft)
    alu:     () => mat({ color: 0xb8bec4, metalness: 0.9,  roughness: 0.32 }, 0xdde1e4),
    copper:  () => mat({ color: 0xb5643a, metalness: 1.0,  roughness: 0.3 },  0xd88a5e),
    sic:     () => mat({ color: 0x2a2d31, metalness: 0.2,  roughness: 0.25 }, 0x55595e),   // silicon carbide seal faces
    galv:    () => mat({ color: 0x7d868e, metalness: 0.85, roughness: 0.42 }, 0xaab2b9),
    steelPaint: () => mat({ color: 0x2b3036, metalness: 0.45, roughness: 0.55 }, 0x8d959c),
    plate:   () => mat({ color: 0xc4cad0, metalness: 0.95, roughness: 0.26 }, 0xe6e9ec),
    hot:     () => mat({ color: 0xc8202f, metalness: 0.5, roughness: 0.35 }, 0xdd8a90),
    cold:    () => mat({ color: 0x1f6fb2, metalness: 0.5, roughness: 0.35 }, 0x8bb7da),
    rubber:  () => mat({ color: 0x111316, metalness: 0.0, roughness: 0.8 }, 0x333333),
  };

  /* ---------- geometry helpers ---------- */
  const V2 = (x, y) => new T.Vector2(x, y);
  function lathe(profile, seg = 96, phi = Math.PI * 2) { return new T.LatheGeometry(profile.map(p => V2(p[0], p[1])), seg, 0, phi); }
  function cyl(r, h, seg = 48, rt) { return new T.CylinderGeometry(rt === undefined ? r : rt, r, h, seg); }
  // tube with varying radius along a CatmullRom path: rFn(t) -> radius
  function varTube(points, rFn, tubSeg = 120, radSeg = 36, closed = false) {
    const path = new T.CatmullRomCurve3(points, closed, 'centripetal');
    const frames = path.computeFrenetFrames(tubSeg, closed);
    const pos = [], nor = [], idx = [];
    for (let i = 0; i <= tubSeg; i++) {
      const t = i / tubSeg, P = path.getPointAt(t), N = frames.normals[i], B = frames.binormals[i], r = rFn(t);
      for (let j = 0; j <= radSeg; j++) {
        const v = j / radSeg * Math.PI * 2, c = Math.cos(v), s = Math.sin(v);
        const n = new T.Vector3().addScaledVector(N, c).addScaledVector(B, s).normalize();
        pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r); nor.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < tubSeg; i++) for (let j = 0; j < radSeg; j++) {
      const a = i * (radSeg + 1) + j, b = a + radSeg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setIndex(idx); return g;
  }
  function mesh(g, m) { const o = new T.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; return o; }
  function hexBolt(len, dia, m) { // stud + hex nut
    const g = new T.Group();
    g.add(mesh(cyl(dia / 2, len, 14), m));
    const nut = mesh(new T.CylinderGeometry(dia * 0.92, dia * 0.92, dia * 0.85, 6), m); nut.position.y = len / 2 - dia * 0.4; g.add(nut);
    const nut2 = nut.clone(); nut2.position.y = -len / 2 + dia * 0.4; g.add(nut2);
    return g;
  }

  /* ---------- ASME B16.1 Class 125, 4 in flange ---------- */
  function flange4(matBody, matBolt, axis = 'x', sign = 1) {
    const OD = 9.0 * IN, BC = 7.5 * IN, TH = 0.94 * IN, BORE = 4.03 * IN, HUB = 5.31 * IN;
    const g = new T.Group();
    // flange disc with bore and a hub taper (lathe profile, axis = local Y)
    const prof = [[BORE / 2, 0], [OD / 2, 0], [OD / 2, TH], [HUB / 2 + 0.06, TH], [HUB / 2, TH + 0.35], [BORE / 2, TH + 0.35]];
    const disc = mesh(lathe(prof, 96), matBody); g.add(disc);
    // 8 bolt holes shown as bolts (5/8 in) with nuts
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2;
      const b = hexBolt(TH * 2.6, 0.625 * IN, matBolt);
      b.position.set(Math.cos(a) * BC / 2, TH * 0.5, Math.sin(a) * BC / 2); g.add(b);
    }
    // orient: local +Y becomes the given axis direction (face points outward along sign)
    if (axis === 'x') g.rotation.z = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.userData.dims = { OD, BC, TH };
    return g;
  }

  /* =================================================================================
     DESIGN ENVELOPE 4300 — 4x4x8 vertical in-line, 10 hp (215TC frame) permanent-magnet
     Origin: suction/discharge centreline on the pump axis. Flange faces at x = +/-317.5 mm.
     ================================================================================= */
  function buildPump4300(opts = {}) {
    const root = new T.Group(); root.name = 'DE4300';
    const M = { casing: MAT.casing(), motor: MAT.motor(), dark: MAT.dark(), ss: MAT.ss(), alu: MAT.alu(), sic: MAT.sic(), copper: MAT.copper(), galv: MAT.galv() };
    const parts = {};
    const add = (name, obj, explode, label, anchor) => { root.add(obj); parts[name] = { obj, home: obj.position.clone(), ex: new T.Vector3(...explode), label, anchor: new T.Vector3(...(anchor || [0, 0, 0])) }; return obj; };

    const FF = 635 * MM, HALF = FF / 2;                         // face-to-face 635 mm
    const IMP_R = 8.19 * IN / 2;                                 // 104 mm max impeller radius
    const PIPE_R = 4.5 * IN / 2, BORE_R = 4.03 * IN / 2;         // 4" nozzle OD / ID
    const VOL_Y = 0.0;                                           // volute plane on port centreline
    const BOWL_Y = -1.05;                                        // suction bowl under the impeller eye

    /* ---- casing (ductile iron, e-coat) ---- */
    const casing = new T.Group();
    // volute spiral: radius grows 0.14 -> 0.52 units around 345 deg, then runs tangentially into the discharge nozzle
    const vp = [];
    const a0 = Math.PI * 0.55;                                    // cutwater position
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, a = a0 + t * Math.PI * 1.92, rr = IMP_R + 0.22 + t * 0.32;
      vp.push(new T.Vector3(Math.cos(a) * rr, VOL_Y, Math.sin(a) * rr));
    }
    vp.push(new T.Vector3(1.3, VOL_Y, 0.55), new T.Vector3(1.9, VOL_Y, 0.12), new T.Vector3(2.3, VOL_Y, 0.0));
    const volOuter = mesh(varTube(vp, t => t < 0.9 ? 0.2 + t * 0.42 : 0.58, 160, 40), M.casing);
    casing.add(volOuter);
    // central casing body around the impeller (shell with wall thickness, open for the impeller)
    casing.add(mesh(lathe([[0.62, -0.42], [IMP_R + 0.32, -0.42], [IMP_R + 0.52, -0.25], [IMP_R + 0.56, 0.25], [IMP_R + 0.4, 0.46], [0.9, 0.5], [0.9, 0.42], [IMP_R + 0.3, 0.38], [IMP_R + 0.44, 0.2], [IMP_R + 0.4, -0.2], [IMP_R + 0.22, -0.32], [0.62, -0.32]], 96), M.casing));
    // suction bowl below the eye + its drain boss
    casing.add(mesh(lathe([[0.0, BOWL_Y - 0.55], [0.95, BOWL_Y - 0.55], [1.12, BOWL_Y - 0.3], [1.1, BOWL_Y + 0.35], [0.62, -0.42], [0.55, -0.42], [1.0, BOWL_Y + 0.33], [1.02, BOWL_Y - 0.25], [0.88, BOWL_Y - 0.45], [0.0, BOWL_Y - 0.45]], 96), M.casing));
    const drain = mesh(cyl(0.12, 0.18, 6), M.galv); drain.position.set(0, BOWL_Y - 0.62, 0); casing.add(drain);
    // suction duct: flange face -> drops into the bowl (S-path typical of VIL)
    const sp = [new T.Vector3(-HALF + 0.3, 0, 0), new T.Vector3(-2.2, 0, 0), new T.Vector3(-1.45, -0.2, 0), new T.Vector3(-1.05, BOWL_Y + 0.05, 0), new T.Vector3(-0.6, BOWL_Y, 0)];
    casing.add(mesh(varTube(sp, t => PIPE_R + 0.04 + 0.12 * t, 100, 40), M.casing));
    // discharge nozzle (straight 4" bore to flange)
    const dn = mesh(cyl(PIPE_R + 0.05, HALF - 2.15, 48), M.casing); dn.rotation.z = Math.PI / 2; dn.position.set((HALF + 2.15) / 2 + 0.15, 0, 0); casing.add(dn);
    // flanges
    const fS = flange4(M.casing, M.galv, 'x', -1); fS.position.set(-HALF, 0, 0); casing.add(fS);
    const fD = flange4(M.casing, M.galv, 'x', 1);  fD.position.set(HALF, 0, 0);  casing.add(fD);
    // 1/4" NPT gauge tappings on each nozzle
    [[-2.5, 1], [2.5, 1]].forEach(([x]) => { const p = mesh(cyl(0.09, 0.22, 6), M.galv); p.position.set(x, PIPE_R + 0.12, 0); casing.add(p); });
    // cast flow arrow + ribs on the casing
    for (let i = 0; i < 6; i++) { const rib = mesh(new T.BoxGeometry(0.08, 0.5, 0.36), M.casing); const a = i / 6 * Math.PI * 2 + 0.3; rib.position.set(Math.cos(a) * 1.0, BOWL_Y - 0.05, Math.sin(a) * 1.0); rib.rotation.y = -a; casing.add(rib); }
    // support pedestal ring (pipe-mounted unit sits on an optional floor stand)
    const ped = mesh(lathe([[0.55, BOWL_Y - 1.28], [1.05, BOWL_Y - 1.28], [1.05, BOWL_Y - 1.2], [0.85, BOWL_Y - 1.15], [0.7, BOWL_Y - 0.55], [0.55, BOWL_Y - 0.55]], 64), M.casing);
    casing.add(ped);
    add('casing', casing, [0, -1.6, 0], '<b>Volute casing</b> · ductile iron, e-coated · 4" ANSI 125 flanges, 635 mm face-to-face', [0, -0.3, 1.6]);

    /* ---- impeller: closed, 7 backward-curved vanes, stainless, Ø 208 mm (trimmed in software) ---- */
    const imp = new T.Group();
    const back = mesh(lathe([[0.2, 0.18], [IMP_R, 0.12], [IMP_R, 0.16], [0.2, 0.24]], 96), M.ss); imp.add(back);
    const front = mesh(lathe([[0.46, -0.22], [0.5, -0.12], [IMP_R, 0.0], [IMP_R, 0.04], [0.5, -0.08], [0.42, -0.22]], 96), M.ss); imp.add(front);
    const hub = mesh(lathe([[0.0, 0.24], [0.2, 0.24], [0.22, 0.0], [0.16, -0.12], [0.0, -0.14]], 48), M.ss); imp.add(hub);
    for (let i = 0; i < 7; i++) {
      const s = new T.Shape();
      const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12, r = 0.26 + t * (IMP_R - 0.28), th = -t * 1.05; pts.push([Math.cos(th) * r, Math.sin(th) * r]); }
      s.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => s.lineTo(p[0], p[1]));
      for (let k = 12; k >= 0; k--) { const t = k / 12, r = 0.26 + t * (IMP_R - 0.28), th = -t * 1.05 + 0.07; s.lineTo(Math.cos(th) * r, Math.sin(th) * r); }
      const vane = mesh(new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 4 }), M.ss);
      vane.rotation.x = Math.PI / 2; vane.position.y = 0.17; const g = new T.Group(); g.add(vane); g.rotation.y = i / 7 * Math.PI * 2; imp.add(g);
    }
    imp.position.y = VOL_Y - 0.02;
    add('impeller', imp, [0, 1.2, 0], '<b>Impeller</b> · stainless, Ø 208 mm max · speed-trimmed by the controller', [IMP_R, 0.1, 0]);

    /* ---- casing cover / backplate with stuffing box + 8 cover bolts ---- */
    const cover = new T.Group();
    cover.add(mesh(lathe([[0.18, 0.5], [IMP_R + 0.42, 0.5], [IMP_R + 0.42, 0.66], [0.6, 0.7], [0.42, 1.0], [0.42, 1.12], [0.18, 1.12]], 96), M.casing));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const b = hexBolt(0.4, 0.13, M.galv); b.position.set(Math.cos(a) * (IMP_R + 0.32), 0.6, Math.sin(a) * (IMP_R + 0.32)); cover.add(b); }
    add('cover', cover, [0, 1.9, 0], '<b>Casing cover</b> · stuffing box for the mechanical seal', [IMP_R + 0.4, 0.6, 0]);

    /* ---- mechanical seal: sintered SiC faces, spring, sleeve ---- */
    const seal = new T.Group();
    seal.add(mesh(cyl(0.3, 0.08, 48), M.sic));
    const r2 = mesh(cyl(0.28, 0.08, 48), M.sic); r2.position.y = 0.1; seal.add(r2);
    const spring = mesh(new T.TorusGeometry(0.22, 0.025, 8, 48), M.ss); spring.rotation.x = Math.PI / 2;
    for (let k = 0; k < 5; k++) { const s2 = spring.clone(); s2.position.y = 0.2 + k * 0.05; seal.add(s2); }
    seal.position.y = 1.0;
    add('seal', seal, [0, 2.7, 0], '<b>Mechanical seal</b> · sintered silicon carbide faces', [0.32, 0.05, 0]);

    /* ---- shaft (416 SS) + split coupling (aluminium) ---- */
    const shaft = new T.Group();
    const sh = mesh(cyl(0.14, 2.35, 32), M.ss); sh.position.y = 1.15 + 0.2; shaft.add(sh);
    const cplA = mesh(cyl(0.42, 0.32, 40), M.alu); cplA.position.y = 2.25; shaft.add(cplA);
    const cplB = mesh(cyl(0.42, 0.32, 40), M.alu); cplB.position.y = 2.6; shaft.add(cplB);
    for (let i = 0; i < 4; i++) { const b = hexBolt(0.85, 0.1, M.galv); b.rotation.z = Math.PI / 2; b.position.set(0, 2.42, (i < 2 ? 1 : -1) * 0.22); b.position.x = (i % 2 ? 0.2 : -0.2); shaft.add(b); }
    add('shaft', shaft, [0, 3.5, 0], '<b>Shaft + split coupling</b> · seal service without removing the motor', [0.45, 2.4, 0]);

    /* ---- motor stool / bracket with two service windows ---- */
    const stool = new T.Group();
    const stoolProf = [[0.58, 1.12], [0.95, 1.12], [1.08, 1.22], [0.72, 1.45], [0.72, 2.75], [1.25, 3.0], [1.28, 3.12], [1.12, 3.12], [0.62, 2.85], [0.62, 1.45], [0.5, 1.22]];
    const stShell = mesh(lathe(stoolProf, 96), M.casing); stool.add(stShell);
    // windows: dark guards on two sides
    [1, -1].forEach(s => { const w = mesh(new T.BoxGeometry(0.62, 1.0, 0.05), M.dark); w.position.set(0, 2.15, s * 0.74); stool.add(w); });
    add('stool', stool, [0, 4.4, 0], '<b>Motor bracket</b> · open windows for seal and coupling access', [0.75, 2.1, 0.7]);

    /* ---- permanent-magnet motor (215TC frame envelope, Ø 308 mm) ---- */
    const motor = new T.Group();
    const MR = 12.13 * IN / 2, MB = 3.12, MLEN = 4.15;              // radius, base Y, body length
    motor.add(mesh(lathe([[0.0, MB], [1.25, MB], [1.25, MB + 0.15], [MR, MB + 0.25], [MR, MB + MLEN - 0.25], [MR - 0.1, MB + MLEN], [0.0, MB + MLEN]], 96), M.motor));
    // cooling fins (cast, axial)
    for (let i = 0; i < 36; i++) { const f = mesh(new T.BoxGeometry(0.05, MLEN - 0.7, 0.17), M.motor); const a = i / 36 * Math.PI * 2; f.position.set(Math.cos(a) * (MR + 0.06), MB + MLEN / 2, Math.sin(a) * (MR + 0.06)); f.rotation.y = -a; motor.add(f); }
    // fan cowl + lifting eye
    motor.add(mesh(lathe([[0.0, MB + MLEN], [MR + 0.1, MB + MLEN], [MR + 0.12, MB + MLEN + 0.65], [MR - 0.2, MB + MLEN + 0.85], [0.0, MB + MLEN + 0.88]], 96), M.dark));
    for (let i = 0; i < 18; i++) { const sl = mesh(new T.BoxGeometry(0.035, 0.03, 0.9), M.motor); sl.position.set(0, MB + MLEN + 0.89, 0); sl.rotation.y = i / 18 * Math.PI; motor.add(sl); }
    const eye = mesh(new T.TorusGeometry(0.2, 0.06, 14, 32), M.galv); eye.position.set(0, MB + MLEN + 1.12, 0); motor.add(eye);
    // internals visible in section: stator laminations (copper windings) + rotor with magnets
    const stator = mesh(lathe([[MR - 0.42, MB + 0.7], [MR - 0.12, MB + 0.7], [MR - 0.12, MB + MLEN - 0.7], [MR - 0.42, MB + MLEN - 0.7]], 72), M.copper); motor.add(stator);
    const rotor = mesh(cyl(MR - 0.55, MLEN - 1.5, 48), M.dark); rotor.position.y = MB + MLEN / 2; motor.add(rotor);
    for (let i = 0; i < 8; i++) { const mg = mesh(new T.BoxGeometry(0.06, MLEN - 1.6, 0.3), M.ss); const a = i / 8 * Math.PI * 2; mg.position.set(Math.cos(a) * (MR - 0.58), MB + MLEN / 2, Math.sin(a) * (MR - 0.58)); mg.rotation.y = -a; motor.add(mg); }
    const mshaft = mesh(cyl(0.16, MLEN, 24), M.ss); mshaft.position.y = MB + MLEN / 2; motor.add(mshaft);
    add('motor', motor, [0, 5.4, 0], '<b>Permanent-magnet motor</b> · 10 hp, 215TC frame · beyond NEMA Premium efficiency', [MR + 0.1, MB + 2.2, 0]);

    /* ---- integrated Design Envelope controller (side-mounted on the motor) ---- */
    const ctl = new T.Group();
    const W = 2.5, Hh = 2.9, D = 1.2;
    ctl.add(mesh(new T.BoxGeometry(W, Hh, D), M.dark));
    // heatsink fins on the back
    for (let i = 0; i < 11; i++) { const f = mesh(new T.BoxGeometry(0.06, Hh - 0.4, 0.38), M.alu); f.position.set(-W / 2 + 0.25 + i * 0.25, 0, -D / 2 - 0.19); ctl.add(f); }
    // display + keypad (live canvas texture is attached by the page)
    const scr = new T.Mesh(new T.PlaneGeometry(1.9, 1.15), new T.MeshBasicMaterial({ color: 0x0a0d10, clippingPlanes: [CLIP] }));
    scr.position.set(0, 0.6, D / 2 + 0.005); ctl.add(scr); ctl.userData.screen = scr;
    for (let i = 0; i < 4; i++) { const k = mesh(cyl(0.11, 0.06, 20), M.alu); k.rotation.x = Math.PI / 2; k.position.set(-0.6 + i * 0.4, -0.55, D / 2 + 0.03); ctl.add(k); }
    const led = new T.Mesh(new T.SphereGeometry(0.05, 12, 8), new T.MeshBasicMaterial({ color: 0x5ee08a })); led.position.set(1.15, 1.4, D / 2 + 0.02); ctl.add(led);
    // cable glands
    for (let i = 0; i < 3; i++) { const g = mesh(cyl(0.12, 0.25, 6), M.galv); g.position.set(-0.8 + i * 0.8, -Hh / 2 - 0.12, 0); ctl.add(g); }
    ctl.position.set(0, MB + 2.3, MR + 0.32 + D / 2);
    add('controller', ctl, [0, 3.2, 2.6], '<b>Integrated controller</b> · sensorless variable speed · UL Type 12 / 4X', [0, Hh / 2 + 0.2, 0]);

    root.userData = { parts, CLIP, dims: { FF, IMP_R, BOWL_Y, MB, MLEN, MR, HALF }, screen: scr };
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return root;
  }

  /* flow path through the 4300 (for particles): suction flange -> bowl -> eye -> volute -> discharge */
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
     ENERGY TRANSFER STATION — packaged plate heat exchanger skid
     Plate-and-frame HX (gasketed), two vertical in-line pumps (duty/standby), primary
     and secondary headers, butterfly isolation valves, strainer, control panel on a skid.
     ================================================================================= */
  function buildETS() {
    const root = new T.Group(); root.name = 'ETS';
    const M = { frame: MAT.steelPaint(), plate: MAT.plate(), hot: MAT.hot(), cold: MAT.cold(), galv: MAT.galv(), dark: MAT.dark(), casing: MAT.casing(), motor: MAT.motor(), rubber: MAT.rubber() };
    const parts = {};
    const add = (name, obj, ex, label, anchor) => { root.add(obj); parts[name] = { obj, home: obj.position.clone(), ex: new T.Vector3(...ex), label, anchor: new T.Vector3(...(anchor || [0, 0, 0])) }; return obj; };

    // skid base (channel frame)
    const skid = new T.Group();
    const L = 26, Wd = 11, Hc = 0.9;
    [[0, -Wd / 2], [0, Wd / 2]].forEach(([x, z]) => { const c = mesh(new T.BoxGeometry(L, Hc, 0.5), M.frame); c.position.set(x, Hc / 2, z); skid.add(c); });
    for (let i = 0; i < 6; i++) { const c = mesh(new T.BoxGeometry(0.5, Hc * 0.8, Wd), M.frame); c.position.set(-L / 2 + 0.6 + i * (L - 1.2) / 5, Hc * 0.4, 0); skid.add(c); }
    const deck = mesh(new T.BoxGeometry(L, 0.08, Wd), M.galv); deck.position.y = Hc + 0.04; skid.add(deck);
    add('skid', skid, [0, -1.2, 0], '<b>Skid</b> · factory-built, tested, one crane lift', [L / 2 - 1, Hc, Wd / 2]);

    // plate heat exchanger: fixed frame plate, pressure plate, plate pack, tie bars, carrying bar
    const hx = new T.Group(); const HXH = 10, HXW = 4.6, PACK = 6.0, X0 = -9;
    const fixed = mesh(new T.BoxGeometry(0.6, HXH, HXW), M.frame); fixed.position.set(X0, Hc + HXH / 2, 0); hx.add(fixed);
    const press = mesh(new T.BoxGeometry(0.5, HXH, HXW), M.frame); press.position.set(X0 + PACK + 0.6, Hc + HXH / 2, 0); hx.add(press);
    const pack = new T.Group();
    const N = 48; for (let i = 0; i < N; i++) {
      const p = mesh(new T.BoxGeometry(PACK / N * 0.62, HXH - 1.0, HXW - 0.5), i % 2 ? M.plate : M.galv); p.position.set(X0 + 0.45 + (i + 0.5) * PACK / N, Hc + HXH / 2, 0); pack.add(p);
      if (i % 2 === 0) { const gk = mesh(new T.BoxGeometry(PACK / N * 0.3, HXH - 0.9, 0.08), M.rubber); gk.position.set(X0 + 0.45 + (i + 1) * PACK / N, Hc + HXH / 2, HXW / 2 - 0.2); pack.add(gk); }
    }
    hx.add(pack); hx.userData.pack = pack;
    // carrying bar + guide bar + support column
    const cb = mesh(new T.BoxGeometry(PACK + 3.2, 0.35, 0.35), M.galv); cb.position.set(X0 + (PACK + 3.2) / 2 - 0.2, Hc + HXH + 0.2, 0); hx.add(cb);
    const col = mesh(new T.BoxGeometry(0.5, HXH + 0.4, 0.8), M.frame); col.position.set(X0 + PACK + 2.8, Hc + (HXH + 0.4) / 2, 0); hx.add(col);
    // tie bars (6) with nuts
    [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].forEach(([vy, vz]) => {
      const tb = mesh(cyl(0.12, PACK + 2.0, 16), M.galv); tb.rotation.z = Math.PI / 2;
      tb.position.set(X0 + PACK / 2 + 0.3, Hc + HXH / 2 + vy * (HXH / 2 - 0.6), vz * (HXW / 2 + 0.25)); hx.add(tb);
    });
    // four nozzles on the fixed plate: hot in/out (top/bottom), cold in/out
    const noz = [[1, 1, M.hot], [-1, 1, M.hot], [1, -1, M.cold], [-1, -1, M.cold]];
    noz.forEach(([vy, vz, m]) => { const n = mesh(cyl(0.55, 1.4, 32), m); n.rotation.z = Math.PI / 2; n.position.set(X0 - 0.9, Hc + HXH / 2 + vy * (HXH / 2 - 1.2), vz * 1.2); hx.add(n); });
    add('hx', hx, [0, 0, -7], '<b>Plate heat exchanger</b> · gasketed plates, counter-flow, close approach temperature', [X0 + PACK / 2, Hc + HXH + 0.5, 0]);

    // piping: primary (hot, red) loop and secondary (cold, blue) loop with headers
    const pipes = new T.Group();
    function run(pts, r, m) { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.02); const t = mesh(new T.TubeGeometry(c, 140, r, 28, false), m); pipes.add(t); return c; }
    const yTop = Hc + HXH / 2 + (HXH / 2 - 1.2), yBot = Hc + HXH / 2 - (HXH / 2 - 1.2);
    const hotIn  = run([[X0 - 1.6, yTop, 1.2], [X0 - 2.6, yTop, 1.2], [X0 - 2.6, yTop + 1.6, 1.2], [-L / 2 - 1.5, yTop + 1.6, 1.2]], 0.48, M.hot);
    const hotOut = run([[X0 - 1.6, yBot, 1.2], [X0 - 3.6, yBot, 1.2], [X0 - 3.6, yBot - 1.2, 3.6], [-L / 2 - 1.5, yBot - 1.2, 3.6]], 0.48, M.hot);
    const coldIn = run([[X0 - 1.6, yBot, -1.2], [X0 - 2.2, yBot, -1.2], [X0 - 2.2, Hc + 1.5, -1.2], [1.5, Hc + 1.5, -3.2], [4.5, Hc + 1.5, -3.2]], 0.48, M.cold);
    const coldOut = run([[X0 - 1.6, yTop, -1.2], [X0 - 3.2, yTop, -1.2], [X0 - 3.2, yTop + 0.8, -3.4], [L / 2 + 1.5, yTop + 0.8, -3.4]], 0.48, M.cold);
    // secondary pump suction/discharge headers
    const sucHdr = run([[4.5, Hc + 1.5, -3.2], [5.5, Hc + 1.5, -3.2], [5.5, Hc + 1.5, 3.2], [15, Hc + 1.5, 3.2]], 0.5, M.cold);
    add('piping', pipes, [0, 3.2, 0], '<b>Primary + secondary piping</b> · hot side red, cold side blue', [-L / 2 + 1, yTop + 1.8, 1.2]);

    // two vertical in-line pumps (duty / standby), simplified from the 4300 model at 0.55 scale
    const pumps = new T.Group();
    [[9, -3.2], [9, 3.2]].forEach(([x, z], i) => {
      const p = buildPump4300(); p.scale.setScalar(0.55); p.position.set(x, Hc + 1.5, z); p.rotation.y = Math.PI / 2; pumps.add(p);
      pumps.userData['p' + i] = p;
    });
    add('pumps', pumps, [5, 0, 0], '<b>Duty + standby Design Envelope pumps</b> · parallel sensorless control', [9, Hc + 7, 3.2]);

    // butterfly valves (lever) on headers
    const valves = new T.Group();
    [[5.5, Hc + 1.5, 0], [-L / 2 - 0.4, yTop + 1.6, 1.2], [L / 2 + 0.4, yTop + 0.8, -3.4]].forEach(([x, y, z]) => {
      const body = mesh(cyl(0.8, 0.45, 32), M.dark); body.rotation.x = Math.PI / 2; body.position.set(x, y, z);
      if (x === 5.5) body.rotation.set(0, 0, Math.PI / 2);
      valves.add(body); const lev = mesh(new T.BoxGeometry(1.4, 0.12, 0.2), M.galv); lev.position.set(x + 0.4, y + 1.0, z); valves.add(lev);
      const st = mesh(cyl(0.08, 0.6, 12), M.galv); st.position.set(x, y + 0.7, z); valves.add(st);
    });
    add('valves', valves, [0, 2.2, 3], '<b>Isolation valves</b> · lever butterfly, every branch', [5.5, Hc + 2.6, 0]);

    // control panel
    const panel = new T.Group();
    const cab = mesh(new T.BoxGeometry(2.8, 6.5, 1.6), M.dark); cab.position.set(L / 2 - 2.4, Hc + 3.25, -Wd / 2 + 1.4); panel.add(cab);
    const hmi = new T.Mesh(new T.PlaneGeometry(1.7, 1.1), new T.MeshBasicMaterial({ color: 0x0b1116, clippingPlanes: [CLIP] })); hmi.position.set(L / 2 - 2.4, Hc + 4.6, -Wd / 2 + 2.21); panel.add(hmi); panel.userData.screen = hmi;
    add('panel', panel, [3, 0, -3], '<b>Station controller</b> · supply temperature + differential pressure, BMS-ready', [L / 2 - 2.4, Hc + 6.6, -Wd / 2 + 1.4]);

    root.userData = { parts, CLIP, curves: { hotIn, hotOut, coldIn, coldOut, sucHdr }, dims: { L, Wd, Hc, HXH, X0, PACK } };
    root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return root;
  }

  /* ---------- live controller screen ---------- */
  function makeScreen(w = 640, h = 388) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    function draw(s) {
      x.fillStyle = '#05090c'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#0f1a20'; x.fillRect(0, 0, w, 56);
      x.fillStyle = '#5fd3e6'; x.font = '600 26px "IBM Plex Mono", monospace'; x.fillText(s.title || 'DESIGN ENVELOPE', 22, 38);
      x.fillStyle = '#5ee08a'; x.beginPath(); x.arc(w - 30, 28, 9, 0, 7); x.fill();
      x.fillStyle = '#eef1f3'; x.font = '500 76px "IBM Plex Mono", monospace'; x.fillText(s.big, 22, 146);
      x.font = '400 28px "IBM Plex Mono", monospace'; x.fillStyle = '#9aa6af';
      (s.rows || []).forEach((r, i) => { x.fillText(r[0], 22, 206 + i * 40); x.fillStyle = '#eef1f3'; x.textAlign = 'right'; x.fillText(r[1], w - 22, 206 + i * 40); x.textAlign = 'left'; x.fillStyle = '#9aa6af'; });
      x.fillStyle = '#1e2a31'; x.fillRect(22, h - 34, w - 44, 14); x.fillStyle = '#5ee08a'; x.fillRect(22, h - 34, (w - 44) * (s.bar || 0), 14);
      tex.needsUpdate = true;
    }
    return { canvas: c, tex, draw };
  }

  /* ---------- studio: renderer, lights, env, floor ---------- */
  function studio(canvas, o = {}) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: !!o.alpha, preserveDrawingBuffer: !!o.preserve });
    renderer.setPixelRatio(o.dpr || Math.min(2, window.devicePixelRatio || 1));
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || 0.95;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.localClippingEnabled = true;
    const scene = new T.Scene();
    const bg = new T.Color(o.bg || 0x0d0f12); if (!o.alpha) scene.background = bg;
    scene.fog = new T.Fog(bg, o.fogNear || 30, o.fogFar || 80);
    scene.add(new T.HemisphereLight(0xd6dee6, 0x16110d, 0.3));
    const key = new T.DirectionalLight(0xfff0de, 2.4); key.position.set(9, 16, 11); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); const sc = key.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 60; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new T.DirectionalLight(0x88d4ff, 1.5); rim.position.set(-12, 9, -10); scene.add(rim);
    const kick = new T.SpotLight(0xff5a4a, 1.2, 40, 0.5, 0.6); kick.position.set(-8, 3, 9); scene.add(kick);
    // env map: soft studio with two strip lights for crisp reflections on metal
    const pm = new T.PMREMGenerator(renderer); const es = new T.Scene();
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#5d6771'); gr.addColorStop(0.5, '#1d2227'); gr.addColorStop(1, '#07080a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#ffffff'; g.fillRect(60, 40, 40, 120); g.fillRect(330, 30, 70, 60); g.fillStyle = '#cfe8ff'; g.fillRect(440, 70, 26, 110);
    const et = new T.CanvasTexture(cv); et.mapping = T.EquirectangularReflectionMapping; et.encoding = T.sRGBEncoding;
    scene.environment = pm.fromEquirectangular(et).texture;
    if (!o.noFloor) {
      const fl = new T.Mesh(new T.CircleGeometry(60, 96), new T.MeshStandardMaterial({ color: o.floor || 0x050607, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.0 }));
      fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl); scene.userData.floor = fl;
    }
    return { renderer, scene, key, rim };
  }

  global.AFT = { buildPump4300, buildETS, pumpFlowPoint, makeScreen, studio, IN, MM, MAT };
})(window);
