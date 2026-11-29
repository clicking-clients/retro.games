import { mountGame, text, rand, pick } from '../../assets/portal.js';
import { makePuzzle, totals, DIFF } from './puzzle.js';

const W = 400, H = 560, BX = 44, BY = 116, BS = 340;
const BTN_Y = 470, BW = 84, BTNS = ['undo', 'clear', 'hint', 'new'].map((id, i) => ({ id, label: id.toUpperCase(), x: 18 + i * (BW + 6) }));
const PRAISE = ['Nice!', 'Brilliant!', 'Splash!', 'You got it!', 'Super!', 'Perfect!'];

let D, n, cs, grid, start, path, solution, target, score, solved, timeLeft, timed, win, hintCell,
  usedHint, idleT, msg, dragging, drops, diffKey;

const key = (r, c) => r * 100 + c;
const adj = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
const total = () => { const t = totals(grid, path); return t[t.length - 1]; };
const center = ([r, c]) => [BX + c * cs + cs / 2, BY + r * cs + cs / 2];

function newPuzzle() {
  ({ grid, target, start, solution } = makePuzzle(D));
  path = [start]; win = null; hintCell = null; usedHint = false; idleT = 0; msg = '';
}
function cellAt(x, y, strict) {
  const c = Math.floor((x - BX) / cs), r = Math.floor((y - BY) / cs);
  if (r < 0 || c < 0 || r >= n || c >= n) return null;
  // While dragging, only count the middle of a tile so cutting a corner doesn't add the wrong one.
  if (strict) { const [cx, cy] = center([r, c]); if (Math.hypot(x - cx, y - cy) > cs * 0.4) return null; }
  return [r, c];
}
function nextOptions() {
  const end = path[path.length - 1], used = new Set(path.map(p => key(...p)));
  return [[end[0] - 1, end[1]], [end[0] + 1, end[1]], [end[0], end[1] - 1], [end[0], end[1] + 1]]
    .filter(([r, c]) => r >= 0 && c >= 0 && r < n && c < n && !used.has(key(r, c)));
}

function touch(cell, fromDrag) {
  if (win) return;
  idleT = 0;
  const i = path.findIndex(p => same(p, cell));
  if (i >= 0) {                                   // touched your own pipe: go back to there
    if (i < path.length - 1) { path = path.slice(0, i + 1); g.sfx.move(); evaluate(); }
    return;
  }
  if (!adj(path[path.length - 1], cell)) { if (!fromDrag) { msg = 'Pick a glowing tile next to your pipe'; g.sfx.bad(); } return; }
  path.push(cell); hintCell = null;
  g.sfx.tone(300 + Math.min(Math.max(total() || 0, 0), 60) * 12, 0.06, 'triangle', 0.05);
  evaluate();
}
function evaluate() {
  const v = total();
  if (v === target) {
    const pts = 10 * path.length + (usedHint ? 0 : 10);
    score += pts; solved++; g.hud('score', score); g.hud('solved', solved);
    win = { t: 0, word: pick(PRAISE), pts };
    drops = Array.from({ length: 40 }, () => ({ x: rand(60, W - 60), y: rand(BY + 40, BY + BS - 40), vx: rand(-90, 90), vy: rand(-280, -80), c: pick(['#3de1ff', '#39ff7a', '#ffd23d', '#ffffff']) }));
    g.sfx.levelUp(); msg = '';
    return;
  }
  if (!Number.isInteger(v)) msg = "That doesn't share out evenly. Go back";
  else if (v > target) msg = diffKey === 'basic' ? 'Too much water! Tap UNDO' : 'Too much! Find a minus pipe, or UNDO';
  else if (!nextOptions().length) msg = 'Dead end. Tap UNDO';
  else msg = target - v <= 3 ? 'So close…' : '';
}
function showHint(manual) {
  // If the pipe has wandered off the planned route, rewind to where it last matched.
  let k = 0; while (k < path.length && same(path[k], solution[k])) k++;
  if (k < path.length) path = path.slice(0, Math.max(1, k));
  hintCell = solution[path.length] || null;
  if (!hintCell) return;
  usedHint = true;
  if (manual && timed) { score = Math.max(0, score - 5); g.hud('score', score); }
  g.sfx.blip();
  msg = manual ? 'Try the yellow tile' : 'Stuck? Try the yellow tile';
}

const g = mountGame({
  id: 'pipe-dream', title: 'Pipe Dream', accent: '#3de1ff', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'solved', label: 'Tanks' }, { key: 'time', label: 'Time', value: '' }],
  intro: 'Fill the tank with exactly the right amount of water! Start at the tap and drag through the pipe pieces. Each one adds or takes away water.',
  help: 'Drag or click the glowing tiles · touch your pipe to go back · U undo · C clear · H hint · N new puzzle',
  settings: [
    { key: 'diff', label: 'Difficulty', type: 'select', value: 'basic', options: [['basic', 'Basic: adding (ages 5–7)'], ['easy', 'Easy: adding and taking away'], ['medium', 'Medium: adds ×2 and ×3'], ['hard', 'Hard: all four operations']] },
    { key: 'mode', label: 'Mode', type: 'select', value: 'practice', options: [['practice', 'Relaxed: no timer'], ['timed', 'Timed rush: 3 minutes']] },
  ],
  init(g) { g.hud('time', null); },
  start(s) {
    diffKey = s.diff in DIFF ? s.diff : 'basic'; D = DIFF[diffKey]; n = D.n; cs = BS / n;
    timed = s.mode === 'timed'; timeLeft = 180; score = 0; solved = 0; dragging = false;
    g.hud('score', 0); g.hud('solved', 0); g.hud('time', timed ? '3:00' : null);
    newPuzzle();
  },
  onPointer(type, x, y) {
    if (type === 'up') { dragging = false; return; }
    if (type === 'down') {
      if (y > BTN_Y && y < BTN_Y + 44) { const b = BTNS.find(b => x > b.x && x < b.x + BW); if (b) this.onButton(b.id); return; }
      dragging = true;
      const cell = cellAt(x, y, false); if (cell) touch(cell, false);
    } else if (dragging) {
      const cell = cellAt(x, y, true); if (cell) touch(cell, true);
    }
  },
  onButton(id) {
    if (win) return;
    idleT = 0;
    if (id === 'undo' && path.length > 1) { path.pop(); g.sfx.move(); evaluate(); }
    if (id === 'clear') { path = [start]; g.sfx.move(); msg = ''; }
    if (id === 'new') { newPuzzle(); g.sfx.blip(); }
    if (id === 'hint') showHint(true);
  },
  onKey(k) { const m = { u: 'undo', Backspace: 'undo', c: 'clear', h: 'hint', n: 'new' }[k]; if (m) this.onButton(m); },

  update(dt) {
    if (timed) {
      timeLeft -= dt; const s = Math.max(0, Math.ceil(timeLeft)); g.hud('time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
      if (timeLeft <= 0) return g.end({ title: "Time's up!", score, text: `You filled ${solved} tank${solved === 1 ? '' : 's'}.` });
    }
    if (win) {
      win.t += dt;
      for (const d of drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 500 * dt; }
      if (win.t > 1.5) { if (!timed && solved % 5 === 0) g.toast(`${solved} tanks filled!`); newPuzzle(); }
      return;
    }
    // Gentle automatic hint when someone seems stuck (sooner on the easier levels).
    idleT += dt;
    if (!hintCell && idleT > (diffKey === 'basic' || diffKey === 'easy' ? 12 : 25)) showHint(false);
  },

  draw(ctx) {
    ctx.fillStyle = '#050a14'; ctx.fillRect(0, 0, W, H);
    if (!grid) { text(ctx, 'PIPE DREAM', W / 2, H / 2, { size: 20, color: '#3de1ff' }); return; }
    const now = performance.now(), tots = totals(grid, path), v = tots[tots.length - 1];
    const good = v === target, over = v > target || !Number.isInteger(v);
    const waterCol = good ? '#39ff7a' : over ? '#ff4f6a' : '#3de1ff';

    // ---- header: target, water so far, tank gauge ----
    ctx.fillStyle = '#0f1a33'; ctx.beginPath(); ctx.roundRect(14, 10, W - 28, 94, 12); ctx.fill();
    text(ctx, 'MAKE', 76, 30, { size: 9, color: '#8a95bd' });
    text(ctx, String(target), 76, 58, { size: 26, color: '#ffd23d' });
    text(ctx, 'WATER', W - 76, 30, { size: 9, color: '#8a95bd' });
    text(ctx, Number.isInteger(v) ? String(v) : '?', W - 76, 58, { size: 26, color: waterCol });
    text(ctx, good ? '=' : over ? '>' : '<', W / 2, 52, { size: 22, color: good ? '#39ff7a' : '#4a5f9e' });
    // gauge: the target line sits at 75% so over-filling is easy to see
    const gx = 30, gy = 82, gw = W - 60, gh = 10, scale = gw * 0.75 / target;
    ctx.fillStyle = '#081024'; ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 5); ctx.fill();
    ctx.fillStyle = waterCol;
    ctx.beginPath(); ctx.roundRect(gx, gy, Math.max(4, Math.min(gw, (Number.isInteger(v) ? Math.max(v, 0) : target * 1.33) * scale)), gh, 5); ctx.fill();
    ctx.fillStyle = '#ffd23d'; ctx.fillRect(gx + gw * 0.75 - 1, gy - 4, 3, gh + 8);

    // ---- tiles ----
    const opts = win ? [] : nextOptions(), onPath = new Map(path.map((p, i) => [key(...p), i]));
    const pulse = 0.5 + 0.5 * Math.sin(now / 180);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = BX + c * cs, y = BY + r * cs, t = grid[r][c];
      const isOpt = opts.some(o => o[0] === r && o[1] === c), isHint = same(hintCell, [r, c]);
      ctx.fillStyle = t.op === '+' ? '#10244a' : t.op === '-' ? '#2a1238' : '#2a2410';
      ctx.beginPath(); ctx.roundRect(x + 4, y + 4, cs - 8, cs - 8, 12); ctx.fill();
      if (isHint) { ctx.strokeStyle = `rgba(255,210,61,${0.4 + 0.6 * pulse})`; ctx.lineWidth = 5; ctx.stroke(); }
      else if (isOpt) { ctx.strokeStyle = `rgba(61,225,255,${0.25 + 0.45 * pulse})`; ctx.lineWidth = 3; ctx.stroke(); }
    }
    // ---- the pipe; water flows through as you lay it ----
    const pts = path.map(center), [, sy] = center(start);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(BX - 16, sy); pts.forEach(p => ctx.lineTo(...p));
    ctx.strokeStyle = '#2b3a6b'; ctx.lineWidth = cs * 0.36; ctx.stroke();
    ctx.strokeStyle = waterCol; ctx.lineWidth = cs * 0.18;
    ctx.shadowColor = waterCol; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
    // ---- labels, with the running total under each piece you've used ----
    const sz = Math.min(22, cs * 0.22);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const [x, y] = center([r, c]), t = grid[r][c], i = onPath.get(key(r, c));
      if (i != null) {
        ctx.fillStyle = 'rgba(5,10,20,.8)'; ctx.beginPath(); ctx.roundRect(x - cs * 0.32, y - cs * 0.24, cs * 0.64, cs * 0.48, 8); ctx.fill();
        text(ctx, t.label, x, y - sz * 0.4, { size: sz * 0.85, color: '#ffffff' });
        text(ctx, Number.isInteger(tots[i]) ? `=${tots[i]}` : '=?', x, y + sz * 0.7, { size: sz * 0.6, color: '#ffd23d' });
      } else {
        text(ctx, t.label, x, y + 1, { size: sz, color: t.op === '+' ? '#7fd0ff' : t.op === '-' ? '#ff9ad0' : '#ffd23d' });
      }
    }
    // ---- tap ----
    ctx.fillStyle = '#8a95bd'; ctx.fillRect(4, sy - 18, 30, 12); ctx.fillRect(22, sy - 18, 10, 26);
    ctx.fillStyle = '#c7d0ee'; ctx.fillRect(10, sy - 24, 6, 8);
    ctx.fillStyle = '#3de1ff'; ctx.fillRect(25, sy + 8, 4, 3 + (now / 90) % 8);

    // ---- buttons + tip line ----
    for (const b of BTNS) {
      ctx.fillStyle = '#151a30'; ctx.strokeStyle = '#262d52'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(b.x, BTN_Y, BW, 44, 10); ctx.fill(); ctx.stroke();
      text(ctx, b.label, b.x + BW / 2, BTN_Y + 23, { size: 10, color: '#e4ecff' });
    }
    const tip = msg || (path.length === 1 ? (document.body.classList.contains('touch') ? 'Drag from the tap through the pipes' : 'Click the glowing tiles to lay pipe') : '');
    if (tip) text(ctx, tip, W / 2, BTN_Y + 68, { size: 8, color: over ? '#ff9ab0' : '#8a95bd' });

    // ---- win celebration ----
    if (win) {
      ctx.fillStyle = `rgba(57,255,122,${Math.max(0, 0.25 - win.t * 0.2)})`; ctx.fillRect(BX, BY, BS, BS);
      for (const d of drops) { ctx.fillStyle = d.c; ctx.fillRect(d.x - 3, d.y - 3, 6, 6); }
      const s = Math.min(1, win.t * 4);
      ctx.fillStyle = 'rgba(5,10,20,.7)'; ctx.beginPath(); ctx.roundRect(W / 2 - 130, BY + BS / 2 - 44, 260, 88, 14); ctx.fill();
      text(ctx, win.word, W / 2, BY + BS / 2 - 12, { size: Math.max(1, 24 * s), color: '#39ff7a' });
      text(ctx, `+${win.pts}`, W / 2, BY + BS / 2 + 24, { size: Math.max(1, 14 * s), color: '#ffd23d' });
    }
  },
});
