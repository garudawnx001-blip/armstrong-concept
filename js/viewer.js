/* Shared 3D viewer: smooth damped camera, on-demand rendering, adaptive resolution,
   poster -> live handover and DOM callouts. Touch: horizontal drag turns the model,
   vertical swipes keep scrolling the page, two fingers zoom. Desktop: drag to turn,
   ctrl/⌘ + wheel or trackpad pinch to zoom; a plain wheel scrolls the page. */
(function (global) {
  const T = global.THREE;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x));

  // aspect bands: each has a fixed vertical FOV so the poster still and the live render match exactly
  const BANDS = [
    { id: 'p', min: 0.0, max: 0.8, fov: 40, minAspect: 0.5 },
    { id: 's', min: 0.8, max: 1.25, fov: 32, minAspect: 0.8 },
    { id: 'w', min: 1.25, max: 9, fov: 26, minAspect: 1.25 },
  ];
  const bandFor = a => BANDS.find(b => a >= b.min && a < b.max) || BANDS[2];

  function Viewer(o) {
    const canvas = o.canvas, stage = o.stage || canvas.parentElement;
    const S = global.AFT.studio(canvas, { preserve: !!o.preserve });
    const renderer = S.renderer, scene = S.scene;
    const camera = new T.PerspectiveCamera(32, 1, 0.1, 500);
    const isTouch = matchMedia('(pointer: coarse)').matches;
    let dpr = o.dpr || Math.min(global.devicePixelRatio || 1, isTouch ? 1.75 : 2);
    let band = BANDS[1], width = 1, height = 1;

    // spherical camera state: current (c) and goal (g)
    const c = { th: 0.6, ph: 1.2, fit: 7, tx: 0, ty: 4, tz: 0, sx: 0 }, g = Object.assign({}, c);
    let zoom = 1, zoomGoal = 1, auto = 0;
    const lim = Object.assign({ phMin: 0.25, phMax: 1.5, zMin: 0.45, zMax: 1.8 }, o.limits || {});
    function radius(fit) { const v = band.fov * Math.PI / 180, h = 2 * Math.atan(Math.tan(v / 2) * band.minAspect); return fit / Math.sin(Math.min(v, h) / 2); }
    function apply() {
      const r = radius(c.fit) * zoom;
      camera.position.set(c.tx + r * Math.sin(c.ph) * Math.sin(c.th), c.ty + r * Math.cos(c.ph), c.tz + r * Math.sin(c.ph) * Math.cos(c.th));
      camera.lookAt(c.tx, c.ty, c.tz);
      if (Math.abs(c.sx) > 1e-4) camera.setViewOffset(width, height, c.sx * width, 0, width, height); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    function setView(v, instant) {
      if (v.th !== undefined) { // shortest way round
        let d = v.th - c.th; d = Math.atan2(Math.sin(d), Math.cos(d)); g.th = c.th + d;
      }
      ['ph', 'fit'].forEach(k => v[k] !== undefined && (g[k] = v[k]));
      g.sx = v.shift || 0;
      if (v.target) { g.tx = v.target[0]; g.ty = v.target[1]; g.tz = v.target[2]; }
      zoomGoal = 1;
      if (instant) { Object.assign(c, g); zoom = zoomGoal; apply(); }
      invalidate();
    }

    /* ---- input ---- */
    canvas.style.touchAction = 'pan-y';
    const pts = new Map(); let pinch0 = 0, zoom0 = 1, lastInput = -1e9;
    canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.pointerType }); if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoomGoal; }
      lastInput = performance.now(); stage.classList.add('grabbing'); });
    canvas.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1) {
        const k = 4.2 / Math.max(320, width);
        g.th -= dx * k * 1.6;
        if (p.t === 'mouse') g.ph = clamp(g.ph - dy * k * 1.2, lim.phMin, lim.phMax);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) zoomGoal = clamp(zoom0 * pinch0 / d, lim.zMin, lim.zMax);
      }
      lastInput = performance.now(); invalidate();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; if (!pts.size) stage.classList.remove('grabbing'); };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => canvas.addEventListener(n, up));
    canvas.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); zoomGoal = clamp(zoomGoal * Math.exp(e.deltaY * 0.0025), lim.zMin, lim.zMax); lastInput = performance.now(); invalidate(); }, { passive: false });
    function zoomBy(f) { zoomGoal = clamp(zoomGoal * f, lim.zMin, lim.zMax); invalidate(); }

    /* ---- sizing ---- */
    function resize() {
      const b = canvas.getBoundingClientRect(); width = Math.max(1, b.width); height = Math.max(1, b.height);
      band = bandFor(width / height);
      renderer.setPixelRatio(dpr); renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.fov = band.fov; camera.updateProjectionMatrix();
      apply(); invalidate(); if (o.onResize) o.onResize(band, width, height);
    }
    new ResizeObserver(resize).observe(canvas);

    /* ---- visibility ---- */
    let visible = true;
    if ('IntersectionObserver' in global) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) invalidate(); }, { rootMargin: '100px' }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate(); });

    /* ---- loop: render only when something changes ---- */
    const manual = !!global.__manual; let fakeNow = 0;
    const sched = () => { if (!manual) requestAnimationFrame(loop); };
    let need = true, frames = 0, posterGone = false, ms = [], last = manual ? 0 : performance.now(), running = false;
    function invalidate() { need = true; if (!running && !manual) { running = true; requestAnimationFrame(loop); } }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || document.hidden) { running = false; return; }
      // damped camera
      const k = 1 - Math.exp(-dt * (global.__camRate || (reduce ? 30 : 5.5)));
      if (o.autoRotate && auto > 0 && now - lastInput > 2500 && !reduce) g.th += dt * 0.12 * auto;
      let moving = false;
      ['th', 'ph', 'fit', 'tx', 'ty', 'tz', 'sx'].forEach(key => { const d = g[key] - c[key]; if (Math.abs(d) > 1e-4) { c[key] += d * k; moving = true; } else c[key] = g[key]; });
      const dz = zoomGoal - zoom; if (Math.abs(dz) > 1e-4) { zoom += dz * k; moving = true; } else zoom = zoomGoal;
      const busy = o.onFrame ? o.onFrame(dt, now / 1000) : false;
      if (moving || busy || need || (o.autoRotate && auto > 0 && !reduce)) {
        apply(); renderer.render(scene, camera); need = false; frames++;
        if (o.onRendered && o.onRendered(camera, width, height)) need = true;
        if (!posterGone && frames >= 2) { posterGone = true; if (o.poster) setTimeout(() => o.poster.classList.add('gone'), 16); if (o.onLive) o.onLive(); }
        // adaptive resolution: if frames are slow, lower the pixel ratio a step
        const ft = dt * 1000; if (ft > 0) { ms.push(ft); if (ms.length > 45) { const avg = ms.reduce((a, b) => a + b, 0) / ms.length; ms = [];
          if (!manual && avg > 26 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); resize(); } } }
        sched();
      } else { running = false; ms = []; }
    }

    const api = {
      renderer, scene, camera, setView, invalidate, zoomBy, resize,
      get band() { return band; },
      setAuto(v) { auto = v; invalidate(); },
      project(v3, out) { const p = v3.clone().project(camera); out.x = (p.x + 1) / 2 * width; out.y = (1 - p.y) / 2 * height; out.z = p.z; return out; },
      renderNow() { apply(); renderer.render(scene, camera); },
      step(dt) { fakeNow += dt * 1000; need = true; loop(fakeNow); },
      ease, BANDS,
    };
    resize(); apply();
    return api;
  }

  /* Callouts that never sit on the machine.
     Wide stages: cards go into the free margin beside the model's on-screen bounds, joined to the
     part by a thin leader line, stacked so they never overlap each other.
     No margin (phones, close-ups): the part gets a small numbered marker and the names are listed
     outside the stage (legend element). */
  function Callouts(layer, legend) {
    const items = []; let active = [], lastNum = null;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'leaders'); layer.appendChild(svg);
    const v = new T.Vector3(), out = {}, box = new T.Box3(), corner = new T.Vector3();
    const GAP = 26, PAD = 14, MIN_W = 640;
    function refresh() {
      active = items.filter(it => it.on);
      active.forEach((it, i) => { it.n = i + 1; it.num.textContent = it.n; });
      items.forEach(it => { if (!it.on) { it.dot.classList.remove('on'); it.card.classList.remove('on'); it.path.setAttribute('d', ''); } });
      if (legend) {
        legend.innerHTML = active.map(it => `<li><span class="n">${it.n}</span><span>${it.html}</span></li>`).join('');
        legend.hidden = !active.length || !lastNum;
      }
    }
    function place(viewer, w, h, model) { layout(viewer, w, h, model); return fade(); }
    // opacity is driven per rendered frame (not CSS time) so fades stay smooth in rendered films too
    function fade() {
      let busy = false;
      const numbered = layer.classList.contains('numbered');
      const tgt = it => [it.dot.classList.contains('on') ? 1 : 0, it.card.classList.contains('on') && !numbered ? 1 : 0];
      // outgoing labels clear first; incoming ones wait, so two sets never overlap
      const leaving = items.some(it => { const [td, tc] = tgt(it); return (td === 0 && (it.da || 0) > 0.04) || (tc === 0 && (it.ca || 0) > 0.04); });
      items.forEach(it => {
        const [td, tc] = tgt(it);
        it.da = it.da === undefined ? 0 : it.da; it.ca = it.ca === undefined ? 0 : it.ca;
        const step = (a, t) => t < a ? (a - t < 0.04 ? t : a + (t - a) * 0.35) : (leaving ? a : (t - a < 0.02 ? t : a + (t - a) * 0.2));
        const nd = step(it.da, td), nc = step(it.ca, tc);
        if (nd !== td || nc !== tc) busy = true;
        if (nd !== it.da) { it.da = nd; it.dot.style.opacity = nd.toFixed(3); }
        if (nc !== it.ca) { it.ca = nc; it.card.style.opacity = nc.toFixed(3); it.path.style.opacity = nc.toFixed(3); }
      });
      return busy;
    }
    function layout(viewer, w, h, model) {
      if (!active.length) { layer.classList.remove('numbered'); return; }
      // on-screen bounds of the model
      let minX = 1e9, maxX = -1e9;
      if (model) {
        // tight screen bounds from each mesh's bounding sphere
        const cam = viewer.camera, f = (h / 2) / Math.tan(cam.fov * Math.PI / 360);
        model.traverseVisible(m => {
          if (!m.isMesh || m.isInstancedMesh || !m.geometry) return;
          const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
          corner.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld);
          const r = g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis(), d = corner.distanceTo(cam.position);
          if (d <= r) return;
          viewer.project(corner, out); if (out.z >= 1) return;
          const rp = r * f / d; minX = Math.min(minX, out.x - rp); maxX = Math.max(maxX, out.x + rp);
        });
      }
      else { minX = w * 0.3; maxX = w * 0.7; }
      minX = Math.max(0, minX); maxX = Math.min(w, maxX);
      const sides = { left: [], right: [] };
      let numbered = w < MIN_W;
      active.forEach(it => {
        v.copy(it.pos); viewer.project(v, out); it.x = out.x; it.y = out.y;
        it.vis = out.z < 1 && out.x > 4 && out.x < w - 4 && out.y > 4 && out.y < h - 4;
        if (!it.cw) { it.card.style.visibility = 'hidden'; it.card.classList.add('measure'); it.cw = it.card.offsetWidth; it.ch = it.card.offsetHeight; it.card.classList.remove('measure'); it.card.style.visibility = ''; }
        const roomL = minX - GAP - PAD, roomR = w - maxX - GAP - PAD;
        let side = it.side || (it.x < (minX + maxX) / 2 ? 'left' : 'right');
        if ((side === 'left' ? roomL : roomR) < it.cw) side = side === 'left' ? 'right' : 'left';
        if ((side === 'left' ? roomL : roomR) < it.cw) numbered = true;
        it.s = side; if (it.vis) sides[side].push(it);
      });
      layer.classList.toggle('numbered', numbered);
      if (legend && numbered !== lastNum) { lastNum = numbered; legend.hidden = !numbered || !active.length; }
      // dots
      active.forEach(it => { it.dot.classList.toggle('on', it.vis); it.dot.style.transform = `translate3d(${it.x.toFixed(1)}px,${it.y.toFixed(1)}px,0)`; });
      if (numbered) { active.forEach(it => { it.card.classList.remove('on'); it.path.setAttribute('d', ''); }); return; }
      // stack cards per side without overlap
      ['left', 'right'].forEach(s => {
        const list = sides[s].sort((a, b) => a.y - b.y);
        let y = PAD;
        list.forEach(it => { it.cy = Math.max(y, it.y - it.ch / 2); y = it.cy + it.ch + 8; });
        const over = y - 8 - (h - PAD); if (over > 0) { for (let i = list.length - 1, lim = h - PAD; i >= 0; i--) { const it = list[i]; it.cy = Math.min(it.cy, lim - it.ch); lim = it.cy - 8; } }
        list.forEach(it => {
          const cx = s === 'left' ? Math.max(PAD, minX - GAP - it.cw) : Math.min(w - PAD - it.cw, maxX + GAP);
          it.card.style.transform = `translate3d(${cx.toFixed(1)}px,${it.cy.toFixed(1)}px,0)`; it.card.classList.add('on');
          const ex = s === 'left' ? cx + it.cw : cx, ey = it.cy + it.ch / 2, mx = s === 'left' ? ex + 12 : ex - 12;
          it.path.setAttribute('d', `M${it.x.toFixed(1)} ${it.y.toFixed(1)} L${mx.toFixed(1)} ${ey.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`);
        });
      });
      active.forEach(it => { if (!it.vis) { it.card.classList.remove('on'); it.path.setAttribute('d', ''); } });
    }
    return {
      add(html, cls, side) {
        const dot = document.createElement('span'); dot.className = 'cdot' + (cls ? ' ' + cls : ''); const num = document.createElement('i'); dot.appendChild(num);
        const card = document.createElement('div'); card.className = 'ccard'; card.innerHTML = html;
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.appendChild(path);
        layer.appendChild(dot); layer.appendChild(card);
        const it = { dot, num, card, path, html, on: false, pos: new T.Vector3(), side }; items.push(it); return it;
      },
      refresh, place,
    };
  }

  global.Viewer = Viewer; global.Callouts = Callouts; global.VEase = ease;
})(window);
