import { mountGame, text, pick } from '../../assets/portal.js';
import { MAPS } from './maps.js';

const T = 16, COLS = 28, ROWS = 31, W = COLS * T, H = ROWS * T;
const DIRS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
const QUOTES = [
  'You are brave and strong!', 'Trust yourself — you can do it!', 'Your kindness makes magic!',
  'Every step shows courage!', 'You are unstoppable!', 'Believe in yourself!',
  'You are wise and brave!', 'Shine with your own light!', 'You make the world brighter!',
];
const GHOSTS = [
  { name: 'blinky', color: '#ff3b3b', home: [13, 11], corner: [25, -3], release: 0 },
  { name: 'pinky', color: '#ffb8ff', home: [13, 13], corner: [2, -3], release: 1 },
  { name: 'inky', color: '#3de1ff', home: [12, 13], corner: [27, 32], release: 5 },
  { name: 'clyde', color: '#ffb852', home: [15, 13], corner: [0, 32], release: 9 },
];
const PHASES = [7, 20, 7, 20, 5, Infinity]; // scatter / chase alternating

let mapName, grid, wallImg, dotsLeft, pac, ghosts, score, lives, level, phaseIdx, phaseT,
  frightT, chain, readyT, dyingT, clearT, roundT, timeLimit, timeLeft, startPos;

// ---------- Map ----------
function loadMap() {
  grid = MAPS[mapName].map(r => r.split(''));
  dotsLeft = grid.flat().filter(c => c === '.' || c === 'o').length;
  // Pac starts on the open cell in row 24 closest to the middle.
  for (let d = 0; d < 6; d++) for (const x of [13 - d, 14 + d]) if (!startPos && grid[24][x] !== '#') startPos = [x, 24];
  wallImg = renderWalls();
}
function renderWalls() {
  const k = 2, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const x = c.getContext('2d'); x.scale(k, k);
  const wall = (cx, cy) => cy < 0 || cy >= ROWS || cx < 0 || cx >= COLS ? false : grid[cy][cx] === '#';
  for (let y = 0; y < ROWS; y++) for (let cx = 0; cx < COLS; cx++) {
    if (grid[y][cx] !== '#') continue;
    x.fillStyle = '#0b1238'; x.fillRect(cx * T, y * T, T, T);
    x.strokeStyle = '#4f7dff'; x.lineWidth = 2; x.beginPath();
    if (!wall(cx, y - 1) && y > 0) { x.moveTo(cx * T, y * T + 1); x.lineTo(cx * T + T, y * T + 1); }
    if (!wall(cx, y + 1) && y < ROWS - 1) { x.moveTo(cx * T, y * T + T - 1); x.lineTo(cx * T + T, y * T + T - 1); }
    if (!wall(cx - 1, y) && cx > 0) { x.moveTo(cx * T + 1, y * T); x.lineTo(cx * T + 1, y * T + T); }
    if (!wall(cx + 1, y) && cx < COLS - 1) { x.moveTo(cx * T + T - 1, y * T); x.lineTo(cx * T + T - 1, y * T + T); }
    x.stroke();
  }
  // ghost-house door
  x.fillStyle = '#ffb8ff';
  for (let cx = 0; cx < COLS; cx++) if (grid[12][cx] === 'H') x.fillRect(cx * T, 12 * T + 6, T, 3);
  return c;
}
const cellAt = (x, y) => (y < 0 || y >= ROWS) ? '#' : grid[y][(x + COLS) % COLS];
function open(e, x, y) {
  const c = cellAt(x, y);
  if (c === '#') return false;
  if (c === 'H') return e.isGhost && (e.mode === 'leave' || e.mode === 'eaten');
  return true;
}

// ---------- Movement (tile + progress toward next tile) ----------
function advance(e, dist, decide) {
  let guard = 8;
  while (dist > 0 && guard--) {
    if (!e.dir) { decide(e); if (!e.dir) return; }
    const need = 1 - e.prog;
    if (dist < need) { e.prog += dist; return; }
    dist -= need; e.prog = 0;
    const [dx, dy] = DIRS[e.dir];
    e.x = (e.x + dx + COLS) % COLS; e.y += dy;
    e.onCell?.(e);
    decide(e);
  }
}
function reverse(e) {
  if (!e.dir) return;
  const [dx, dy] = DIRS[e.dir];
  e.x = (e.x + dx + COLS) % COLS; e.y += dy; e.prog = 1 - e.prog; e.dir = OPP[e.dir];
}
const pos = e => { const [dx, dy] = e.dir ? DIRS[e.dir] : [0, 0]; return [e.x + dx * e.prog, e.y + dy * e.prog]; };

function pacDecide(p) {
  if (p.want && open(p, p.x + DIRS[p.want][0], p.y + DIRS[p.want][1])) p.dir = p.want;
  else if (p.dir && !open(p, p.x + DIRS[p.dir][0], p.y + DIRS[p.dir][1])) p.dir = null;
}
function pacOnCell(p) {
  const c = grid[p.y][p.x];
  if (c === '.') { grid[p.y][p.x] = ' '; dotsLeft--; score += 10; if (dotsLeft % 2) g.sfx.tone(520, 0.03, 'triangle', 0.03); }
  else if (c === 'o') {
    grid[p.y][p.x] = ' '; dotsLeft--; score += 50; chain = 0;
    frightT = Math.max(2, 7 - level * 0.6);
    for (const gh of ghosts) if (gh.mode === 'out') { gh.fright = true; reverse(gh); }
    g.sfx.tone(200, 0.3, 'sawtooth', 0.04, 600);
    if (Math.random() < 0.5) g.toast(pick(QUOTES));
  }
  g.hud('score', score);
}

function ghostTarget(gh) {
  if (gh.mode === 'leave') return [13, 11];
  if (gh.mode === 'eaten') return [13, 13];
  const scatter = phaseIdx % 2 === 0;
  if (scatter) return gh.corner;
  const pd = pac.dir ? DIRS[pac.dir] : [0, 0];
  switch (gh.name) {
    case 'pinky': return [pac.x + pd[0] * 4, pac.y + pd[1] * 4];
    case 'inky': { const b = ghosts[0], ax = pac.x + pd[0] * 2, ay = pac.y + pd[1] * 2; return [ax * 2 - b.x, ay * 2 - b.y]; }
    case 'clyde': return Math.hypot(gh.x - pac.x, gh.y - pac.y) > 8 ? [pac.x, pac.y] : gh.corner;
    default: return [pac.x, pac.y];
  }
}
function ghostDecide(gh) {
  if (gh.mode === 'leave' && gh.y <= 11) { gh.mode = 'out'; }
  if (gh.mode === 'eaten' && cellAt(gh.x, gh.y) === 'H' && gh.y === 13) { gh.mode = 'leave'; gh.fright = false; }
  let opts = Object.keys(DIRS).filter(d => d !== OPP[gh.dir] && open(gh, gh.x + DIRS[d][0], gh.y + DIRS[d][1]));
  if (!opts.length) opts = Object.keys(DIRS).filter(d => open(gh, gh.x + DIRS[d][0], gh.y + DIRS[d][1]));
  if (!opts.length) { gh.dir = null; return; }
  if (gh.fright && gh.mode === 'out') { gh.dir = pick(opts); return; }
  const [tx, ty] = ghostTarget(gh);
  let best = opts[0], bd = Infinity;
  for (const d of opts) {
    const nx = gh.x + DIRS[d][0], ny = gh.y + DIRS[d][1], dd = (nx - tx) ** 2 + (ny - ty) ** 2;
    if (dd < bd) { bd = dd; best = d; }
  }
  gh.dir = best;
}

// ---------- Round control ----------
function resetActors() {
  pac = { x: startPos[0], y: startPos[1], dir: null, want: 'left', prog: 0, onCell: pacOnCell };
  ghosts = GHOSTS.map(d => ({
    ...d, isGhost: true, x: d.home[0], y: d.home[1], prog: 0, fright: false,
    dir: d.name === 'blinky' ? 'left' : null, mode: d.name === 'blinky' ? 'out' : 'house',
    releaseAt: Math.max(0, d.release - (level - 1) * 0.8),
  }));
  phaseIdx = 0; phaseT = 0; frightT = 0; roundT = 0; readyT = 1.6;
}
function newLevel() { startPos = null; loadMap(); resetActors(); g.hud('level', level); }

const g = mountGame({
  id: 'chompy', title: 'Chompy', accent: '#ffd23d', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'lives', label: 'Lives', value: 3 }, { key: 'level', label: 'Level', value: 1 }, { key: 'time', label: 'Time', value: '' }],
  intro: 'Eat every dot to clear the maze. Power pellets turn the ghosts blue — then you can chase them!',
  help: 'Arrow keys or WASD to move · P to pause',
  settings: [
    { key: 'map', label: 'Maze', type: 'select', value: 'classic', options: [['classic', 'Classic'], ['blocks', 'Blocks'], ['twist', 'Twist']] },
    { key: 'timer', label: 'Time limit', type: 'select', value: 0, options: [[0, 'No time limit'], [1, '1 minute'], [2, '2 minutes'], [3, '3 minutes'], [5, '5 minutes']] },
  ],
  pad: { type: 'dpad' }, swipe: true,

  start(s) {
    mapName = s.map in MAPS ? s.map : 'classic';
    score = 0; lives = 3; level = 1; dyingT = 0; clearT = 0;
    timeLimit = (s.timer || 0) * 60; timeLeft = timeLimit;
    newLevel(); g.hud('score', 0); g.hud('lives', lives);
    g.hud('time', timeLimit ? fmt(timeLeft) : null);
  },
  onDir(d) {
    if (!pac) return;
    pac.want = d;
    if (pac.dir && d === OPP[pac.dir] && pac.prog > 0) reverse(pac); // instant turn-around mid-tile
  },

  update(dt) {
    if (timeLimit) {
      timeLeft -= dt; g.hud('time', fmt(Math.max(0, timeLeft)));
      if (timeLeft <= 0) return g.end({ title: "Time's up!", score, text: `You reached level ${level}.` });
    }
    if (readyT > 0) { readyT -= dt; return; }
    if (clearT > 0) { if ((clearT -= dt) <= 0) { level++; g.toast(pick(QUOTES), 2500); newLevel(); } return; }
    if (dyingT > 0) {
      if ((dyingT -= dt) <= 0) {
        if (--lives <= 0) return g.end({ score, text: `You reached level ${level}.` });
        g.hud('lives', lives); resetActors();
      }
      return;
    }
    roundT += dt;
    if ((phaseT += dt) > PHASES[phaseIdx]) { phaseT = 0; phaseIdx = Math.min(phaseIdx + 1, PHASES.length - 1); }
    if (frightT > 0 && (frightT -= dt) <= 0) ghosts.forEach(gh => { gh.fright = false; });

    const ps = Math.min(9, 7.2 + 0.25 * (level - 1));
    advance(pac, ps * dt, pacDecide);
    const gs = Math.min(8.8, 6.6 + 0.3 * (level - 1));
    for (const gh of ghosts) {
      if (gh.mode === 'house') { if (roundT >= gh.releaseAt) { gh.mode = 'leave'; gh.dir = null; } else continue; }
      const tunnel = gh.y === 13 && (gh.x < 6 || gh.x > 21);
      const sp = gh.mode === 'eaten' ? 15 : gh.fright ? 4 : tunnel ? gs * 0.5 : gs;
      advance(gh, sp * dt, ghostDecide);
    }
    // collisions
    const [px, py] = pos(pac);
    for (const gh of ghosts) {
      if (gh.mode === 'house' || gh.mode === 'eaten') continue;
      const [gx, gy] = pos(gh);
      if (Math.abs(gx - px) + Math.abs(gy - py) < 0.8) {
        if (gh.fright) {
          gh.mode = 'eaten'; gh.fright = false;
          const pts = 200 * 2 ** chain++; score += pts; g.hud('score', score);
          g.toast(`+${pts}`, 700); g.sfx.tone(900, 0.15, 'square', 0.05, 1800);
        } else {
          dyingT = 1.4; g.sfx.lose(); return;
        }
      }
    }
    if (dotsLeft <= 0) { clearT = 1.6; score += 500 * level; g.hud('score', score); g.sfx.levelUp(); }
  },

  draw(ctx) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (!grid) { mapName = 'classic'; loadMap(); }
    const flashing = clearT > 0 && Math.floor(clearT * 6) % 2;
    ctx.globalAlpha = flashing ? 0.35 : 1;
    ctx.drawImage(wallImg, 0, 0, W, H);
    ctx.globalAlpha = 1;
    const blink = Math.floor(performance.now() / 220) % 2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = grid[y][x];
      if (c === '.') { ctx.fillStyle = '#ffd7b0'; ctx.fillRect(x * T + 7, y * T + 7, 2, 2); }
      else if (c === 'o' && blink) { ctx.fillStyle = '#ffd7b0'; ctx.beginPath(); ctx.arc(x * T + 8, y * T + 8, 5, 0, 7); ctx.fill(); }
    }
    if (!pac) return;
    if (dyingT <= 0 || dyingT > 1.2) for (const gh of ghosts) drawGhost(ctx, gh);
    drawPac(ctx);
    if (readyT > 0) text(ctx, 'READY!', W / 2, 17 * T + 8, { size: 12, color: '#ffd23d' });
  },
});

function fmt(s) { s = Math.ceil(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function drawPac(ctx) {
  const [x, y] = pos(pac), cx = x * T + T / 2, cy = y * T + T / 2;
  const ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[pac.dir || pac.want] ?? Math.PI;
  let mouth = pac.dir ? 0.12 + 0.28 * Math.abs(Math.sin(performance.now() / 70)) : 0.25;
  if (dyingT > 0) mouth = Math.min(Math.PI, (1.4 - dyingT) * 2.6);
  ctx.fillStyle = '#ffd23d';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, T * 0.62, ang + mouth, ang + Math.PI * 2 - mouth); ctx.closePath(); ctx.fill();
}
function drawGhost(ctx, gh) {
  const [x, y] = pos(gh);
  const bob = gh.mode === 'house' ? Math.sin(performance.now() / 200 + gh.home[0]) * 2 : 0;
  const cx = x * T + T / 2, cy = y * T + T / 2 + bob, r = T * 0.62;
  if (gh.mode !== 'eaten') {
    const flash = gh.fright && frightT < 2 && Math.floor(frightT * 5) % 2;
    ctx.fillStyle = gh.fright ? (flash ? '#ffffff' : '#2a3dff') : gh.color;
    ctx.beginPath(); ctx.arc(cx, cy - 1, r, Math.PI, 0); ctx.lineTo(cx + r, cy + r);
    const wave = Math.floor(performance.now() / 120) % 2 ? 0 : 2;
    for (let i = 0; i < 4; i++) ctx.lineTo(cx + r - (i + 0.5) * r / 2, cy + r - 3 + ((i + wave) % 2) * 3);
    ctx.lineTo(cx - r, cy + r); ctx.closePath(); ctx.fill();
    if (gh.fright) { ctx.fillStyle = flash ? '#ff3b3b' : '#ffd7b0'; ctx.fillRect(cx - 4, cy - 3, 2, 2); ctx.fillRect(cx + 2, cy - 3, 2, 2); return; }
  }
  const [dx, dy] = gh.dir ? DIRS[gh.dir] : [0, 0];
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + s * 4, cy - 2, 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#1a2bff'; ctx.beginPath(); ctx.arc(cx + s * 4 + dx * 1.5, cy - 2 + dy * 1.5, 1.6, 0, 7); ctx.fill();
  }
}
