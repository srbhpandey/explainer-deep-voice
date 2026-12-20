// Scene type "page": a comic-book page of panels that slam in on cue words.
// Each panel can hold artwork (a crop of an image, slow push-in), a drawn night city
// with a landmark tower, flying saucers, a tractor beam, lasers, explosions, an energy
// shield, speed lines, fireworks and flyers; plus caption boxes, speech balloons and
// big sound-effect words (which also queue a sound in window.SFX).
// Positions are % of the panel (x of width, y of height); sizes (s, r, w) are % of width.
// A cue is a spoken word/phrase, or a number = seconds after the scene starts.
window.__TYPES = (window.__TYPES || []).concat(api => {
  const { el, anim, rise, cueTime, byId, SFX, tickers, BACK } = api;
  const NS = 'http://www.w3.org/2000/svg';
  const DATA = window.__DATA, ART = DATA.art || {};
  const svg = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = p => 1 - Math.pow(1 - clamp(p), 3);
  const easeIn = p => Math.pow(clamp(p), 2.2);
  const sound = (t, kind) => { if (kind) SFX.push([+t.toFixed(3), kind]); };
  const pts = list => list.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  let uid = 0;

  function grad(defs, id, stops, x2 = 0, y2 = 1) {
    const g = svg('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, defs);
    stops.forEach(([o, c, a = 1]) => svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
    return `url(#${id})`;
  }

  function at(sc, cue, fallback) {
    if (cue == null) return fallback ?? byId[sc.id].start;
    return typeof cue === 'number' ? byId[sc.id].start + cue : cueTime(sc, cue, 0, 1);
  }

  // ---- drawn night city + supertall tower ---------------------------------------
  function tower(g, cx, base, h, defs) {
    const w = h * 0.17, fill = grad(defs, 'tw' + (++uid), [[0, '#eaf6ff'], [0.45, '#9fc0de'], [1, '#2a4a78']], 1, 0);
    // stepped setbacks, left and right offset so it reads as a spiralling tower
    const L = [[0, 1], [0.16, 0.8], [0.29, 0.64], [0.41, 0.5], [0.52, 0.38], [0.61, 0.28], [0.69, 0.2], [0.76, 0.13], [0.82, 0.08]];
    const R = L.map(([y, x], i) => [Math.min(0.84, y + (i ? 0.035 : 0)), x]);
    const out = [];
    L.forEach(([y, x], i) => { out.push([cx - x * w / 2, base - y * h]); if (L[i + 1]) out.push([cx - x * w / 2, base - L[i + 1][0] * h]); });
    out.push([cx - 0.035 * w, base - 0.84 * h], [cx - 0.008 * w, base - h], [cx + 0.008 * w, base - h], [cx + 0.035 * w, base - 0.86 * h]);
    for (let i = R.length - 1; i >= 0; i--) { const [y, x] = R[i]; if (R[i + 1]) out.push([cx + x * w / 2, base - R[i + 1][0] * h]); out.push([cx + x * w / 2, base - y * h]); }
    svg('polygon', { points: pts(out), fill, stroke: '#0a1a3a', 'stroke-width': Math.max(1.5, h * 0.004) }, g);
    for (let k = 1; k < 26; k++) {
      const y = base - (k / 27) * 0.82 * h, half = (1 - k / 30) * w * 0.36;
      svg('line', { x1: cx - half, x2: cx + half, y1: y, y2: y, stroke: '#ffffff', 'stroke-opacity': 0.25, 'stroke-width': Math.max(1, h * 0.002) }, g);
    }
    svg('line', { x1: cx, x2: cx, y1: base, y2: base - 0.9 * h, stroke: '#bff6ff', 'stroke-opacity': 0.55, 'stroke-width': Math.max(1.5, h * 0.004) }, g);
    const tip = svg('circle', { cx, cy: base - h, r: Math.max(3, h * 0.012), fill: '#ff3b3b' }, g);
    tickers.push(t => tip.setAttribute('opacity', Math.sin(t * 6) > 0 ? 1 : 0.25));
    return { top: [cx, base - h], mid: [cx, base - 0.55 * h] };
  }

  function city(root, W, H, o, defs) {
    const sky = o.dusk ? [[0, '#14062e'], [0.55, '#5b1f6e'], [1, '#ff8a3d']] : [[0, '#010818'], [0.55, '#06205a'], [1, '#1b6fc2']];
    svg('rect', { x: 0, y: 0, width: W, height: H, fill: grad(defs, 'sk' + (++uid), sky) }, root);
    for (let i = 0; i < (o.stars ?? 50); i++)
      svg('circle', { cx: rnd() * W, cy: rnd() * H * 0.6, r: (0.4 + rnd() * 1.4) * W / 600, fill: '#fff', opacity: (0.3 + rnd() * 0.7).toFixed(2) }, root);
    if (o.moon) svg('circle', { cx: W * o.moon[0] / 100, cy: H * o.moon[1] / 100, r: W * 0.07, fill: '#fff6d8', opacity: 0.92 }, root);
    const hz = H * (o.horizon ?? 88) / 100, u = W / 100;
    [['#0a2458', 0.28, 0], ['#04112e', 0.2, 1]].forEach(([c, hmax, lit]) => {
      let x = -2 * u;
      while (x < W) {
        const bw = (5 + rnd() * 9) * u, bh = H * (0.06 + rnd() * hmax) * (lit ? 0.85 : 1);
        svg('rect', { x, y: hz - bh, width: bw, height: bh + 2, fill: c }, root);
        if (lit) for (let wy = hz - bh + 1.5 * u; wy < hz - u; wy += 2.2 * u)
          for (let wx = x + u; wx < x + bw - u; wx += 2 * u)
            if (rnd() < 0.35) svg('rect', { x: wx, y: wy, width: 0.7 * u, height: 0.9 * u, fill: rnd() < 0.7 ? '#ffd56b' : '#7ff3ff', opacity: 0.8 }, root);
        x += bw + rnd() * 1.5 * u;
      }
    });
    svg('rect', { x: 0, y: hz, width: W, height: H - hz, fill: grad(defs, 'wt' + (++uid), [[0, '#0b2c66'], [1, '#010818']]) }, root);
    for (let i = 0; i < 18; i++) svg('rect', { x: rnd() * W, y: hz + rnd() * (H - hz), width: (3 + rnd() * 10) * u, height: 0.5 * u, fill: '#7ff3ff', opacity: 0.25 }, root);
    if (!o.tower) return null;
    const g = svg('g', {}, root);
    return { g, ...tower(g, W * (o.tower.x ?? 50) / 100, hz + 2, H * (o.tower.h ?? 80) / 100, defs) };
  }

  // ---- saucers ------------------------------------------------------------------
  function saucer(root, s, defs) {
    const g = svg('g', {}, root);
    svg('ellipse', { cx: 0, cy: -s * 0.12, rx: s * 0.22, ry: s * 0.2, fill: grad(defs, 'dm' + (++uid), [[0, '#d8fff0', 0.95], [1, '#3ad99a', 0.55]]), stroke: '#0c3b2a', 'stroke-width': s * 0.015 }, g);
    const alien = svg('text', { x: 0, y: -s * 0.06, 'font-size': s * 0.2, 'text-anchor': 'middle' }, g);
    alien.textContent = '\u{1F47D}';
    svg('ellipse', { cx: 0, cy: 0, rx: s * 0.5, ry: s * 0.13, fill: grad(defs, 'hl' + (++uid), [[0, '#f2f6fa'], [0.5, '#8a99ad'], [1, '#3b4658']]), stroke: '#141a24', 'stroke-width': s * 0.018 }, g);
    const lights = [];
    for (let i = 0; i < 7; i++) lights.push(svg('circle', { cx: (i - 3) * s * 0.13, cy: s * 0.03, r: s * 0.028, fill: '#7dff6a' }, g));
    tickers.push(t => lights.forEach((l, i) => l.setAttribute('fill', Math.floor(t * 8 + i) % 3 ? '#7dff6a' : '#fff59a')));
    return g;
  }

  function ufoTrack(o, sc, W, H) {
    const x = W * o.x / 100, y = H * o.y / 100, ph = rnd() * 6;
    const tin = at(sc, o.in), tout = o.out != null ? at(sc, o.out) : Infinity;
    return t => {
      const pin = ease((t - tin) / 1.4);
      let px = x + (1 - pin) * (o.fromX ?? 0) * W / 100, py = y - (1 - pin) * H * 0.7, rot = (1 - pin) * -12;
      py += Math.sin(t * 2.2 + ph) * H * 0.008; rot += Math.sin(t * 1.7 + ph) * 3;
      if (t > tout) { const q = easeIn((t - tout) / 1.3); px += q * W * (o.fleeX ?? 0.4); py -= q * H * 1.1; rot += q * 540; }
      return [px, py, rot];
    };
  }

  // ---- effects --------------------------------------------------------------------
  function starburst(root, r, colors) {
    const g = svg('g', {}, root);
    colors.forEach((c, k) => {
      const rr = r * (1 - k * 0.28), list = [];
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, m = i % 2 ? 0.55 : 1 + (i % 4 ? 0 : 0.18); list.push([Math.cos(a) * rr * m, Math.sin(a) * rr * m]); }
      svg('polygon', { points: pts(list), fill: c, stroke: k ? 'none' : '#000', 'stroke-width': r * 0.03 }, g);
    });
    return g;
  }
  const hexPts = r => pts([...Array(6)].map((_, i) => [Math.cos(Math.PI / 6 + i * Math.PI / 3) * r, Math.sin(Math.PI / 6 + i * Math.PI / 3) * r]));

  function artImg(parent, spec, pw, ph) {
    const a = ART[spec.art] || { src: spec.art, w: 1, h: 1 };
    const [cx, cy, cw, ch] = spec.crop || [0, 0, 1, 1];
    const k = Math.max(pw / (cw * a.w), ph / (ch * a.h));
    const img = el('img', 'art', parent);
    img.src = a.src;
    Object.assign(img.style, { width: a.w * k + 'px', height: a.h * k + 'px',
      left: (-(cx * a.w * k) + (pw - cw * a.w * k) / 2) + 'px', top: (-(cy * a.h * k) + (ph - ch * a.h * k) / 2) + 'px' });
    if (spec.flip) img.style.transform = 'scaleX(-1)';
    return img;
  }

  function addTower(p, sc, tw, X, Y, W) {
    const L = p.lift || {}, tl = L.cue != null ? at(sc, L.cue) : Infinity, td = L.drop != null ? at(sc, L.drop) : Infinity;
    const S = p.towerShake || {}, ts0 = at(sc, S.cue, tl), ts1 = S.until != null ? at(sc, S.until) : td;
    tickers.push(t => {
      let dy = 0, dx = 0;
      if (t > tl) dy = -Y(L.dy || 6) * ease((t - tl) / (L.dur || 3));
      if (t > td) dy *= 1 - ease((t - td) / 0.9);
      if (t > ts0 && t < ts1) { const a = W * 0.006 * (S.amp || 1); dx = Math.sin(t * 61) * a; dy += Math.cos(t * 47) * a * 0.5; }
      tw.g.setAttribute('transform', `translate(${dx.toFixed(1)},${dy.toFixed(1)})`);
    });
  }

  function addUfos(p, sc, fx, fdefs, X, Y, W, H, tw, tIn) {
    const tracks = (p.ufos || []).map(o => {
      const g = saucer(fx, X(o.s || 30), fdefs), track = ufoTrack(o, sc, W, H);
      if (o.sound !== false) sound(at(sc, o.in, tIn) + 0.1, 'ufo');
      tickers.push(t => { const [px, py, rot] = track(t); g.setAttribute('transform', `translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${rot.toFixed(1)})`); });
      return track;
    });
    if (!p.beam || !tracks.length) return;
    const B = p.beam, on = at(sc, B.on), off = B.off != null ? at(sc, B.off) : Infinity, track = tracks[B.ufo || 0];
    const sz = X(p.ufos[B.ufo || 0].s || 30), target = B.to ? [X(B.to[0]), Y(B.to[1])] : (tw ? tw.mid : [W / 2, H]);
    const poly = svg('polygon', { fill: grad(fdefs, 'bm' + (++uid), [[0, '#b6ff5c', 0.85], [1, '#3dff8a', 0.15]]), opacity: 0 }, fx);
    fx.insertBefore(poly, fx.children[1]);   // behind the saucers
    sound(on, 'hum');
    tickers.push(t => {
      const [px, py] = track(t), live = t >= on && t < off, wide = X(B.width || 22);
      poly.setAttribute('opacity', live ? (0.55 + 0.25 * Math.sin(t * 37)).toFixed(2) : 0);
      poly.setAttribute('points', `${px - sz * 0.15},${py + sz * 0.08} ${px + sz * 0.15},${py + sz * 0.08} ${target[0] + wide / 2},${target[1]} ${target[0] - wide / 2},${target[1]}`);
    });
  }

  function addLasers(p, sc, fx, X, Y, W) {
    (p.lasers || []).forEach(L => {
      const t1 = at(sc, L.cue), n = L.n || 3, col = L.color || '#ff3b6b';
      for (let k = 0; k < n; k++) {
        const ts = t1 + k * (L.gap || 0.22), j = (rnd() - 0.5) * (L.spread || 6);
        const from = [X(L.from[0]), Y(L.from[1])], to = [X(L.to[0] + j), Y(L.to[1] + j)];
        const glow = svg('line', { stroke: col, 'stroke-width': W * 0.03, 'stroke-linecap': 'round', opacity: 0 }, fx);
        const core = svg('line', { stroke: '#fff', 'stroke-width': W * 0.008, 'stroke-linecap': 'round', opacity: 0 }, fx);
        if (k === 0 || L.everyZap) sound(ts, 'zap');
        tickers.push(t => {
          const q = (t - ts) / 0.32, vis = q >= 0 && q <= 1, head = ease(q / 0.4), tail = ease((q - 0.45) / 0.55);
          const lerp = f => [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
          const [a, b] = [lerp(tail), lerp(head)];
          [glow, core].forEach((ln, m) => {
            ln.setAttribute('opacity', vis ? (m ? 1 : 0.45) : 0);
            ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]);
          });
        });
      }
    });
  }

  function addShield(S, sc, fx, X, Y, W) {
    const ts = at(sc, S.cue), r = X(S.r || 30), g = svg('g', { opacity: 0 }, fx);
    svg('polygon', { points: hexPts(r), fill: '#06eaf8', 'fill-opacity': 0.13, stroke: '#06eaf8', 'stroke-width': W * 0.035, 'stroke-opacity': 0.3 }, g);
    svg('polygon', { points: hexPts(r), fill: 'none', stroke: '#c9fdff', 'stroke-width': W * 0.008 }, g);
    for (let k = 0; k < 6; k++) svg('polygon', { points: hexPts(r * 0.3), transform: `translate(${Math.cos(k * Math.PI / 3) * r * 0.52},${Math.sin(k * Math.PI / 3) * r * 0.52})`, fill: 'none', stroke: '#06eaf8', 'stroke-opacity': 0.55, 'stroke-width': W * 0.004 }, g);
    sound(ts, S.sound || 'zap');
    tickers.push(t => {
      const q = ease((t - ts) / 0.35), pulse = 1 + Math.sin(t * 9) * 0.015;
      g.setAttribute('opacity', t < ts ? 0 : (0.75 + 0.25 * Math.sin(t * 13)).toFixed(2));
      g.setAttribute('transform', `translate(${X(S.x)},${Y(S.y)}) scale(${(q * pulse).toFixed(3)}) rotate(${(t * 12) % 360})`);
    });
  }

  function addBooms(p, sc, fx, X, Y) {
    (p.booms || []).forEach(b => {
      const tb = at(sc, b.cue), hold = b.hold || 1.2, g = starburst(fx, X(b.s || 22), b.colors || ['#ff3b1f', '#ff9f1c', '#fff35c']);
      sound(tb, b.sound === undefined ? 'boom' : b.sound);
      tickers.push(t => {
        const q = t - tb, s = q < 0 ? 0 : q < 0.22 ? ease(q / 0.22) * 1.2 : 1.2 - 0.2 * ease((q - 0.22) / 0.3);
        g.setAttribute('transform', `translate(${X(b.x)},${Y(b.y)}) scale(${s.toFixed(3)}) rotate(${(q * 40).toFixed(1)})`);
        g.setAttribute('opacity', q > hold ? Math.max(0, 1 - (q - hold) / 0.4).toFixed(2) : 1);
      });
    });
  }

  function addSpeed(S, sc, fx, X, Y, W, H, tIn) {
    const ts = at(sc, S.cue, tIn), c = S.center || [50, 50];
    const lines = [...Array(40)].map(() => svg('line', { stroke: S.color || '#fff', 'stroke-width': W * 0.004, opacity: 0 }, fx));
    tickers.push(t => {
      let s = (Math.floor(t * 12) * 7919) % 2147483647 || 1;
      const r2 = () => (s = (s * 16807) % 2147483647) / 2147483647;
      lines.forEach(ln => {
        const a = r2() * Math.PI * 2, R = Math.hypot(W, H) * 0.7, r0 = R * (0.35 + r2() * 0.25), cx = X(c[0]), cy = Y(c[1]);
        ln.setAttribute('x1', cx + Math.cos(a) * r0); ln.setAttribute('y1', cy + Math.sin(a) * r0);
        ln.setAttribute('x2', cx + Math.cos(a) * R); ln.setAttribute('y2', cy + Math.sin(a) * R);
        ln.setAttribute('opacity', t >= ts ? (0.35 + r2() * 0.4).toFixed(2) : 0);
      });
    });
  }

  function addFireworks(F, sc, fx, X, Y, W, tIn) {
    const ts = at(sc, F.cue, tIn), cols = ['#ffd23f', '#ff4f8b', '#06eaf8', '#7dff6a', '#ffffff'];
    for (let b = 0; b < (F.n || 7); b++) {
      const tb = ts + b * (F.gap || 0.55), cx = X(10 + rnd() * 80), cy = Y(8 + rnd() * 40), col = cols[b % cols.length];
      const rays = [...Array(22)].map(() => svg('line', { stroke: col, 'stroke-width': W * 0.006, 'stroke-linecap': 'round', opacity: 0 }, fx));
      if (F.sound) sound(tb, F.sound);
      tickers.push(t => {
        const q = (t - tb) / 1.3;
        rays.forEach((ln, k) => {
          const a = k / rays.length * Math.PI * 2, R = X(13) * ease(q), r0 = R * 0.55 * ease(q * 1.2), drop = q * q * Y(4);
          ln.setAttribute('x1', cx + Math.cos(a) * r0); ln.setAttribute('y1', cy + Math.sin(a) * r0 + drop);
          ln.setAttribute('x2', cx + Math.cos(a) * R); ln.setAttribute('y2', cy + Math.sin(a) * R + drop);
          ln.setAttribute('opacity', q < 0 || q > 1 ? 0 : (1 - q).toFixed(2));
        });
      });
    }
  }

  // flyers: a round crop of the artwork that streaks across (e.g. the falcon diving)
  function addFlyers(p, sc, cam, X, Y, W) {
    (p.fly || []).forEach(f => {
      const tf = at(sc, f.cue), sz = W * (f.size || 30) / 100, box = el('div', 'flyer', cam), rot = f.rot || 0;
      Object.assign(box.style, { width: sz + 'px', height: sz + 'px' });
      artImg(box, f, sz, sz);
      const pos = ([x, y], s) => `translate(${X(x) - sz / 2}px,${Y(y) - sz / 2}px) scale(${s}) rotate(${rot}deg)`;
      sound(tf, f.sound === undefined ? 'whoosh' : f.sound);
      anim(box, [{ opacity: 0, transform: pos(f.from, 0.5) }, { opacity: 1, transform: pos(f.from, 0.7), offset: 0.12 },
                 { opacity: 1, transform: pos(f.to, 1) }], tf, f.dur || 0.8, 'cubic-bezier(.5,0,.75,1)');
      if (f.vanish != null) anim(box, [{ opacity: 1 }, { opacity: 0 }], at(sc, f.vanish), 0.3, 'linear', 'forwards');
    });
  }

  function addShakes(p, sc, shake, W) {
    const list = (p.shake || []).map(s => [at(sc, s.cue), s.dur || 0.5, s.amp || 1]);
    if (!list.length) return;
    tickers.push(t => {
      let dx = 0, dy = 0;
      list.forEach(([ts, d, a]) => { const q = (t - ts) / d; if (q >= 0 && q < 1) { const m = (1 - q) * W * 0.02 * a; dx += Math.sin(t * 90) * m; dy += Math.cos(t * 73) * m * 0.7; } });
      shake.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
    });
  }

  // lettering sits outside the camera so it never zooms
  function letter(p, sc, pan, W, tIn) {
    if (p.caption) {
      const c = typeof p.caption === 'string' ? { text: p.caption } : p.caption;
      rise(el('div', 'ccap ' + (c.pos || 'tl'), pan, c.text), at(sc, c.cue, tIn + 0.25), 0.35);
    }
    (p.balloons || []).forEach((b, k) => {
      const bal = el('div', `bal ${b.kind || 'hero'} tail-${b.tail || 'bl'}`, pan, b.text);
      Object.assign(bal.style, { left: b.x + '%', top: b.y + '%', width: (b.w || 50) + '%' });
      anim(bal, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.5)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }],
           at(sc, b.cue, tIn + 0.5 + k * 0.6), 0.45, BACK);
    });
    (p.texts || []).concat((p.sfx || []).map(s => ({ ...s, cls: 'sfxw ' + (s.cls || '') }))).forEach(s => {
      const node = el('div', 'ctext ' + (s.cls || ''), pan, s.text), ts = at(sc, s.cue, tIn + 0.3), rot = s.rot || 0;
      Object.assign(node.style, { left: s.x + '%', top: s.y + '%', fontSize: (s.size || 14) * W / 100 + 'px' });
      if (s.color) node.style.setProperty('--sfx', s.color);
      anim(node, [{ opacity: 0, transform: `translate(-50%,-50%) scale(.2) rotate(${rot - 20}deg)` },
                  { opacity: 1, transform: `translate(-50%,-50%) scale(1.25) rotate(${rot}deg)`, offset: 0.6 },
                  { opacity: 1, transform: `translate(-50%,-50%) scale(1) rotate(${rot}deg)` }], ts, 0.35, 'ease-out');
      if (s.sound) sound(ts, s.sound);
    });
    (p.images || []).forEach(m => {
      const img = el('img', 'cimg', pan); img.src = m.src;
      Object.assign(img.style, { left: m.x + '%', top: m.y + '%', width: m.w + '%' });
      anim(img, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], at(sc, m.cue, tIn + 0.3), 0.6, BACK);
    });
  }

  function panel(sc, page, p, i, t0, tEnd) {
    const [bx, by, bw, bh] = p.box || [0, 0, 100, 100];
    const pan = el('div', 'panel' + (p.cls ? ' ' + p.cls : ''), page);
    Object.assign(pan.style, { left: bx + '%', top: by + '%', width: bw + '%', height: bh + '%' });
    const r = pan.getBoundingClientRect(), W = r.width, H = r.height, X = v => W * v / 100, Y = v => H * v / 100;
    const tIn = at(sc, p.cue, t0 + 0.05 + i * 0.1);
    anim(pan, [{ opacity: 0, transform: 'scale(1.12) rotate(-1deg)' }, { opacity: 1, transform: 'none' }], tIn, 0.4, BACK);
    if (i && p.whoosh !== false) sound(tIn, 'whoosh');
    const shake = el('div', 'shake', pan), cam = el('div', 'cam', shake), [z0, z1] = p.zoom || [1, 1.08];
    cam.style.transformOrigin = (p.focus || [50, 50]).map(v => v + '%').join(' ');
    anim(cam, [{ transform: `scale(${z0})` }, { transform: `scale(${z1})` }], tIn, Math.max(1, tEnd - tIn), 'linear');

    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sky' }, cam), defs = svg('defs', {}, root);
    const tw = p.sky ? city(root, W, H, p.sky, defs) : (root.remove(), null);
    if (p.art) artImg(cam, p.art, W, H);
    const fx = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fx' }, cam), fdefs = svg('defs', {}, fx);
    if (tw && (p.lift || p.towerShake)) addTower(p, sc, tw, X, Y, W);
    addUfos(p, sc, fx, fdefs, X, Y, W, H, tw, tIn);
    addLasers(p, sc, fx, X, Y, W);
    if (p.shield) addShield(p.shield, sc, fx, X, Y, W);
    addBooms(p, sc, fx, X, Y);
    if (p.speed) addSpeed(p.speed, sc, fx, X, Y, W, H, tIn);
    if (p.fireworks) addFireworks(p.fireworks, sc, fx, X, Y, W, tIn);
    addFlyers(p, sc, cam, X, Y, W);
    addShakes(p, sc, shake, W);
    letter(p, sc, pan, W, tIn);
  }

  return {
    page(sc, box, t0) {
      const page = el('div', 'cpage', box), tEnd = byId[sc.id].end + 0.6;
      (sc.panels || []).forEach((p, i) => panel(sc, page, p, i, t0, tEnd));
    },
  };
});
