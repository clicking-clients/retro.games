// Retro Games portal core.
// Every game calls mountGame() once. It builds the page chrome (top bar, HUD,
// canvas, start/pause/game-over screens, touch controls), runs a fixed-step
// loop, and turns keyboard, touch and swipe input into a few simple callbacks.

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
export const bestScore = (id) => store.get(`rg:${id}:best`, 0);

// ---------- Sound: tiny WebAudio synth, created on first user gesture ----------
let actx = null;
let muted = store.get('rg:mute', false);
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
export const sfx = {
  tone(freq = 440, dur = 0.08, type = 'square', vol = 0.05, slideTo = 0, delay = 0) {
    if (muted) return;
    const a = audio(); if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur = 0.2, vol = 0.06) {
    if (muted) return;
    const a = audio(); if (!a) return;
    const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = a.createBufferSource(), g = a.createGain();
    s.buffer = buf; g.gain.value = vol; s.connect(g).connect(a.destination); s.start();
  },
  blip() { this.tone(660, 0.04, 'square', 0.035); },
  move() { this.tone(300, 0.03, 'square', 0.025); },
  pop() { this.tone(500 + Math.random() * 500, 0.09, 'sine', 0.08, 120); },
  good() { this.tone(520, 0.06, 'square', 0.04); this.tone(780, 0.08, 'square', 0.04, 0, 0.06); },
  bad() { this.tone(160, 0.18, 'sawtooth', 0.05, 80); },
  hit() { this.tone(220, 0.05, 'square', 0.05); },
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'square', 0.04, 0, i * 0.09)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.06, 0, i * 0.14)); },
};

// ---------- Helpers ----------
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
};
const DIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const WASD = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };

/**
 * @param {object} cfg
 *  id, title, accent, width, height        logical canvas size (draw in these units)
 *  hud: [{key,label,value}]                stat chips above the canvas
 *  settings: [{key,label,type:'select'|'check'|'text',options:[[v,label]],value}]
 *  intro, help                              text on start screen / under canvas (desktop)
 *  pad: {type:'dpad'|'lr'|'keys'|'num'|'none', buttons:[{id,label}], repeat:bool}
 *  swipe: bool                              swipes on the canvas fire onDir
 *  letters: bool                            don't map WASD to directions (typing games)
 *  start(settings), update(dt), draw(ctx)   game hooks
 *  onDir(dir), onButton(id), onKey(key), onPointer(type,x,y)
 */
export function mountGame(cfg) {
  const W = cfg.width, H = cfg.height;
  document.title = `${cfg.title} · Retro Games`;
  document.body.classList.add('game');
  if (cfg.accent) document.body.style.setProperty('--accent', cfg.accent);

  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');

  // ---- DOM ----
  const soundBtn = h('button', { class: 'btn icon', 'aria-label': 'Toggle sound', onclick: () => {
    muted = !muted; store.set('rg:mute', muted); soundBtn.textContent = muted ? '🔇' : '🔊'; if (!muted) sfx.blip();
  } }, muted ? '🔇' : '🔊');
  const pauseBtn = h('button', { class: 'btn icon', 'aria-label': 'Pause', onclick: () => togglePause() }, '⏸');
  const bar = h('header', { class: 'bar' },
    h('a', { class: 'home-link', href: '../../index.html', 'aria-label': 'All games' }, '◀ ', h('span', {}, 'Games')),
    h('h1', {}, cfg.title), soundBtn, pauseBtn);

  const hudEls = {};
  const hud = h('div', { class: 'hud' }, (cfg.hud || []).map(s => {
    hudEls[s.key] = h('span', {}, String(s.value ?? 0));
    return h('div', { class: 'stat' }, h('b', {}, s.label), hudEls[s.key]);
  }));

  const canvas = h('canvas', { width: W, height: H });
  const ctx = canvas.getContext('2d');
  const toastEl = h('div', { class: 'toast', role: 'status' });
  const frame = h('div', { class: 'frame' }, canvas, toastEl);
  const overlay = h('div', { class: 'overlay' });
  const stage = h('main', { class: 'stage' }, frame, overlay);
  const pad = h('div', { class: 'pad' });
  const help = h('p', { class: 'help' }, cfg.help || '');
  document.body.append(bar, hud, stage, pad, help);

  // ---- Canvas sizing: fit the stage, keep aspect ratio, crisp on high-DPI ----
  function fit() {
    const cs = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4;
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 4;
    const s = Math.max(0.1, Math.min(aw / W, ah / H));
    const cw = Math.floor(W * s), ch = Math.floor(H * s);
    frame.style.width = cw + 4 + 'px'; frame.style.height = ch + 4 + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.imageSmoothingEnabled = false;
    g.scale = cw / W;
  }

  // ---- Game handle ----
  const g = {
    W, H, canvas, ctx, sfx, state: 'menu', time: 0, scale: 1,
    held: new Set(), keys: new Set(), settings: {},
    get best() { return bestScore(cfg.id); },
    /** Update a HUD chip. Pass null to hide it. */
    hud(key, val) {
      const el = hudEls[key]; if (!el) return;
      el.parentElement.hidden = val === null;
      if (val !== null && el.textContent !== String(val)) el.textContent = val;
    },
    toast(msg, ms = 1800) {
      toastEl.textContent = msg; toastEl.classList.add('show');
      clearTimeout(g._tt); g._tt = setTimeout(() => toastEl.classList.remove('show'), ms);
    },
    /** End the run: records best score and shows the game-over screen. */
    end({ title = 'Game Over', score, text = '', win = false } = {}) {
      g.state = 'over';
      let isBest = false;
      if (typeof score === 'number' && score > bestScore(cfg.id)) { store.set(`rg:${cfg.id}:best`, score); isBest = score > 0; }
      g.hud('best', bestScore(cfg.id));
      win ? sfx.levelUp() : sfx.lose();
      showPanel(title, [
        typeof score === 'number' ? h('div', { class: 'big' }, score) : null,
        typeof score === 'number' ? h('p', {}, isBest ? '★ New best score! ★' : `Best: ${bestScore(cfg.id)}`) : null,
        text ? h('p', {}, text) : null,
      ], [
        { label: 'Play again', primary: true, run: play },
        { label: 'Change settings', run: menu, hide: !cfg.settings?.length },
      ]);
    },
    /** Show a custom screen (e.g. "Level complete") with buttons. Game stays paused. */
    screen(title, text, buttons) {
      g.state = 'screen';
      showPanel(title, [text ? h('p', {}, text) : null], buttons.map(b => ({ ...b, run: () => { hideOverlay(); g.state = 'playing'; b.run?.(); } })));
    },
    restart: () => play(),
  };

  // ---- Overlay screens ----
  let primaryAction = null;
  function showPanel(title, body, buttons) {
    primaryAction = null;
    const acts = h('div', { class: 'actions' });
    for (const b of buttons) {
      if (b.hide) continue;
      const el = h('button', { class: 'btn' + (b.primary ? ' primary' : ''), onclick: b.run }, b.label);
      if (b.primary && !primaryAction) primaryAction = b.run;
      acts.append(el);
    }
    overlay.replaceChildren(h('div', { class: 'panel', role: 'dialog', 'aria-label': title }, h('h2', {}, title), body, acts));
    overlay.classList.add('show');
    pauseBtn.textContent = '⏸';
    setTimeout(() => overlay.querySelector('.btn.primary')?.focus({ preventScroll: true }), 0);
  }
  function hideOverlay() { overlay.classList.remove('show'); primaryAction = null; }

  const saved = store.get(`rg:${cfg.id}:settings`, {});
  function settingsForm() {
    if (!cfg.settings?.length) return null;
    return h('form', { class: 'settings', onsubmit: e => e.preventDefault() }, cfg.settings.map(s => {
      const v = saved[s.key] ?? s.value;
      if (s.type === 'check') return h('label', { class: 'check' }, h('input', { type: 'checkbox', name: s.key, checked: !!v }), s.label);
      if (s.type === 'text') return h('label', {}, s.label, h('input', { type: 'text', name: s.key, value: v ?? '', placeholder: s.placeholder || '', autocomplete: 'off' }));
      return h('label', {}, s.label, h('select', { name: s.key },
        s.options.map(([ov, ol]) => h('option', { value: ov, selected: String(ov) === String(v) }, ol))));
    }));
  }
  function readSettings() {
    const out = {};
    for (const s of cfg.settings || []) {
      const el = overlay.querySelector(`[name="${s.key}"]`);
      let v = saved[s.key] ?? s.value;
      if (el) v = s.type === 'check' ? el.checked : el.value;
      if (s.type === 'select' && typeof s.value === 'number') v = Number(v);
      out[s.key] = v; saved[s.key] = v;
    }
    store.set(`rg:${cfg.id}:settings`, saved);
    return out;
  }
  function menu() {
    g.state = 'menu';
    const best = bestScore(cfg.id);
    showPanel(cfg.title, [
      cfg.intro ? h('p', {}, cfg.intro) : null,
      settingsForm(),
      best ? h('p', {}, `Best: ${best}`) : null,
    ], [{ label: '▶ Play', primary: true, run: play }]);
  }
  function play() {
    audio();
    if (g.state === 'menu') g.settings = readSettings();
    hideOverlay();
    g.held.clear();
    g.state = 'playing';
    cfg.start?.(g.settings, g);
  }
  function togglePause(force) {
    if (g.state === 'playing' && force !== false) {
      g.state = 'paused'; pauseBtn.textContent = '▶';
      showPanel('Paused', [], [
        { label: 'Resume', primary: true, run: () => togglePause(false) },
        { label: 'Restart', run: play },
        { label: 'Settings', run: menu, hide: !cfg.settings?.length },
      ]);
    } else if (g.state === 'paused') {
      hideOverlay(); g.state = 'playing'; pauseBtn.textContent = '⏸'; last = performance.now();
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && g.state === 'playing') togglePause(); });

  // ---- Input: keyboard ----
  addEventListener('keydown', e => {
    if (e.target.matches?.('input[type="text"]')) return;
    if (overlay.classList.contains('show')) {
      if ((e.key === 'Enter' || e.key === ' ') && primaryAction && !e.target.matches?.('button, select')) { e.preventDefault(); primaryAction(); }
      if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && g.state === 'paused') togglePause(false);
      return;
    }
    if (e.key === 'Escape' || ((e.key === 'p' || e.key === 'P') && !cfg.letters)) { togglePause(); e.preventDefault(); return; }
    g.keys.add(e.code);
    const dir = DIR_KEYS[e.key] || (!cfg.letters && WASD[e.code]);
    if (dir) {
      e.preventDefault();
      g.held.add(dir);
      if (!e.repeat || cfg.pad?.repeat) cfg.onDir?.(dir, g);
      return;
    }
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) cfg.onButton?.('action', g); g.held.add('action'); return; }
    if (cfg.onKey && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter')) {
      if (e.key === 'Backspace') e.preventDefault();
      cfg.onKey(e.key, g);
    }
  });
  addEventListener('keyup', e => {
    g.keys.delete(e.code);
    const dir = DIR_KEYS[e.key] || (!cfg.letters && WASD[e.code]);
    if (dir) g.held.delete(dir);
    if (e.key === ' ') g.held.delete('action');
  });
  addEventListener('blur', () => { g.held.clear(); g.keys.clear(); });

  // ---- Input: on-screen controls ----
  function holdable(el, name, fire) {
    let rep = null, delay = null;
    const down = e => {
      e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add('on');
      g.held.add(name); fire();
      if (cfg.pad?.repeat) delay = setTimeout(() => { rep = setInterval(fire, 70); }, 180);
    };
    const up = () => { el.classList.remove('on'); g.held.delete(name); clearTimeout(delay); clearInterval(rep); };
    el.addEventListener('pointerdown', down);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, up);
    el.addEventListener('contextmenu', e => e.preventDefault());
    return el;
  }
  const fireDir = d => () => { if (g.state === 'playing') cfg.onDir?.(d, g); };
  const fireBtn = id => () => { if (g.state === 'playing') cfg.onButton?.(id, g); };
  const fireKey = k => () => { if (g.state === 'playing') cfg.onKey?.(k, g); };
  const buttons = () => (cfg.pad?.buttons || []).map(b => holdable(h('button', { class: 'act', 'aria-label': b.label }, b.label), b.id, fireBtn(b.id)));
  const type = cfg.pad?.type || 'none';
  document.body.classList.add('pad-' + type);
  if (type === 'dpad') {
    const dp = h('div', { class: 'dpad' }, [['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']]
      .map(([d, l]) => holdable(h('button', { 'data-dir': d, 'aria-label': d }, l), d, fireDir(d))));
    pad.append(dp, h('div', { class: 'actions-col' }, buttons()));
  } else if (type === 'lr') {
    pad.append(h('div', { class: 'lr' },
      holdable(h('button', { 'aria-label': 'left' }, '◀'), 'left', fireDir('left')),
      ...buttons(),
      holdable(h('button', { 'aria-label': 'right' }, '▶'), 'right', fireDir('right'))));
  } else if (type === 'keys' || type === 'num') {
    const rows = type === 'num'
      ? [['1', '2', '3', '4', '5', '-'], ['6', '7', '8', '9', '0', '⌫']]
      : [['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'], ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'], ['z', 'x', 'c', 'v', 'b', 'n', 'm', '⌫']];
    pad.append(h('div', { class: 'keys ' + type }, rows.map(r => h('div', { class: 'row' }, r.map(k => {
      const b = h('button', { class: '◀▶⌫'.includes(k) ? 'wide' : '' }, k);
      const fire = k === '◀' ? fireDir('left') : k === '▶' ? fireDir('right') : fireKey(k === '⌫' ? 'Backspace' : k);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); fire(); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('on'));
      return b;
    })))));
  }

  if (!pad.children.length) pad.hidden = true;

  // ---- Input: canvas pointer + swipe ----
  let sw = null;
  const toLogical = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !isTouch) document.body.classList.add('touch');
    canvas.setPointerCapture?.(e.pointerId);
    const [x, y] = toLogical(e);
    sw = { x: e.clientX, y: e.clientY, t: performance.now(), fired: false };
    if (g.state === 'playing') cfg.onPointer?.('down', x, y, e, g);
  });
  canvas.addEventListener('pointermove', e => {
    const [x, y] = toLogical(e);
    if (g.state === 'playing') cfg.onPointer?.('move', x, y, e, g);
    if (sw && cfg.swipe && !sw.fired) {
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (Math.hypot(dx, dy) > 28) {
        sw.fired = true;
        if (g.state === 'playing') cfg.onDir?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'), g, 'swipe');
      }
    }
  });
  canvas.addEventListener('pointerup', e => {
    const [x, y] = toLogical(e);
    if (g.state === 'playing') {
      cfg.onPointer?.('up', x, y, e, g);
      if (sw && !sw.fired && performance.now() - sw.t < 300) cfg.onButton?.('tap', g, x, y);
    }
    sw = null;
  });
  canvas.addEventListener('pointercancel', () => { sw = null; });

  // ---- Loop: fixed 60Hz updates, draw every frame ----
  const STEP = 1 / 60;
  let last = performance.now(), acc = 0, lastDraw = 0;
  function frameLoop(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) {
      if (g.state === 'playing') { g.time += STEP; cfg.update?.(STEP, g); }
      acc -= STEP;
    }
    // Full frame rate while playing; a slow refresh behind menus saves battery.
    if (g.state === 'playing' || now - lastDraw > 250) { cfg.draw?.(ctx, g); lastDraw = now; }
    requestAnimationFrame(frameLoop);
  }

  new ResizeObserver(() => { fit(); lastDraw = 0; }).observe(stage);
  fit();
  cfg.init?.(g);
  menu();
  requestAnimationFrame(frameLoop);
  return g;
}

// ---------- Small shared drawing helpers ----------
export function text(ctx, str, x, y, { size = 12, color = '#e4ecff', align = 'center', base = 'middle', font = '"Press Start 2P", monospace' } = {}) {
  ctx.font = `${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(str, x, y);
}
export function roundRect(ctx, x, y, w, hh, r) {
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, hh, r) : ctx.rect(x, y, w, hh);
}
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
