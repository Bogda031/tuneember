(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* reveal on scroll */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .15, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal, .fr').forEach(el => io.observe(el));

  /* statement: split into words */
  const st = document.getElementById('statement');
  let words = [];
  if (st) {
    st.innerHTML = st.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
    words = [...st.querySelectorAll('.w')];
  }

  /* scroll-driven effects */
  const hero = document.getElementById('heroShot');
  let ticking = false;
  function onScroll() {
    ticking = false;
    const vh = innerHeight;
    if (hero) {
      const r = hero.getBoundingClientRect();
      const p = clamp((vh - r.top) / (vh * .75), 0, 1);
      hero.style.setProperty('--p', reduce ? 1 : (p * p * (3 - 2 * p)).toFixed(4));
      hero.parentElement.style.setProperty('--p', p.toFixed(3));
    }
    if (st && words.length) {
      const r = st.getBoundingClientRect();
      const p = clamp((vh * .85 - r.top) / (r.height + vh * .35), 0, 1);
      const lit = p * (words.length + 4);
      words.forEach((w, i) => w.style.setProperty('--o', reduce ? 1 : (.18 + .82 * clamp(lit - i, 0, 1)).toFixed(3)));
    }
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* per-song demo chart */
  const F = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const songs = [
    { n: 'Late-night ballad', t: 'Warm low end, the voice brought forward, sibilance softened.', g: [2.5, 2.2, 1.2, -.4, 0, 1.2, 2.4, .6, -1.6, -1] },
    { n: 'Club anthem', t: 'Deep sub and a tight kick, cleaner mids, crisp highs.', g: [5.2, 4.6, 2, -1.2, -1.8, -.6, 0, 1.1, 1.8, 2.2] },
    { n: 'Acoustic live', t: 'Natural body, with open detail on strings and the room.', g: [0, .4, 1, .6, 0, .5, 1.6, 2.6, 2.1, 1.5] },
    { n: 'Hip-hop', t: '808s heavy but controlled, vocals kept clear on top.', g: [4, 5, 2.6, 0, -1.2, 0, 1.6, 1, 0, .6] }
  ];
  const W = 900, H = 320, L = 44, R = 12, T = 14, B = 34, DB = 7;
  const x = f => L + (Math.log10(f / 20) / Math.log10(20000 / 20)) * (W - L - R);
  const y = g => T + (1 - (g + DB) / (2 * DB)) * (H - T - B);
  const grid = document.getElementById('grid');
  const curve = document.getElementById('curve'), area = document.getElementById('area');
  if (grid && curve) {
    const ns = 'http://www.w3.org/2000/svg';
    const add = (tag, attrs, txt) => { const e = document.createElementNS(ns, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt) e.textContent = txt; grid.appendChild(e); };
    [-6, -3, 0, 3, 6].forEach(g => {
      add('line', { x1: L, x2: W - R, y1: y(g), y2: y(g), class: g === 0 ? 'zero' : '' });
      add('text', { x: 0, y: y(g) + 4 }, (g > 0 ? '+' : '') + g + ' dB');
    });
    [[50, '50'], [100, '100'], [500, '500'], [1000, '1k'], [5000, '5k'], [10000, '10k']].forEach(([f, l]) => add('text', { x: x(f), y: H - 8, 'text-anchor': 'middle' }, l + ' Hz'));

    // smooth path through points (monotone-ish Catmull-Rom)
    const N = 90;
    function sample(g) {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const lf = Math.log10(20) + (i / (N - 1)) * (Math.log10(20000) - Math.log10(20));
        const f = Math.pow(10, lf);
        // log-domain interpolation between bands, cosine smoothing
        let k = 0; while (k < F.length - 2 && f > F[k + 1]) k++;
        const a = Math.log10(F[k]), b = Math.log10(F[k + 1]);
        let t = clamp((lf - a) / (b - a), 0, 1); t = (1 - Math.cos(Math.PI * t)) / 2;
        const v = f < F[0] ? g[0] : f > F[F.length - 1] ? g[g.length - 1] : g[k] + (g[k + 1] - g[k]) * t;
        pts.push([x(f), y(v)]);
      }
      return pts;
    }
    function path(pts) {
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
        const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
        d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
      return d;
    }
    let cur = sample(songs[0].g), anim;
    const draw = pts => { const d = path(pts); curve.setAttribute('d', d); area.setAttribute('d', `${d} L${W - R} ${y(-DB)} L${L} ${y(-DB)} Z`); };
    draw(cur);
    const nameEl = document.getElementById('demoName'), textEl = document.getElementById('demoText');
    const btns = [...document.querySelectorAll('#seg button')];
    function select(i) {
      btns.forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
      nameEl.textContent = songs[i].n; textEl.textContent = songs[i].t;
      const from = cur.map(p => p.slice()), to = sample(songs[i].g);
      cancelAnimationFrame(anim);
      if (reduce) { cur = to; draw(cur); return; }
      const t0 = performance.now(), dur = 900;
      const step = now => {
        let t = clamp((now - t0) / dur, 0, 1); const e = 1 - Math.pow(1 - t, 4);
        cur = from.map((p, k) => [p[0], p[1] + (to[k][1] - p[1]) * e]);
        draw(cur); if (t < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    btns.forEach((b, i) => {
      b.addEventListener('click', () => { select(i); stopAuto(); });
      b.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const n = (i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length;
          btns[n].focus(); select(n); stopAuto();
        }
      });
    });
    // gentle auto-advance while visible, until the visitor picks one
    let auto = null, idx = 0;
    const stopAuto = () => { clearInterval(auto); auto = null; userPicked = true; };
    let userPicked = false;
    const demo = document.querySelector('.demo');
    if (!reduce && demo) new IntersectionObserver(es => es.forEach(e => {
      if (userPicked) return;
      if (e.isIntersecting && !auto) auto = setInterval(() => { idx = (idx + 1) % songs.length; select(idx); }, 3200);
      else if (!e.isIntersecting && auto) { clearInterval(auto); auto = null; }
    }), { threshold: .5 }).observe(demo);
  }

  /* waveform lanes */
  document.querySelectorAll('.lane .bar').forEach((bar, li) => {
    const on = bar.parentElement.classList.contains('on');
    let s = 7 + li * 13; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    let rects = '';
    const n = 64;
    for (let i = 0; i < n; i++) {
      const h = 4 + Math.abs(Math.sin(i * .35 + li)) * 14 + rnd() * 8;
      rects += `<rect x="${(i / n * 100 + .4).toFixed(2)}%" y="${(15 - h / 2).toFixed(1)}" width="0.9%" height="${h.toFixed(1)}" rx="1"/>`;
    }
    bar.innerHTML = `<svg viewBox="0 0 100 30" preserveAspectRatio="none" style="width:100%;height:100%"><g fill="${on ? 'url(#emberline)' : '#4a4a4f'}">${rects}</g></svg>`;
    // viewBox is 0..100 wide; convert percentage x to units
    bar.querySelectorAll('rect').forEach(r => { r.setAttribute('x', parseFloat(r.getAttribute('x'))); r.setAttribute('width', .9); });
  });

  /* marquee: duplicate for a seamless loop */
  document.querySelectorAll('.track').forEach(t => { const c = t.cloneNode(true); [...c.children].forEach(ch => { ch.setAttribute('aria-hidden', 'true'); t.appendChild(ch); }); });

  /* count up */
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, end = +el.dataset.count; if (reduce || end < 10) return;
    const t0 = performance.now(), dur = 1400;
    const step = now => { const t = clamp((now - t0) / dur, 0, 1), v = Math.round(end * (1 - Math.pow(1 - t, 3)));
      el.textContent = v.toLocaleString('en-US'); if (t < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  }), { threshold: .6 });
  document.querySelectorAll('[data-count]').forEach(el => cio.observe(el));
})();
