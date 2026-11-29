import { mountGame, text } from '../../assets/portal.js';

const COLS = 10, ROWS = 20, S = 24;            // board: 240 x 480
const SIDE = 110, W = COLS * S + SIDE, H = ROWS * S;
const SHAPES = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]], S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
const COLORS = { I: '#3de1ff', O: '#ffd23d', T: '#b06bff', S: '#39ff7a', Z: '#ff4f6a', J: '#4f7dff', L: '#ff9a3d' };
const LINE_PTS = [0, 100, 300, 500, 800];

let board, piece, next, bag, score, lines, level, dropT, lockT, clearing, softDrop, startLevel;

const newBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));
function fromBag() {
  if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - 0.5); // 7-bag: fair piece order
  return bag.pop();
}
function spawn() {
  const t = next; next = fromBag();
  piece = { t, cells: SHAPES[t].map(c => [...c]), x: 3, y: t === 'I' ? -1 : 0 };
  if (!fits(piece.cells, piece.x, piece.y)) g.end({ score, text: `${lines} lines cleared · reached level ${level}.` });
}
function fits(cells, x, y) {
  return cells.every(([cx, cy]) => {
    const bx = x + cx, by = y + cy;
    return bx >= 0 && bx < COLS && by < ROWS && (by < 0 || !board[by][bx]);
  });
}
function rotate() {
  if (piece.t === 'O') return;
  const size = piece.t === 'I' ? 4 : 3;
  const rot = piece.cells.map(([x, y]) => [size - 1 - y, x]);
  for (const k of [0, -1, 1, -2, 2]) {           // simple wall kicks
    if (fits(rot, piece.x + k, piece.y)) { piece.cells = rot; piece.x += k; lockT = 0; g.sfx.move(); return; }
  }
}
function move(dx, dy) {
  if (fits(piece.cells, piece.x + dx, piece.y + dy)) { piece.x += dx; piece.y += dy; if (dx) lockT = 0; return true; }
  return false;
}
function ghostY() { let y = piece.y; while (fits(piece.cells, piece.x, y + 1)) y++; return y; }
function hardDrop() { const d = ghostY() - piece.y; piece.y += d; score += d * 2; lock(); }
function lock() {
  for (const [cx, cy] of piece.cells) {
    const y = piece.y + cy;
    if (y < 0) return g.end({ score, text: `${lines} lines cleared · reached level ${level}.` });
    board[y][piece.x + cx] = COLORS[piece.t];
  }
  g.sfx.hit();
  const full = board.map((r, i) => r.every(Boolean) ? i : -1).filter(i => i >= 0);
  if (full.length) { clearing = { rows: full, t: 0.25 }; piece = null; }
  else spawn();
  updateHud();
}
function finishClear() {
  const n = clearing.rows.length;
  board = board.filter((_, i) => !clearing.rows.includes(i));
  while (board.length < ROWS) board.unshift(Array(COLS).fill(null));
  score += LINE_PTS[n] * level; lines += n;
  const newLevel = startLevel + Math.floor(lines / 10);
  if (newLevel > level) { level = newLevel; g.sfx.levelUp(); g.toast(`Level ${level}!`); }
  else g.sfx.good();
  if (n === 4) g.toast('BLOCK STACK! ×4');
  clearing = null; spawn(); updateHud();
}
const interval = () => Math.max(0.05, 0.8 * Math.pow(0.85, level - 1));
function updateHud() { g.hud('score', score); g.hud('lines', lines); g.hud('level', level); }

function cell(ctx, x, y, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color; ctx.fillRect(x + 1, y + 1, S - 2, S - 2);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 1, y + 1, S - 2, 4);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 1, y + S - 5, S - 2, 4);
  ctx.globalAlpha = 1;
}

const g = mountGame({
  id: 'block-stack', title: 'Block Stack', accent: '#b06bff', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'lines', label: 'Lines' }, { key: 'level', label: 'Level', value: 1 }],
  intro: 'Fit the falling blocks together. Fill a whole row to clear it — clear four at once for a big bonus.',
  help: '← → move · ↑ rotate · ↓ soft drop · Space hard drop · P pause',
  settings: [{ key: 'level', label: 'Starting level', type: 'select', value: 1, options: [1, 3, 5, 8, 10].map(n => [n, `Level ${n}`]) }],
  pad: { type: 'dpad', repeat: true, buttons: [{ id: 'rotate', label: 'ROTATE' }, { id: 'drop', label: 'DROP' }] },
  swipe: true,

  start(s) {
    board = newBoard(); bag = []; next = fromBag();
    score = 0; lines = 0; startLevel = level = s.level || 1; dropT = 0; lockT = 0; clearing = null;
    spawn(); updateHud();
  },
  onDir(d, g, src) {
    if (!piece) return;
    if (d === 'left' || d === 'right') { if (move(d === 'left' ? -1 : 1, 0)) g.sfx.move(); }
    else if (d === 'up') rotate();
    else if (d === 'down') {
      if (src === 'swipe') hardDrop();
      else if (move(0, 1)) { score += 1; dropT = 0; updateHud(); }
    }
  },
  onButton(id) {
    if (!piece) return;
    if (id === 'rotate' || id === 'tap') rotate();
    if (id === 'drop' || id === 'action') hardDrop();
  },

  update(dt) {
    if (clearing) { if ((clearing.t -= dt) <= 0) finishClear(); return; }
    if (!piece) return;
    dropT += dt;
    if (dropT >= interval()) {
      dropT = 0;
      if (!move(0, 1)) {
        lockT += interval();
        if (lockT >= 0.5) { lockT = 0; lock(); }   // short grace period before locking
      } else lockT = 0;
    }
  },

  draw(ctx) {
    ctx.fillStyle = '#06060d'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#141833'; ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * S + .5, 0); ctx.lineTo(x * S + .5, H); ctx.stroke(); }
    for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * S + .5); ctx.lineTo(COLS * S, y * S + .5); ctx.stroke(); }
    // side panel
    ctx.fillStyle = '#0f1222'; ctx.fillRect(COLS * S, 0, SIDE, H);
    ctx.fillStyle = '#b06bff'; ctx.fillRect(COLS * S, 0, 2, H);
    text(ctx, 'NEXT', COLS * S + SIDE / 2, 24, { size: 10, color: '#8a95bd' });
    if (!board) return;

    board.forEach((row, y) => row.forEach((c, x) => c && cell(ctx, x * S, y * S, c)));
    if (clearing) {
      const a = 0.5 + 0.5 * Math.sin(clearing.t * 60);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      clearing.rows.forEach(r => ctx.fillRect(0, r * S, COLS * S, S));
    }
    if (piece) {
      const gy = ghostY();
      for (const [cx, cy] of piece.cells) {
        if (gy + cy >= 0) { ctx.strokeStyle = COLORS[piece.t]; ctx.globalAlpha = .45; ctx.strokeRect((piece.x + cx) * S + 2.5, (gy + cy) * S + 2.5, S - 5, S - 5); ctx.globalAlpha = 1; }
        if (piece.y + cy >= 0) cell(ctx, (piece.x + cx) * S, (piece.y + cy) * S, COLORS[piece.t]);
      }
    }
    if (next) {
      const cs = SHAPES[next], ox = COLS * S + SIDE / 2 - (next === 'I' ? 2 : next === 'O' ? 1.5 : 1.5) * S * .8;
      ctx.save(); ctx.translate(ox, 44); ctx.scale(.8, .8);
      cs.forEach(([x, y]) => cell(ctx, x * S, y * S, COLORS[next]));
      ctx.restore();
    }
    const px = COLS * S + SIDE / 2;
    text(ctx, 'SPEED', px, 150, { size: 9, color: '#8a95bd' });
    text(ctx, `${Math.round(1 / interval() * 10) / 10}/s`, px, 170, { size: 10, color: '#ffc53d' });
  },
});
