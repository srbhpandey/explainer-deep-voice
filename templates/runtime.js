// Seekable explainer runtime. Every visual is a paused Web Animation or a pure
// "ticker" f(t), so window.seek(t) puts the page in the exact state for time t.
(() => {
  const DATA = window.__DATA, TIMING = window.__TIMING;
  const anims = [], tickers = [];
  const EASE = 'cubic-bezier(.2,.8,.2,1)', BACK = 'cubic-bezier(.34,1.56,.64,1)';
  const stage = document.getElementById('stage');
  const byId = Object.fromEntries(TIMING.scenes.map(s => [s.id, s]));

  const el = (tag, cls, parent, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) rich(e, String(text));
    if (parent) parent.appendChild(e);
    return e;
  };
  // **word** -> highlighted span. Built with text nodes only (no innerHTML).
  function rich(e, text) {
    text.split(/(\*\*[^*]+\*\*)/).forEach(part => {
      if (part.startsWith('**') && part.endsWith('**')) el('span', 'hl', e).textContent = part.slice(2, -2);
      else if (part) e.appendChild(document.createTextNode(part));
    });
  }
  const anim = (node, kf, at, dur = 0.6, easing = EASE, fill = 'both') => {
    const a = node.animate(kf, { delay: Math.max(0, at) * 1000, duration: dur * 1000, fill, easing });
    a.pause(); anims.push(a); return a;
  };
  const rise = (node, at, d = 0.6) => anim(node, [{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], at, d);
  const pop = (node, at) => anim(node, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], at, 0.5, BACK);
  const slide = (node, at, dx) => anim(node, [{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: 'none' }], at, 0.6);
  const clean = w => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}%]/gu, '');   // keeps Devanagari etc.

  // When does the narrator say `cue`? Falls back to an even spread over the scene.
  function cueTime(sc, cue, i, n) {
    const t = byId[sc.id];
    if (cue) {
      const parts = String(cue).split(/\s+/).map(clean);
      const w = t.words.findIndex((x, k) => parts.every((p, j) => t.words[k + j] && clean(t.words[k + j][0]) === p));
      if (w >= 0) return t.words[w][1] - 0.15;
    }
    const len = t.end - t.start;
    return t.start + len * (0.12 + 0.68 * (n <= 1 ? 0 : i / (n - 1)));
  }
  const fmt = (v, s) => (s.prefix || '') + v.toLocaleString('en-US', { maximumFractionDigits: s.decimals || 0, minimumFractionDigits: s.decimals || 0 }) + (s.suffix || '');
  const countUp = (node, s, at, dur = 1.4) => tickers.push(t => {
    const p = Math.min(1, Math.max(0, (t - at) / dur)), e = 1 - Math.pow(1 - p, 3);
    node.textContent = fmt((s.from || 0) + (s.value - (s.from || 0)) * e, s);
  });

  const SFX = [];                         // [time s, kind] pairs; render.py mixes assets/<kind>.wav at each
  function stamp(text, card, shaker, at, rot = -12) {
    const s = el('div', 'stamp', card, text);
    s.style.fontSize = Math.min(11, 105 / Math.max(6, String(text).length)) + 'vmin';
    anim(s, [{ opacity: 0, transform: `translate(-50%,-50%) scale(3.2) rotate(${rot * 2.3}deg)` },
             { opacity: 1, transform: `translate(-50%,-50%) scale(1) rotate(${rot}deg)` }], at, 0.2, 'cubic-bezier(.55,0,.8,.2)');
    anim(shaker, [0, -2.2, 2, -1.4, 1, -0.4, 0].map((v, i) => ({ transform: `translate(${v}vmin,${(i % 2 ? 1 : -1) * Math.abs(v) / 1.5}vmin)` })),
         at + 0.2, 0.42, 'linear', 'none');
    const flash = el('div', 'flash', document.body);
    anim(flash, [{ opacity: 0.55 }, { opacity: 0 }], at + 0.2, 0.3, 'ease-out', 'none');
    SFX.push([+(at + 0.18).toFixed(3), DATA.hud ? 'shot' : 'boom']);
    return s;
  }
  function meter(m, box, at) {
    const row = el('div', 'meter', box);
    const top = el('div', 'mtop', row); el('span', '', top, m.label); const num = el('span', 'mval', top);
    const fill = el('div', 'mfill', el('div', 'mbar', row));
    const pct = Math.max(0.02, Math.min(1, m.value / (m.max || 100)));
    rise(row, at, 0.4);
    anim(fill, [{ transform: 'scaleX(0)' }, { transform: `scaleX(${pct})` }], at + 0.2, 1.1);
    countUp(num, { ...m, decimals: m.decimals || (m.value % 1 ? 1 : 0) }, at + 0.2, 1.1);
  }
  // ---- Battle-royale HUD (DATA.hud): original look, no game logos or art ----
  const ELIMS = [];                       // times a player is knocked out (drives ALIVE + ammo)
  function airdrop(card, t0) {
    const chute = el('div', 'chute', card, '\u{1FA82}');
    el('div', 'ropes', chute);
    anim(card, [{ opacity: 1, transform: 'translateY(-120vh) rotate(-4deg)' }, { opacity: 1, transform: 'translateY(0) rotate(-1.5deg)', offset: 0.85 },
                { transform: 'translateY(-1.5vh) rotate(-1.5deg)', offset: 0.93 }, { opacity: 1, transform: 'rotate(-1.5deg)' }], t0, 1.1, 'cubic-bezier(.3,.6,.4,1)');
    anim(chute, [{ opacity: 1, transform: 'translate(-50%,0)' }, { opacity: 0, transform: 'translate(-50%,-70vh) rotate(25deg)' }], t0 + 1.15, 1.0, 'ease-in', 'forwards');
    SFX.push([+(t0 + 1.0).toFixed(3), 'thud']);
  }
  function killFeed(sc, at) {
    if (sc.eliminated === false) return;
    ELIMS.push(at);
    const feed = el('div', 'kill', document.body);
    el('span', 'kname', feed, DATA.hud.player || 'You');
    el('span', 'kgun', feed, ` \u{1F52B} ${sc.weapon || 'Skill Issue'} `);
    el('span', 'kvictim', feed, sc.tag || sc.name);
    anim(feed, [{ opacity: 0, transform: 'translateX(-30vmin)' }, { opacity: 1, transform: 'none', offset: 0.08 },
                { opacity: 1, transform: 'none', offset: 0.85 }, { opacity: 0, transform: 'none' }], at + 0.25, 4.5, 'linear', 'none');
    const big = el('div', 'knock', document.body, sc.knock || 'KNOCKED OUT');
    anim(big, [{ opacity: 0, transform: 'translateX(-50%) scale(1.6)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.12 },
               { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translateX(-50%) scale(1)' }], at + 0.25, 2.2, 'linear', 'none');
  }
  function hud(total) {
    const H = DATA.hud, top = el('div', 'hud-top', document.body);
    const comp = el('div', 'compass', top), strip = el('div', 'cstrip', comp);
    const marks = ['N', '15', '30', 'NE', '60', '75', 'E', '105', '120', 'SE', '150', '165', 'S', '195', '210', 'SW', '240', '255', 'W', '285', '300', 'NW', '330', '345'];
    for (let r = 0; r < 3; r++) marks.forEach(m => el('span', m.length < 3 ? 'cdir' : '', strip, m));
    anim(strip, [{ transform: 'translateX(0)' }, { transform: 'translateX(-38%)' }], 0, total, 'ease-in-out');
    el('div', 'cneedle', comp);
    const alive = el('div', 'alive', document.body), start = H.alive || 6;
    tickers.push(t => { alive.textContent = `ALIVE ${start - ELIMS.filter(x => t >= x + 0.25).length}`; });
    const zone = el('div', 'zone', document.querySelector('.bg'));
    anim(zone, [{ transform: 'translate(-50%,-50%) scale(1.6)' }, { transform: 'translate(-50%,-50%) scale(0.55)' }], 0, total, 'linear');
    const ztxt = el('div', 'ztxt', document.body);
    tickers.push(t => {
      const left = Math.max(0, Math.ceil(total - t));
      ztxt.textContent = `⚠ ZONE SHRINKING  ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    });
    const bottom = el('div', 'hud-bottom', document.body), hp = el('div', 'hp', bottom), fill = el('div', 'hpfill', hp);
    anim(fill, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.78)' }], 0, total, 'linear');
    const ammo = el('div', 'ammo', bottom), mag = H.ammo || 30;
    tickers.push(t => { const shot = ELIMS.filter(x => t >= x).length * 5; ammo.textContent = `${Math.max(0, mag - shot)} | ${H.reserve || 120}`; });
  }
  function plane(sec, t0) {
    const path = el('div', 'flight', sec), p = el('div', 'plane', sec, '✈️');
    anim(path, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], t0, 3.2, 'linear');
    anim(p, [{ transform: 'translate(-20vw, 0)' }, { transform: 'translate(120vw, 6vh)' }], t0, 3.2, 'linear');
    SFX.push([+(t0 + 0.1).toFixed(3), 'plane']);
  }

  // Deterministic emoji rain (seeded, so every render is identical).
  function rain(sec, chars, t0) {
    const list = [...String(chars)].filter(c => c.trim()), layer = el('div', 'rain', sec);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 18; i++) {
      const s = el('span', '', layer, list[i % list.length]);
      s.style.left = (rnd() * 92) + '%'; s.style.fontSize = (5 + rnd() * 5) + 'vmin';
      anim(s, [{ transform: `translateY(-15vh) rotate(${rnd() * 90 - 45}deg)` }, { transform: `translateY(115vh) rotate(${rnd() * 360}deg)` }],
           t0 + rnd() * 2.2, 2.2 + rnd() * 1.5, 'cubic-bezier(.4,0,.9,.6)');
    }
  }

  const BUILD = {
    title(sc, box, t0) {
      if (sc.kicker) rise(el('div', 'kicker', box, sc.kicker), t0 + 0.1);
      const h = el('h1', 'big', box);
      // Split into words but keep **highlight** spans intact across word boundaries.
      const words = String(sc.title).split(/(\*\*[^*]+\*\*)/).filter(Boolean)
        .flatMap(seg => seg.startsWith('**') ? seg.slice(2, -2).split(' ').map(w => ['hl', w]) : seg.trim().split(/\s+/).filter(Boolean).map(w => ['', w]));
      words.forEach(([hl, w], i) => { const s = el('span', 'w ' + hl, h); s.textContent = w; h.append(' '); rise(s, t0 + 0.25 + i * 0.09, 0.7); });
      const bar = el('div', 'sweep', box); anim(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], t0 + 0.7, 0.9);
      if (sc.sub) rise(el('p', 'sub', box, sc.sub), t0 + 1.0);
    },
    bullets(sc, box, t0) {
      rise(el('h2', 'head', box, sc.title), t0 + 0.1);
      const ul = el('div', 'list', box), items = sc.items || [];
      items.forEach((it, i) => {
        const row = el('div', 'row', ul); el('span', 'dot', row); el('span', '', row, it.text || it);
        slide(row, Math.max(t0 + 0.4, cueTime(sc, it.cue, i, items.length)), -80);
      });
    },
    steps(sc, box, t0) {
      rise(el('h2', 'head', box, sc.title), t0 + 0.1);
      const wrap = el('div', 'steps', box), items = sc.items || [];
      const line = el('div', 'line', wrap);
      const axis = innerHeight > innerWidth ? 'scaleY' : 'scaleX';   // portrait stacks the steps vertically
      anim(line, [{ transform: axis + '(0)' }, { transform: axis + '(1)' }], t0 + 0.4, Math.max(1, byId[sc.id].end - t0 - 1.2), 'linear');
      items.forEach((it, i) => {
        const st = el('div', 'step', wrap); el('div', 'num', st, i + 1); el('div', 'lbl', st, it.text || it);
        pop(st, Math.max(t0 + 0.4, cueTime(sc, it.cue, i, items.length)));
      });
    },
    stat(sc, box, t0) {
      const wrap = el('div', 'statwrap', box), n = el('div', 'stat', wrap); n.textContent = fmt(sc.from || 0, sc);
      pop(n, t0 + 0.2); countUp(n, sc, t0 + 0.35, sc.countFor || 1.6);
      if (sc.label) rise(el('p', 'sub', box, sc.label), t0 + 0.8);
      if (sc.ring) {
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 200 200'); svg.classList.add('ring'); wrap.prepend(svg); wrap.classList.add('ringed');
        const c = document.createElementNS(NS, 'circle'); ['cx', 'cy'].forEach(k => c.setAttribute(k, 100)); c.setAttribute('r', 90); svg.appendChild(c);
        const len = 2 * Math.PI * 90, pct = Math.min(1, sc.value / (sc.max || 100));
        c.style.strokeDasharray = len;
        anim(c, [{ strokeDashoffset: len }, { strokeDashoffset: len * (1 - pct) }], t0 + 0.35, sc.countFor || 1.6);
      }
    },
    chart(sc, box, t0) {
      rise(el('h2', 'head', box, sc.title), t0 + 0.1);
      const wrap = el('div', 'chart', box), bars = sc.bars || [], max = Math.max(...bars.map(b => b.value));
      bars.forEach((b, i) => {
        const col = el('div', 'col', wrap), v = el('div', 'val', col), bar = el('div', 'bar', col); el('div', 'lbl', col, b.label);
        const at = Math.max(t0 + 0.5, cueTime(sc, b.cue, i, bars.length));
        bar.style.height = (82 * b.value / (max || 1)) + '%';   // headroom for the value label
        if (b.highlight) bar.classList.add('accent');
        anim(bar, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], at, 0.9);
        v.textContent = fmt(0, sc); countUp(v, { ...sc, value: b.value }, at, 0.9); rise(v, at, 0.4);
      });
    },
    compare(sc, box, t0) {
      if (sc.title) rise(el('h2', 'head', box, sc.title), t0 + 0.1);
      const wrap = el('div', 'compare', box);
      [['left', -120], ['right', 120]].forEach(([k, dx], j) => {
        const side = sc[k] || {}, card = el('div', 'card ' + k, wrap);
        el('div', 'ctitle', card, side.title || '');
        (side.items || []).forEach(it => el('div', 'citem', card, it));
        slide(card, Math.max(t0 + 0.3, cueTime(sc, side.cue, j, 2)), dx);
      });
    },
    quote(sc, box, t0) {
      el('div', 'qmark', box, '“'); pop(box.lastChild, t0 + 0.1);
      const q = el('p', 'quote', box), words = byId[sc.id].words, txt = String(sc.text || sc.say).split(' ');
      txt.forEach((w, i) => {
        const s = el('span', 'qw', q, w); q.append(' ');
        const at = sc.text ? t0 + 0.3 + i * 0.07 : (words[i] ? words[i][1] : t0);
        anim(s, [{ opacity: 0.15 }, { opacity: 1 }], at, 0.25, 'linear');
      });
      if (sc.by) rise(el('p', 'by', box, '— ' + sc.by), t0 + 1.2);
    },
    chat(sc, box, t0) {
      const win = el('div', 'chatwin', box), msgs = sc.messages || [];
      el('div', 'chatbar', win, sc.title || 'Assistant'); rise(win, t0 + 0.1);
      const body = el('div', 'chatbody', win);
      msgs.forEach((m, i) => {
        const b = el('div', 'msg ' + (m.from === 'user' ? 'user' : 'ai'), body), at = Math.max(t0 + 0.5, cueTime(sc, m.cue, i, msgs.length));
        rise(b, at, 0.45);
        if (m.from === 'user') { b.textContent = m.text; return; }
        const full = m.text, cps = m.cps || 45;           // typed out, characters per second
        tickers.push(t => { const k = Math.max(0, Math.floor((t - at - 0.3) * cps)); b.textContent = full.slice(0, k) + (k < full.length && t > at ? '▌' : ''); });
      });
    },
    // Roast / "case file": avatar, name, tag, then a verdict stamp slams in on the cue word.
    roast(sc, box, t0) {
      const t = byId[sc.id], shaker = el('div', 'shaker', box), card = el('div', 'rcard', shaker);
      if (DATA.hud) airdrop(card, t0);
      else anim(card, [{ opacity: 0, transform: 'translateY(60vh) rotate(10deg)' }, { opacity: 1, transform: 'rotate(-1.5deg)' }], t0 + 0.05, 0.7, BACK);
      el('div', 'rhead', card, sc.head || `CASE FILE #${sc.n || ''}`);
      const av = el('div', 'avatar', card);
      if (sc.photo) { const img = el('img', '', av); img.src = sc.photo; } else el('span', 'emo', av, sc.emoji || '\u{1F608}');
      pop(av, t0 + 0.35);
      rise(el('div', 'rname', card, sc.name), t0 + 0.5);
      rise(el('div', 'rtag', card, sc.tag || ''), t0 + 0.65);
      const at1 = sc.cue ? cueTime(sc, sc.cue, 0, 1) + 0.15 : t.start + 0.45 * (t.end - t.start);
      const s1 = stamp(sc.crime, card, shaker, at1);
      if (DATA.hud) killFeed(sc, at1);
      if (sc.crime2) {
        const at2 = sc.cue2 ? cueTime(sc, sc.cue2, 0, 1) + 0.15 : t.start + 0.75 * (t.end - t.start);
        const strike = el('div', 'strike', s1); anim(strike, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], at2 - 0.25, 0.25);
        stamp(sc.crime2, card, shaker, at2, 9).classList.add('stamp2');
      }
      if (sc.meter) meter(sc.meter, box, at1 + 0.5);
      if (sc.joke) rise(el('div', 'joke', box, sc.joke), at1 + 0.9, 0.5);
    },
    end(sc, box, t0) {
      const h = el('h1', 'big', box, sc.title); rise(h, t0 + 0.15, 0.8);
      if (sc.sub) rise(el('p', 'sub', box, sc.sub), t0 + 0.6);
      if (sc.cta) pop(el('div', 'cta', box, sc.cta), t0 + 1.0);
    },
  };

  // Plug-in scene types: templates/types/<type>.js push a factory onto window.__TYPES.
  (window.__TYPES || []).forEach(f => Object.assign(BUILD, f({ el, rich, anim, rise, pop, slide, cueTime, countUp, byId, SFX, tickers, EASE, BACK })));

  function buildScene(sc, idx) {
    const t = byId[sc.id], next = TIMING.scenes[idx + 1];
    const sec = el('section', 'scene t-' + (sc.type || 'bullets'), stage), box = el('div', 'inner', sec);
    const t0 = Math.max(0, t.start - 0.15), out = next ? next.start - 0.3 : TIMING.total + 1;
    anim(sec, [{ opacity: 0 }, { opacity: 1 }], t0, 0.45, EASE);
    anim(sec, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-30px) scale(.98)' }], out, 0.3, 'ease-in', 'forwards');
    anim(box, [{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }], t0, Math.max(0.5, out - t0 + 0.3), 'linear');
    (BUILD[sc.type] || BUILD.bullets)(sc, box, t0);
    if (sc.rain) rain(sec, sc.rain, t0 + 0.3);
    if (sc.plane) plane(sec, t0 + 0.1);
    if (sc.boom) SFX.push([+(t0 + (typeof sc.boom === 'number' ? sc.boom : 0.3)).toFixed(3), 'boom']);
  }

  function chrome() {
    const total = TIMING.total;
    document.querySelectorAll('.blob').forEach((b, i) => anim(b,
      [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${i % 2 ? -18 : 22}vmin,${i ? 14 : -12}vmin) scale(${1.2 + i * 0.1})` }],
      0, total, 'ease-in-out'));
    if (DATA.brand) el('div', 'brand', document.body, DATA.brand);
    if (DATA.hud) hud(total);
    const bar = el('div', 'progress', document.body);
    anim(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 0, total, 'linear');
    if (!DATA.captions) return;
    const cap = el('div', 'caption', document.body), chunks = [];
    TIMING.scenes.forEach(s => { for (let i = 0; i < s.words.length; i += 6) chunks.push(s.words.slice(i, i + 6)); });
    tickers.push(t => {
      const c = chunks.find(c => t >= c[0][1] - 0.1 && t <= c[c.length - 1][2] + 0.25);
      cap.style.opacity = c ? 1 : 0;
      if (!c) return;
      cap.replaceChildren(...c.map(w => { const s = document.createElement('span'); s.textContent = w[0] + ' '; if (t >= w[1]) s.className = 'on'; return s; }));
    });
  }

  DATA.scenes.forEach(buildScene);
  chrome();
  window.DURATION = TIMING.total;
  window.SFX = SFX.sort((x, y) => x[0] - y[0]);
  window.seek = t => { anims.forEach(a => { a.currentTime = t * 1000; }); tickers.forEach(f => f(t)); };
  window.seek(0);
  // Preview in a normal browser: ?play, then click, plays in real time with the narration.
  if (location.search.includes('play')) {
    const au = new Audio(DATA.audio || 'vo/full.wav');
    const go = () => { au.play(); const s = performance.now(); const f = () => { const t = (performance.now() - s) / 1000; window.seek(t); if (t < TIMING.total) requestAnimationFrame(f); }; f(); };
    document.body.addEventListener('click', go, { once: true });
  }
})();
