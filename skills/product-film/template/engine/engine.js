// product-film-kit engine: builds a film from window.STORYBOARD and exposes seek(t).
// Every motion is a tween; seek(t) puts the whole page into its state at time t, so any
// frame is reproducible regardless of machine speed.
(() => {
  const SB = window.STORYBOARD;
  const BOXES = window.BOXES || {};
  const SHOTS = window.SHOTS || {};
  const BPM = SB.bpm || 100;
  const BEAT = 60 / BPM;
  const bt = (k) => k * BEAT;
  const WIN = { left: 210, top: 250, width: 1500, height: 790, bar: 44 };
  const VP = { left: WIN.left, top: WIN.top + WIN.bar, width: WIN.width, height: WIN.height - WIN.bar };
  const issues = [];
  const warn = (scene, message, time = null) => issues.push({ scene, message, time });

  // ------------------------------------------------------------------ tween engine
  const E = {
    linear: (t) => t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    outQuint: (t) => 1 - Math.pow(1 - t, 5),
    inCubic: (t) => t * t * t,
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  const tracks = new Map();
  const SFX = [];
  const VOICE = [];
  const els = (target) => (typeof target === 'string' ? [...document.querySelectorAll(target)] : [target]);

  function tw(target, start, dur, props, ease = 'outQuint', stagger = 0) {
    els(target).forEach((el, i) => {
      if (!tracks.has(el)) tracks.set(el, {});
      const tr = tracks.get(el);
      for (const [prop, [from, to]] of Object.entries(props)) {
        (tr[prop] = tr[prop] || []).push({ start: start + i * stagger, dur, from, to, ease: E[ease] });
      }
    });
  }
  const sfx = (t, name, gain = 1) => { if (SB.audio?.sfx !== false) SFX.push({ t: +t.toFixed(4), name, gain }); };

  function valueAt(list, t) {
    let active = null;
    for (const tween of list) if (tween.start <= t && (!active || tween.start >= active.start)) active = tween;
    if (!active) return list.reduce((a, b) => (b.start < a.start ? b : a)).from;
    const q = active.dur <= 0 ? 1 : Math.min(1, Math.max(0, (t - active.start) / active.dur));
    return active.from + (active.to - active.from) * active.ease(q);
  }
  const propAt = (el, prop, t, fallback) => (tracks.get(el)?.[prop] ? valueAt(tracks.get(el)[prop], t) : fallback);

  function seek(t) {
    for (const [el, props] of tracks) {
      const s = {};
      for (const [prop, list] of Object.entries(props)) s[prop] = valueAt(list, t);
      if (el._apply) { el._apply(s); continue; }
      if ('opacity' in s) el.style.opacity = s.opacity.toFixed(4);
      const tr = [];
      if ('x' in s || 'y' in s) tr.push(`translate(${(s.x || 0).toFixed(2)}px, ${(s.y || 0).toFixed(2)}px)`);
      if ('scale' in s) tr.push(`scale(${s.scale.toFixed(4)})`);
      if (tr.length) el.style.transform = tr.join(' ');
      if ('blur' in s) el.style.filter = s.blur > 0.05 ? `blur(${s.blur.toFixed(2)}px)` : 'none';
    }
    document.querySelectorAll('[data-lit-at]').forEach((el) => el.classList.toggle('lit', t >= +el.dataset.litAt));
    window.__t = t;
  }

  // ------------------------------------------------------------------ helpers
  const film = document.getElementById('film');
  const h = (tag, cls, html = '', parent = film) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (html) el.innerHTML = html;
    parent.appendChild(el);
    return el;
  };
  const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const words = (s = '') => String(s).trim().split(/\s+/).filter(Boolean);
  // *a few words* in a headline become the accent colour.
  const wordSpans = (s) => {
    let on = false;
    return words(s).map((w) => {
      let text = w;
      if (text.startsWith('*')) { on = true; text = text.slice(1); }
      const closes = /\*[.,!?…:;]*$/.test(text);
      if (closes) text = text.replace(/\*([.,!?…:;]*)$/, '$1');
      const span = `<span class="w${on ? ' accent' : ''}">${esc(text)}</span>`;
      if (closes) on = false;
      return span;
    }).join(' ');
  };

  function caption(layout, { eyebrow, headline, sub }) {
    const el = h('div', `cap ${layout}`);
    el.innerHTML = `${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ''}`
      + `<div class="head">${wordSpans(headline)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}`;
    return el;
  }
  function capIn(el, t, step = BEAT / 4) {
    tw(el, t, 0.01, { opacity: [0, 1] }, 'linear');
    const eyebrow = el.querySelector('.eyebrow');
    if (eyebrow) tw(eyebrow, t, 0.6, { opacity: [0, 1], y: [14, 0] });
    const ws = [...el.querySelectorAll('.w')];
    ws.forEach((w, i) => tw(w, t + 0.1 + i * step, 0.8, { opacity: [0, 1], blur: [14, 0], y: [22, 0] }));
    const sub = el.querySelector('.sub');
    if (sub) tw(sub, t + 0.25 + ws.length * step, 0.7, { opacity: [0, 1], y: [12, 0] });
  }
  const capOut = (el, t) => tw(el, t, 0.45, { opacity: [1, 0], y: [0, -16] }, 'inCubic');

  const ICONS = {
    shield: '<path d="M12 3l7 4v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V7z"/><path d="M9 12l2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    person: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 11l2 2 4-4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chart: '<path d="M4 20h16"/><path d="M7 16V9"/><path d="M12 16V5"/><path d="M17 16v-4"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.spark}</svg>`;

  // ------------------------------------------------------------------ chrome: background, window, badge, cursor
  const brand = SB.brand || {};
  const root = document.documentElement.style;
  if (brand.accent) root.setProperty('--accent', brand.accent);
  if (brand.ink) root.setProperty('--ink', brand.ink);
  if (brand.background) root.setProperty('--bg', brand.background);
  if (brand.font) root.setProperty('--font', brand.font);
  h('div', 'bg', '<div class="blob b1"></div><div class="blob b2"></div><div class="grain"></div>');

  const win = h('div', 'win', `<div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span>
    <span class="url"><b>${esc(SB.product || 'Product')}</b>${SB.windowLabel ? ` · ${esc(SB.windowLabel)}` : ''}</span></div>`);
  const vp = h('div', 'vp', '', win);
  const badge = SB.badge === false ? null : h('div', 'badge', esc(SB.badge || 'Demo data · fictional'));
  const ripple = h('div', 'ripple');
  const cursor = h('div', 'cursor', '<svg viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.5L9.5 19z" fill="#0f1b33" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>');
  tw(ripple, 0, 0, { opacity: [0, 0], scale: [1, 1], x: [0, 0], y: [0, 0] }, 'linear');
  tw(cursor, 0, 0, { opacity: [0, 0], scale: [1, 1], x: [0, 0], y: [0, 0] }, 'linear');
  tw(win, 0, 0, { opacity: [0, 0], x: [0, 0], y: [0, 0], scale: [1, 1] }, 'linear');

  // ------------------------------------------------------------------ stages (screenshots with a camera)
  function stage(scene, idx) {
    const shot = SHOTS[scene.shot];
    if (!shot) { warn(idx, `shot "${scene.shot}" not found in shots/shots.json`); return null; }
    const el = h('div', 'stage', `<img src="${esc(shot.file)}" width="${shot.width}" height="${shot.height}">`, vp);
    const base = VP.width / shot.width;
    el._apply = (s) => {
      const z = s.z ?? 1;
      el.style.opacity = (s.opacity ?? 0).toFixed(4);
      el.style.transform = `translate(${(-(s.sx || 0) * base * z).toFixed(2)}px, ${(-(s.sy || 0) * base * z).toFixed(2)}px) scale(${(base * z).toFixed(5)})`;
    };
    return { el, shot, base, boxes: BOXES[scene.shot] || {} };
  }
  // Visible source-pixel window for a zoom level, and a clamped camera position.
  function camera(st, kf, idx) {
    const z = kf.zoom ?? 1;
    const visW = st.shot.width / z;
    const visH = VP.height / (st.base * z);
    let x = kf.x ?? 0;
    let y = kf.y ?? 0;
    if (kf.focus) {
      const b = st.boxes[kf.focus];
      if (!b) warn(idx, `camera focus box "${kf.focus}" not measured`);
      else {
        x = b[0] + b[2] / 2 - visW / 2;
        y = kf.align === 'center' ? b[1] + b[3] / 2 - visH / 2 : b[1] - visH * (kf.margin ?? 0.12);
      }
    }
    const maxX = Math.max(0, st.shot.width - visW);
    const maxY = Math.max(0, st.shot.height - visH);
    const cx = Math.min(Math.max(0, x), maxX);
    const cy = Math.min(Math.max(0, y), maxY);
    if (visW > st.shot.width + 2 || visH > st.shot.height + 2) {
      warn(idx, `zoom ${z} shows more than the screenshot; the window will have empty space (use zoom ≥ 1 or a taller capture)`);
    }
    if (!kf.focus && (Math.abs(cx - x) > 2 || Math.abs(cy - y) > 2)) {
      warn(idx, `camera position clamped to the screenshot edge (asked x=${Math.round(x)}, y=${Math.round(y)})`);
    }
    return { x: cx, y: cy, z };
  }
  function camAt(st, t) {
    return { x: propAt(st.el, 'sx', t, 0), y: propAt(st.el, 'sy', t, 0), z: propAt(st.el, 'z', t, 1) };
  }
  function toScreen(st, cam, sx, sy) {
    return [VP.left + (sx - cam.x) * st.base * cam.z, VP.top + (sy - cam.y) * st.base * cam.z];
  }

  let ringCount = 0;
  function highlight(st, idx, hl, t0, tEnd) {
    const b = st.boxes[hl.box];
    if (!b) { warn(idx, `highlight box "${hl.box}" not measured`); return; }
    const at = t0 + bt(hl.at ?? 1);
    const until = hl.until != null ? t0 + bt(hl.until) : tEnd - 0.35;
    const cam = camAt(st, at);
    const px = st.base * cam.z;
    const pad = (hl.pad ?? 10) / px;
    const ring = h('div', `hl ${hl.tone || ''}`, '', st.el);
    ring.dataset.id = `r${ringCount++}`;
    Object.assign(ring.style, {
      left: `${b[0] - pad}px`, top: `${b[1] - pad}px`, width: `${b[2] + pad * 2}px`, height: `${b[3] + pad * 2}px`,
      borderWidth: `${3.5 / px}px`, borderRadius: `${(hl.radius ?? 14) / px}px`,
      boxShadow: `0 0 0 ${7 / px}px var(--ring-${hl.tone || 'accent'}), 0 ${9 / px}px ${26 / px}px var(--ring-${hl.tone || 'accent'})`,
    });
    ring.dataset.scene = idx;
    tw(ring, 0, 0, { opacity: [0, 0], scale: [1.06, 1.06] }, 'linear');
    tw(ring, at, 0.55, { opacity: [0, 1], scale: [1.06, 1] }, 'outBack');
    tw(ring, until, 0.35, { opacity: [1, 0], scale: [1, 1] }, 'inCubic');
    sfx(at, 'chime', 0.5);
    if (!hl.tag) return;
    const tag = h('div', `tag ${hl.tone || 'accent'}`, esc(hl.tag), st.el);
    tag.dataset.scene = idx;
    tag.dataset.ring = ring.dataset.id;
    tag.style.fontSize = `${21 / px}px`;
    const gap = 16 / px;
    const pos = hl.tagPos || 'below';
    const wTag = tag.offsetWidth;
    const hTag = tag.offsetHeight;
    let left = b[0];
    let top = pos === 'above' ? b[1] - pad - gap - hTag : b[1] + b[3] + pad + gap;
    if (pos === 'right') { left = b[0] + b[2] + pad + gap; top = b[1] + b[3] / 2 - hTag / 2; }
    if (pos === 'left') { left = b[0] - pad - gap - wTag; top = b[1] + b[3] / 2 - hTag / 2; }
    if ((pos === 'below' || pos === 'above') && left + wTag > st.shot.width - 10) left = b[0] + b[2] - wTag;
    tag.style.left = `${left}px`;
    tag.style.top = `${top}px`;
    tag._apply = (s) => { tag.style.opacity = s.opacity.toFixed(4); tag.style.transform = `translateY(${(s.y / px).toFixed(2)}px)`; };
    tw(tag, 0, 0, { opacity: [0, 0], y: [24, 24] }, 'linear');
    tw(tag, at + 0.15, 0.6, { opacity: [0, 1], y: [24, 0] });
    tw(tag, until, 0.3, { opacity: [1, 0], y: [0, 0] }, 'inCubic');
    sfx(at + 0.15, 'pop', 0.45);
  }

  const clicks = [];
  function click(st, idx, c, t0) {
    const b = st.boxes[c.box];
    if (!b) { warn(idx, `click box "${c.box}" not measured`); return; }
    const at = t0 + bt(c.at);
    const [x, y] = toScreen(st, camAt(st, at), b[0] + b[2] / 2, b[1] + b[3] / 2);
    const [dx, dy] = c.from || [260, 180];
    tw(cursor, at - bt(2.6), 0.35, { opacity: [0, 1] }, 'outCubic');
    tw(cursor, at - bt(2.6), bt(2.5), { x: [x + dx, x], y: [y + dy, y] }, 'inOutCubic');
    tw(cursor, at, 0.12, { scale: [1, 0.82] }, 'outCubic');
    tw(cursor, at + 0.12, 0.2, { scale: [0.82, 1] }, 'outCubic');
    tw(cursor, at + 0.5, 0.3, { opacity: [1, 0] }, 'inCubic');
    tw(ripple, at, 0.01, { x: [x, x], y: [y, y] }, 'linear');
    tw(ripple, at, 0.6, { opacity: [0.9, 0], scale: [0.3, 1.4] }, 'outCubic');
    sfx(at, 'click', 0.9);
    const [l, tp] = toScreen(st, camAt(st, at), b[0], b[1]);
    const [r, bm] = toScreen(st, camAt(st, at), b[0] + b[2], b[1] + b[3]);
    clicks.push({ t: at, x, y, scene: idx, rect: { left: l, top: tp, right: r, bottom: bm } });
  }

  // ------------------------------------------------------------------ scenes
  let beat = 0;
  const timeline = SB.scenes.map((scene, idx) => {
    const start = beat;
    beat += scene.beats || 12;
    return { ...scene, idx, start, end: beat, t0: bt(start), t1: bt(beat) };
  });
  const DURATION = bt(beat) + (SB.tailSeconds ?? 1.4);
  const isScreen = (s) => s && s.type === 'screen';
  const firstScreen = timeline.find(isScreen);
  const lastScreen = [...timeline].reverse().find(isScreen);

  tw('.bg', 0, 1.4, { opacity: [0, 1] }, 'outCubic');
  tw('.b1', 0, DURATION, { x: [0, 260], y: [0, 120] }, 'linear');
  tw('.b2', 0, DURATION, { x: [0, -220], y: [0, -80] }, 'linear');
  if (badge && firstScreen) {
    tw(badge, 0, 0, { opacity: [0, 0] }, 'linear');
    tw(badge, firstScreen.t0 + 0.6, 0.6, { opacity: [0, 0.95] }, 'outCubic');
    tw(badge, lastScreen.t1 - 0.4, 0.5, { opacity: [0.95, 0] }, 'inCubic');
  }

  const logo = () => (brand.logo ? `<img class="logo" src="${esc(brand.logo)}" alt="">` : '');

  for (const s of timeline) {
    const prev = timeline[s.idx - 1];
    const next = timeline[s.idx + 1];
    const { t0, t1, idx } = s;
    if (s.vo) {
      const vo = typeof s.vo === 'string' ? { file: s.vo } : s.vo;
      VOICE.push({ t: t0 + bt(vo.at ?? 0.5), file: vo.file, gain: vo.gain ?? 1 });
    }

    if (s.type === 'title' || s.type === 'end') {
      const wrap = h('div', `center-block ${s.type}`);
      wrap.innerHTML = logo();
      const cap = caption('center', s);
      wrap.appendChild(cap);
      if (s.chips?.length) {
        const chips = h('div', 'chips', s.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join(''), cap);
        [...chips.children].forEach((chip, i) => {
          tw(chip, t0 + bt(5 + i / 2), 0.6, { opacity: [0, 1], y: [24, 0], scale: [0.9, 1] }, 'outBack');
          sfx(t0 + bt(5 + i / 2), 'pop', 0.3);
        });
      }
      if (s.note) {
        const note = h('div', 'end-note', esc(s.note));
        tw(note, t0 + bt(4), 1, { opacity: [0, 1] }, 'outCubic');
      }
      const img = wrap.querySelector('.logo');
      if (img) tw(img, t0 + 0.2, 1.1, { opacity: [0, 1], y: [20, 0] });
      capIn(cap, t0 + bt(s.type === 'title' ? 1.5 : 1), BEAT / 2);
      sfx(t0 + bt(1.5), s.type === 'title' ? 'swell' : 'chime', 0.6);
      if (s.type === 'title') {
        if (img) tw(img, t1 - 0.5, 0.45, { opacity: [1, 0] }, 'inCubic');
        capOut(cap, t1 - 0.5);
      }
      continue;
    }

    if (s.type === 'statement') {
      const cap = caption('center statement', s);
      capIn(cap, t0 + 0.1);
      sfx(t0, 'whoosh', 0.45);
      if (s.tiles !== false) {
        const tiles = h('div', 'tiles');
        const glyphs = [ICONS.chat, ICONS.clock, ICONS.check];
        for (let row = 0; row < 5; row++) {
          for (let col = 0; col < 8; col++) {
            const k = (row * 3 + col * 2) % 3;
            const tile = h('div', `tile t${k}`, `<i>${icon(['chat', 'clock', 'check'][k])}</i><span></span>`, tiles);
            tile.style.left = `${col * 176 + (row % 2) * 60 - 30}px`;
            tile.style.top = `${row * 92 + 40}px`;
            const n = row * 8 + col;
            tw(tile, t0 + bt(1.5) + ((n * 37) % 40) * 0.045, 0.7, { opacity: [0, 1], y: [40, 0], scale: [0.85, 1] }, 'outBack');
            tw(tile, t1 - 0.6, 0.4, { opacity: [1, 0], y: [0, -20], scale: [1, 1] }, 'inCubic');
            if ([10, 21, 27].includes(n)) {
              const at = t0 + bt(6 + [10, 21, 27].indexOf(n));
              tile.dataset.litAt = at;
              sfx(at, 'tick', 0.5);
            }
          }
        }
      }
      capOut(cap, t1 - 0.6);
      continue;
    }

    if (s.type === 'cards') {
      if (!Array.isArray(s.cards) || !s.cards.length) { warn(idx, 'cards scene needs a "cards" list (2–4 items)'); continue; }
      const cap = caption('center cards-cap', s);
      capIn(cap, t0 + 0.3);
      sfx(t0 + 0.3, 'swell', 0.35);
      const grid = h('div', 'cards');
      grid.style.gridTemplateColumns = `repeat(${Math.min(4, s.cards.length)}, 1fr)`;
      s.cards.forEach((c, i) => {
        const card = h('div', 'pcard', `<div class="ico">${icon(c.icon)}</div><h3>${esc(c.title)}</h3><p>${esc(c.text || '')}</p>`, grid);
        tw(card, t0 + bt(3 + i), 0.8, { opacity: [0, 1], y: [50, 0], scale: [0.96, 1] });
        tw(card, t1 - 0.5, 0.45, { opacity: [1, 0], y: [0, -24], scale: [1, 1] }, 'inCubic');
        sfx(t0 + bt(3 + i), 'pop', 0.45);
      });
      capOut(cap, t1 - 0.5);
      continue;
    }

    if (s.type === 'screen') {
      const st = stage(s, idx);
      const cap = caption('top', s);
      const chained = isScreen(prev);
      if (!chained) {
        tw(win, t0, 0.9, { opacity: [0, 1], y: [60, 0], scale: [0.97, 1] });
        sfx(t0, 'whoosh', 0.7);
      } else {
        sfx(t0, 'whoosh', 0.4);
      }
      capIn(cap, t0 + 0.3, (words(s.headline).length > 7 ? BEAT / 5 : BEAT / 4));
      capOut(cap, t1 - 0.5);
      if (!isScreen(next)) tw(win, t1 - 0.4, 0.55, { opacity: [1, 0], y: [0, 40], scale: [1, 0.97] }, 'inCubic');
      if (!st) continue;
      tw(st.el, 0, 0, { opacity: [0, 0] }, 'linear');
      tw(st.el, chained ? t0 - 0.2 : t0, 0.45, { opacity: [0, 1] }, 'outCubic');
      if (isScreen(next)) tw(st.el, t1 + 0.1, 0.35, { opacity: [1, 0] }, 'inCubic');
      const kfs = (s.camera && s.camera.length ? s.camera : [{}]).map((kf) => ({ ...kf, cam: camera(st, kf, idx) }));
      const first = kfs[0].cam;
      tw(st.el, 0, 0, { sx: [first.x, first.x], sy: [first.y, first.y], z: [first.z, first.z] }, 'linear');
      for (let i = 1; i < kfs.length; i++) {
        const a = kfs[i - 1].cam;
        const b = kfs[i].cam;
        tw(st.el, t0 + bt(kfs[i].at ?? 2), bt(kfs[i].dur ?? 3), { sx: [a.x, b.x], sy: [a.y, b.y], z: [a.z, b.z] }, 'inOutCubic');
      }
      (s.highlights || []).forEach((hl) => highlight(st, idx, hl, t0, t1));
      if (s.click) click(st, idx, s.click, t0);
      continue;
    }

    warn(idx, `unknown scene type "${s.type}"`);
  }

  // ------------------------------------------------------------------ lint: catches the classic mistakes before rendering
  function lint() {
    const out = [...issues];
    for (const s of timeline) {
      const n = words(s.headline).length;
      const subN = words(s.sub).length;
      if (n > 9) out.push({ scene: s.idx, message: `headline has ${n} words (keep it to 9 at most)` });
      if (subN > 24) out.push({ scene: s.idx, message: `subline has ${subN} words (keep it to 24 at most)` });
      const reading = 1.2 + (n + subN) * 0.3;
      if (s.t1 - s.t0 < reading) out.push({ scene: s.idx, message: `scene is ${(s.t1 - s.t0).toFixed(1)} s but its text needs ~${reading.toFixed(1)} s to read` });
    }
    const vpRect = { left: VP.left, top: VP.top, right: VP.left + VP.width, bottom: VP.top + VP.height };
    const inside = (r, box, slack = 4) => r.left >= box.left - slack && r.top >= box.top - slack && r.right <= box.right + slack && r.bottom <= box.bottom + slack;
    const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const seen = new Set();
    const note = (scene, message, t) => { const key = `${scene}|${message}`; if (!seen.has(key)) { seen.add(key); out.push({ scene, message, time: +t.toFixed(1) }); } };
    for (let t = 0; t < DURATION; t += 0.2) {
      seek(t);
      const tags = [...document.querySelectorAll('.tag')].filter((e) => +e.style.opacity > 0.6);
      // Rings at full strength only, so a hand-off (one highlight's `until` = the next one's `at`) is not an overlap.
      const rings = [...document.querySelectorAll('.hl')].filter((e) => +e.style.opacity > 0.9);
      const aiming = clicks.filter((c) => t >= c.t - bt(2.6) && t <= c.t + 0.3);
      const caps = [...document.querySelectorAll('.cap')].filter((e) => +getComputedStyle(e).opacity > 0.6);
      tags.forEach((tag, i) => {
        const r = tag.getBoundingClientRect();
        if (!inside(r, vpRect)) note(+tag.dataset.scene, `tag "${tag.textContent}" is cut off by the window edge`, t);
        tags.slice(i + 1).forEach((other) => { if (overlap(r, other.getBoundingClientRect())) note(+tag.dataset.scene, `tags "${tag.textContent}" and "${other.textContent}" overlap`, t); });
        caps.forEach((c) => { if (overlap(r, c.getBoundingClientRect())) note(+tag.dataset.scene, `tag "${tag.textContent}" overlaps the caption`, t); });
        aiming.forEach((c) => { if (overlap(r, c.rect)) note(+tag.dataset.scene, `tag "${tag.textContent}" covers the click target (use tagPos or end the tag earlier)`, t); });
        rings.forEach((ring) => {
          if (+tag.style.opacity > 0.9 && ring.dataset.id !== tag.dataset.ring && overlap(r, ring.getBoundingClientRect())) {
            note(+tag.dataset.scene, `tag "${tag.textContent}" covers another highlight (use tagPos or move the tag)`, t);
          }
        });
      });
      rings.forEach((ring) => { if (!inside(ring.getBoundingClientRect(), vpRect, 12)) note(+ring.dataset.scene, 'a highlight ring is partly outside the visible area (adjust the camera)', t); });
    }
    clicks.forEach((c) => { if (c.x < vpRect.left || c.x > vpRect.right || c.y < vpRect.top || c.y > vpRect.bottom) out.push({ scene: c.scene, message: 'the click target is outside the visible area', time: +c.t.toFixed(1) }); });
    seek(0);
    return out;
  }

  window.seek = seek;
  window.FILM = {
    duration: DURATION,
    bpm: BPM,
    sfx: SFX,
    voice: VOICE,
    audio: SB.audio || {},
    scenes: timeline.map((s) => ({ type: s.type, start: s.t0, end: s.t1, eyebrow: s.eyebrow || '', headline: (s.headline || '').replace(/\*/g, ''), sub: s.sub || '' })),
    posterTime: timeline.length ? timeline[timeline.length - 1].t0 + (DURATION - timeline[timeline.length - 1].t0) * 0.7 : 0,
    lint,
  };

  const params = new URLSearchParams(location.search);
  if (params.has('t')) seek(+params.get('t'));
  else if (!params.has('render')) {
    const start = performance.now();
    const loop = () => { seek(((performance.now() - start) / 1000) % DURATION); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  } else seek(0);
})();
