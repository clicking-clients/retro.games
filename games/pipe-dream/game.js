import { mountGame, text } from '../../assets/portal.js';
import { makePuzzle, evaluate as evalPath, isNum } from './puzzle.js';

const W = 400, H = 560, BX = 32, BY = 104, BS = 356;      // board box
const DIFF = {
  basic: { n: 4, nums: [1, 5], ops: ['+'], len: [2, 2], max: 10 },
  easy: { n: 5, nums: [1, 9], ops: ['+', '-'], len: [2, 3], max: 30 },
  medium: { n: 5, nums: [1, 9], ops: ['+', '-', '×'], len: [3, 3], max: 60 },
  hard: { n: 6, nums: [1, 12], ops: ['+', '-', '×', '÷'], len: [3, 4], max: 120, precedence: true },
};
const BTN_Y = 476, BTNS = [{ id: 'undo', label: 'UNDO', x: 32 }, { id: 'hint', label: 'HINT', x: 152 }, { id: 'clear', label: 'CLEAR', x: 272 }];

let dragging = false, D, n, cs, grid, start, path, solution, target, score, solved, timeLeft, timed, flow, hintCell;

const key = (r, c) => r * 100 + c;
const adj = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

function newPuzzle() {
  ({ grid, target, start, solution } = makePuzzle(D));
  path = [start]; flow = null; hintCell = null;
}

function cellAt(x, y) {
  const c = Math.floor((x - BX) / cs), r = Math.floor((y - BY) / cs);
  return r >= 0 && c >= 0 && r < n && c < n ? [r, c] : null;
}
function extend(cell) {
  if (flow) return;
  const i = path.findIndex(p => p[0] === cell[0] && p[1] === cell[1]);
  if (i >= 0) { if (i < path.length - 1) { path = path.slice(0, i + 1); g.sfx.move(); } return; }
  if (!adj(path[path.length - 1], cell)) return;
  path.push(cell); hintCell = null; g.sfx.tone(isNum(...cell) ? 520 : 380, 0.04, 'triangle', 0.04);
  check();
}
function check() {
  const v = evalPath(grid, path, D.precedence);
  if (v === target) {
    flow = { t: 0, len: path.length };
    const pts = 10 * Math.ceil(path.length / 2) + (timed ? 5 : 0);
    score += pts; solved++; g.hud('score', score); g.hud('solved', solved);
    g.sfx.levelUp();
  }
}

const g = mountGame({
  id: 'pipe-dream', title: 'Pipe Dream', accent: '#3de1ff', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'solved', label: 'Solved' }, { key: 'time', label: 'Time', value: '' }],
  intro: 'Lay a pipe from the tap through numbers and signs so the water adds up to the target. Drag your finger (or click cell by cell) to build it.',
  help: 'Click or drag to lay pipe · Click an earlier pipe to go back · U undo · H hint · C clear',
  settings: [
    { key: 'diff', label: 'Difficulty', type: 'select', value: 'basic', options: [['basic', 'Basic (ages 5–7, adding)'], ['easy', 'Easy (+ and −)'], ['medium', 'Medium (+ − ×)'], ['hard', 'Hard (+ − × ÷, × ÷ go first!)']] },
    { key: 'mode', label: 'Mode', type: 'select', value: 'timed', options: [['timed', 'Timed rush — 2 minutes'], ['practice', 'Practice — no timer']] },
  ],
  start(s) {
    D = DIFF[s.diff] || DIFF.basic; n = D.n; cs = BS / n;
    timed = s.mode === 'timed'; timeLeft = 120; score = 0; solved = 0;
    g.hud('score', 0); g.hud('solved', 0); g.hud('time', timed ? '2:00' : null);
    newPuzzle();
  },
  onPointer(type, x, y) {
    if (type === 'up') { dragging = false; return; }
    if (type === 'down') dragging = true; else if (!dragging) return;
    if (type === 'down' && y > BTN_Y && y < BTN_Y + 44) {
      const b = BTNS.find(b => x > b.x && x < b.x + 96); if (b) return this.onButton(b.id);
    }
    const cell = cellAt(x, y); if (cell) extend(cell);
  },
  onButton(id) {
    if (flow) return;
    if (id === 'undo' && path.length > 1) { path.pop(); g.sfx.move(); }
    if (id === 'clear') { path = [start]; g.sfx.move(); }
    if (id === 'hint') {
      const prefixOk = path.every((p, i) => solution[i] && solution[i][0] === p[0] && solution[i][1] === p[1]);
      if (!prefixOk) { path = [start]; }
      hintCell = solution[path.length]; score = Math.max(0, score - 5); g.hud('score', score); g.sfx.blip();
    }
  },
  onKey(k) { const m = { u: 'undo', h: 'hint', c: 'clear', Backspace: 'undo' }[k]; if (m) this.onButton(m); },

  update(dt) {
    if (timed) {
      timeLeft -= dt; const s = Math.max(0, Math.ceil(timeLeft)); g.hud('time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
      if (timeLeft <= 0) return g.end({ title: "Time's up!", score, text: `You solved ${solved} puzzle${solved === 1 ? '' : 's'}.` });
    }
    if (flow) { flow.t += dt * 6; if (flow.t > flow.len + 4) { if (!timed && solved % 5 === 0) g.toast(`${solved} solved — brilliant!`); newPuzzle(); } }
  },

  draw(ctx) {
    ctx.fillStyle = '#050a14'; ctx.fillRect(0, 0, W, H);
    if (!grid) { text(ctx, 'PIPE DREAM', W / 2, H / 2, { size: 20, color: '#3de1ff' }); return; }
    // header: target + current sum
    ctx.fillStyle = '#0f1a33'; ctx.beginPath(); ctx.roundRect(16, 12, W - 32, 78, 12); ctx.fill();
    text(ctx, 'MAKE', 70, 38, { size: 10, color: '#8a95bd' });
    text(ctx, String(target), 70, 66, { size: 26, color: '#ffd23d' });
    const toks = path.map(([r, c]) => grid[r][c]), v = evalPath(grid, path, D.precedence);
    const expr = toks.join(' ') + (v != null && !Number.isNaN(v) ? ` = ${v}` : '');
    ctx.font = '12px "Press Start 2P", monospace';
    const fit = Math.min(1, (W - 170) / ctx.measureText(expr).width);
    ctx.save(); ctx.translate(250, 52); ctx.scale(fit, fit);
    text(ctx, expr, 0, 0, { size: 12, color: v === target ? '#39ff7a' : '#e4ecff' }); ctx.restore();
    if (D.precedence) text(ctx, '× ÷ before + −', 250, 78, { size: 7, color: '#8a95bd' });

    // board
    const onPath = new Map(path.map((p, i) => [key(...p), i]));
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = BX + c * cs, y = BY + r * cs, num = isNum(r, c), inP = onPath.has(key(r, c));
      ctx.fillStyle = num ? '#121b38' : '#0b1124';
      ctx.beginPath(); ctx.roundRect(x + 3, y + 3, cs - 6, cs - 6, num ? 10 : cs / 2); ctx.fill();
      if (hintCell && hintCell[0] === r && hintCell[1] === c) {
        ctx.strokeStyle = `rgba(255,210,61,${0.5 + 0.5 * Math.sin(performance.now() / 120)})`; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    // pipe
    if (path.length) {
      const pts = path.map(([r, c]) => [BX + c * cs + cs / 2, BY + r * cs + cs / 2]);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2b3a6b'; ctx.lineWidth = cs * 0.42;
      ctx.beginPath(); ctx.moveTo(BX - 14, pts[0][1]); pts.forEach(p => ctx.lineTo(...p)); ctx.stroke();
      ctx.strokeStyle = '#4a5f9e'; ctx.lineWidth = cs * 0.3; ctx.stroke();
      if (flow) {                                            // water flowing through
        const k = Math.min(flow.t, pts.length - 1); const whole = Math.floor(k);
        ctx.strokeStyle = '#3de1ff'; ctx.lineWidth = cs * 0.2; ctx.shadowColor = '#3de1ff'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(BX - 14, pts[0][1]);
        for (let i = 0; i <= whole; i++) ctx.lineTo(...pts[i]);
        if (whole < pts.length - 1) { const f = k - whole, a = pts[whole], b = pts[whole + 1]; ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); }
        ctx.stroke(); ctx.shadowBlur = 0;
      }
    }
    // labels on top
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = BX + c * cs + cs / 2, y = BY + r * cs + cs / 2, inP = onPath.has(key(r, c));
      text(ctx, String(grid[r][c]), x, y + 1, { size: isNum(r, c) ? Math.min(18, cs * 0.3) : Math.min(16, cs * 0.28), color: inP ? '#ffffff' : isNum(r, c) ? '#ffd23d' : '#ff9ad0' });
    }
    // tap
    const ty = BY + start[0] * cs + cs / 2;
    ctx.fillStyle = '#8a95bd'; ctx.fillRect(2, ty - 14, 22, 10); ctx.fillRect(16, ty - 14, 8, 22);
    ctx.fillStyle = '#3de1ff'; ctx.fillRect(18, ty + 8, 4, 4 + (performance.now() / 100 % 6));
    if (flow && flow.t > flow.len - 1) text(ctx, 'NICE!', W / 2, BY + BS / 2, { size: 28, color: '#39ff7a' });
    // buttons
    for (const b of BTNS) {
      ctx.fillStyle = '#151a30'; ctx.strokeStyle = '#262d52'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(b.x, BTN_Y, 96, 44, 10); ctx.fill(); ctx.stroke();
      text(ctx, b.label, b.x + 48, BTN_Y + 23, { size: 10, color: '#e4ecff' });
    }
  },
});
