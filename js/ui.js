/* Page chrome: nav state, mobile menu, onboarding (home, once per session), counters, energy bench. */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = $('.nav');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    const btn = nav.querySelector('.menu-btn');
    btn && btn.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); btn.textContent = o ? 'Close' : 'Menu'; });
    nav.querySelectorAll('nav a').forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); btn && (btn.textContent = 'Menu'); }));
  }

  // onboarding: draw the line, set the word, hand over to the page (home only, once per session)
  const intro = $('#intro');
  if (intro) {
    let seen = false; try { seen = sessionStorage.getItem('aft-intro') === '1'; sessionStorage.setItem('aft-intro', '1'); } catch (e) {}
    if (seen || reduce) intro.remove();
    else {
      intro.querySelectorAll('path').forEach(p => p.style.setProperty('--len', Math.ceil(p.getTotalLength())));
      setTimeout(() => { intro.classList.add('done'); setTimeout(() => intro.remove(), 800); }, 1650);
    }
  }

  // counters
  const nums = $$('[data-count]');
  const fmt = (n, el) => (el.dataset.pre || '') + Math.round(n).toLocaleString('en-US') + (el.dataset.suf || '');
  nums.forEach(n => (n.textContent = fmt(+n.dataset.count, n)));
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const n = e.target, v = +n.dataset.count, t0 = performance.now(), dur = +n.dataset.dur || 1300;
      (function step(now) { const k = Math.min(1, (now - t0) / dur), q = 1 - Math.pow(1 - k, 3); n.textContent = fmt(v * q, n); if (k < 1) requestAnimationFrame(step); })(t0);
    }), { threshold: 0.5 });
    nums.forEach(n => { n.textContent = fmt(0, n); io.observe(n); });
  }

  // energy bench (home)
  const load = $('#bench-load');
  if (load) {
    const P100 = 7.5, RPM = 1800;
    const energy = q => { const sp = Math.sqrt(0.3 + 0.7 * q * q); return { sp, de: P100 * sp ** 3, cs: P100 * (0.6 + 0.4 * q) }; };
    const svg = $('#curve');
    const W = 560, H = 340, L = 52, R = 540, Tp = 24, B = 296, x = v => L + (v - 0.3) / 0.7 * (R - L), y = v => B - v / P100 * (B - Tp);
    let d1 = '', d2 = '', area = '';
    for (let i = 0; i <= 60; i++) { const v = 0.3 + 0.7 * i / 60, k = energy(v); d1 += (i ? 'L' : 'M') + x(v).toFixed(1) + ' ' + y(k.cs).toFixed(1); d2 += (i ? 'L' : 'M') + x(v).toFixed(1) + ' ' + y(k.de).toFixed(1); }
    for (let i = 60; i >= 0; i--) { const v = 0.3 + 0.7 * i / 60; area += 'L' + x(v).toFixed(1) + ' ' + y(energy(v).cs).toFixed(1); }
    const grid = [0, 2.5, 5, 7.5].map(v => `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e6ea"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    const xs = [0.3, 0.5, 0.7, 0.9, 1].map(v => `<text x="${x(v)}" y="${B + 22}" text-anchor="middle">${Math.round(v * 100)}%</text>`).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<g font-family="Archivo, sans-serif" font-size="12" fill="#68717a">${grid}${xs}<text x="${L}" y="${Tp - 8}">kW</text><text x="${R}" y="${B + 40}" text-anchor="end">building load</text></g>
      <path d="${d2}${area}Z" fill="#1f9d5a" fill-opacity=".08"/>
      <path d="${d1}" fill="none" stroke="#9aa3ab" stroke-width="2" stroke-dasharray="6 5"/>
      <path d="${d2}" fill="none" stroke="#b3121f" stroke-width="3"/>
      <text x="${x(0.34)}" y="${y(energy(0.34).cs) - 12}" font-family="Archivo, sans-serif" font-size="12.5" fill="#68717a">Constant speed</text>
      <text x="${x(0.42)}" y="${y(energy(0.42).de) + 24}" font-family="Archivo, sans-serif" font-size="12.5" fill="#b3121f" font-weight="600">Design Envelope</text>
      <g id="mk"><line id="mkL" stroke="#1f9d5a" stroke-width="3"/><circle id="mkA" r="6" fill="#b3121f" stroke="#fff" stroke-width="2"/><circle id="mkB" r="5" fill="#9aa3ab" stroke="#fff" stroke-width="2"/></g>`;
    const mkL = svg.querySelector('#mkL'), mkA = svg.querySelector('#mkA'), mkB = svg.querySelector('#mkB');
    function upd() {
      const q = +load.value / 100, e = energy(q);
      load.style.setProperty('--p', ((load.value - load.min) / (load.max - load.min) * 100) + '%');
      $('#bLoad').textContent = load.value + '%';
      $('#bRpm').textContent = Math.round(RPM * e.sp).toLocaleString('en-IN') + ' rpm';
      $('#bDe').textContent = e.de.toFixed(2) + ' kW'; $('#bCs').textContent = e.cs.toFixed(2) + ' kW';
      $('#bSave').textContent = Math.max(0, Math.round((1 - e.de / e.cs) * 100)) + '%';
      const X = x(q); mkL.setAttribute('x1', X); mkL.setAttribute('x2', X); mkL.setAttribute('y1', y(e.cs)); mkL.setAttribute('y2', y(e.de));
      mkA.setAttribute('cx', X); mkA.setAttribute('cy', y(e.de)); mkB.setAttribute('cx', X); mkB.setAttribute('cy', y(e.cs));
    }
    load.addEventListener('input', upd); upd();
  }
})();
