import { mountGame, text } from '../../assets/portal.js';

const C = 32, COLS = 13, ROWS = 14, W = COLS * C, H = ROWS * C;
const HOMES = [0, 3, 6, 9, 12];      // columns of the five lily pads
const PERIOD = W + C * 3;            // lanes loop around over this distance
// row, direction, base speed (cells/s), kind, item length (cells), items per loop
const LANES = [
  { row: 1, dir: 1, v: 1.3, kind: 'log', len: 4, n: 3 },
  { row: 2, dir: -1, v: 1.6, kind: 'turtle', len: 3, n: 4, dive: true },
  { row: 3, dir: 1, v: 2.1, kind: 'log', len: 5, n: 2 },
  { row: 4, dir: 1, v: 1.0, kind: 'log', len: 3, n: 4 },
  { row: 5, dir: -1, v: 1.4, kind: 'turtle', len: 2, n: 4 },
  { row: 7, dir: -1, v: 1.6, kind: 'truck', len: 2, n: 2 },
  { row: 8, dir: 1, v: 2.4, kind: 'car', len: 1, n: 2, color: '#ff4f9a' },
  { row: 9, dir: -1, v: 1.2, kind: 'car', len: 1, n: 3, color: '#ffd23d' },
  { row: 10, dir: 1, v: 1.8, kind: 'car', len: 1, n: 3, color: '#3de1ff' },
  { row: 11, dir: -1, v: 1.1, kind: 'truck', len: 2, n: 2 },
  { row: 12, dir: 1, v: 1.5, kind: 'car', len: 1, n: 3, color: '#b06bff' },
];
const isRiver = r => r >= 1 && r <= 5, isRoad = r => r >= 7 && r <= 12;
const LIFE_TIME = 30;

let lanes, frog, homes, score, lives, level, bestRow, dying, timeLeft, bg;

function buildLanes() {
  const k = 1 + (level - 1) * 0.18;
  lanes = LANES.map(l => ({
    ...l, speed: l.v * C * k * l.dir,
    items: Array.from({ length: l.n }, (_, i) => ({ x: (i * PERIOD) / l.n + Math.random() * C, w: l.len * C, dive: l.dive && i === 0 })),
  }));
}
function resetFrog() {
  frog = { col: 6, x: 6 * C, row: 13, hop: 0, fromX: 6 * C, fromRow: 13, face: 'up' };
  bestRow = 13; timeLeft = LIFE_TIME;
}
function die(why) {
  if (dying) return;
  dying = { t: 1, why }; g.sfx.bad();
}
const spanOf = (it) => { let x = ((it.x % PERIOD) + PERIOD) % PERIOD - C * 1.5; return [x, x + it.w]; };
const submerged = (it, t) => it.dive && level > 1 && (t % 7) > 5;

function renderBg() {
  const k = 2, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const x = c.getContext('2d'); x.scale(k, k);
  x.fillStyle = '#0a2a6b'; x.fillRect(0, C, W, 5 * C);                  // river
  x.fillStyle = '#122f80'; for (let r = 1; r <= 5; r++) for (let i = 0; i < 12; i++) x.fillRect((i * 37 + r * 13) % W, r * C + 8 + (i % 3) * 7, 10, 2);
  x.fillStyle = '#1b5e20'; x.fillRect(0, 0, W, C);                        // hedge row
  x.fillStyle = '#0a2a6b'; for (const h of HOMES) x.fillRect(h * C + 2, 4, C - 4, C - 4);
  x.fillStyle = '#4a2a7a'; x.fillRect(0, 6 * C, W, C); x.fillRect(0, 13 * C, W, C); // safe strips
  x.fillStyle = '#5a3a8a'; for (let i = 0; i < W; i += 8) { x.fillRect(i, 6 * C + ((i / 8) % 2) * 16, 4, 4); x.fillRect(i, 13 * C + ((i / 8) % 2) * 16 + 8, 4, 4); }
  x.fillStyle = '#15151c'; x.fillRect(0, 7 * C, W, 6 * C);                // road
  x.fillStyle = '#555'; for (let r = 8; r <= 12; r++) for (let i = 0; i < W; i += 32) x.fillRect(i + 4, r * C - 1, 16, 2);
  return c;
}

const g = mountGame({
  id: 'road-dash', title: 'Road Dash', accent: '#39ff7a', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'lives', label: 'Lives', value: 3 }, { key: 'level', label: 'Level', value: 1 }],
  intro: 'Hop across the busy road, then ride the logs and turtles over the river. Fill all five lily pads to level up.',
  help: 'Arrow keys or WASD to hop · P to pause',
  settings: [{ key: 'level', label: 'Starting level', type: 'select', value: 1, options: [1, 2, 3, 4, 5].map(n => [n, `Level ${n}`]) }],
  pad: { type: 'dpad' }, swipe: true,
  init() { level = 1; buildLanes(); bg = renderBg(); },

  start(s) {
    score = 0; lives = 3; level = s.level || 1; homes = HOMES.map(() => false); dying = null;
    buildLanes(); resetFrog();
    g.hud('score', 0); g.hud('lives', 3); g.hud('level', level);
  },
  onDir(d) {
    if (!frog || dying || frog.hop > 0) return;
    const [dc, dr] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d];
    const nr = frog.row + dr, nx = frog.x + dc * C;
    if (nr > 13 || nx < -C / 2 || nx > W - C / 2) return;
    frog.fromX = frog.x; frog.fromRow = frog.row; frog.x = nx; frog.row = nr; frog.hop = 0.12; frog.face = d;
    g.sfx.move();
    if (nr < bestRow) { bestRow = nr; score += 10; g.hud('score', score); }
  },

  update(dt) {
    for (const l of lanes) for (const it of l.items) it.x += l.speed * dt;
    if (dying) {
      if ((dying.t -= dt) <= 0) {
        dying = null; g.hud('lives', --lives);
        if (lives <= 0) return g.end({ score, text: `You reached level ${level}.` });
        resetFrog();
      }
      return;
    }
    if (frog.hop > 0) { frog.hop = Math.max(0, frog.hop - dt); if (frog.hop > 0) return; }
    if ((timeLeft -= dt) <= 0) return die('time');

    const r = frog.row, fx = frog.x + C / 2, lane = lanes.find(l => l.row === r);
    if (isRoad(r)) {
      for (const it of lane.items) { const [a, b] = spanOf(it); if (fx + 10 > a && fx - 10 < b) return die('road'); }
    } else if (isRiver(r)) {
      const on = lane.items.find(it => { const [a, b] = spanOf(it); return fx > a + 4 && fx < b - 4 && !submerged(it, g.time); });
      if (!on) return die('water');
      frog.x += lane.speed * dt;                       // ride along
      if (frog.x < -C / 2 || frog.x > W - C / 2) return die('water');
    } else if (r === 0) {
      const i = HOMES.findIndex(h => Math.abs(frog.x - h * C) < C * 0.6);
      if (i < 0 || homes[i]) return die('hedge');
      homes[i] = true; score += 50 + Math.ceil(timeLeft) * 2; g.hud('score', score); g.sfx.good();
      if (homes.every(Boolean)) {
        level++; score += 1000; g.hud('score', score); g.hud('level', level);
        g.sfx.levelUp(); g.toast(`Level ${level}! Faster now…`);
        homes = HOMES.map(() => false); buildLanes();
      }
      resetFrog();
    }
  },

  draw(ctx) {
    ctx.drawImage(bg, 0, 0, W, H);
    if (!lanes) return;
    for (const l of lanes) for (const it of l.items) {
      const [a] = spanOf(it), y = l.row * C;
      if (l.kind === 'log') {
        ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(a + 2, y + 5, it.w - 4, C - 10, 10); ctx.fill();
        ctx.fillStyle = '#6b4320'; for (let i = 10; i < it.w - 10; i += 18) ctx.fillRect(a + i, y + 10, 8, 2);
      } else if (l.kind === 'turtle') {
        const sub = submerged(it, g.time), warn = it.dive && level > 1 && (g.time % 7) > 4.2 && !sub;
        if (sub) { ctx.strokeStyle = '#3a6fd8'; for (let i = 0; i < l.len; i++) { ctx.beginPath(); ctx.arc(a + i * C + C / 2, y + C / 2, 8, 0, 7); ctx.stroke(); } continue; }
        for (let i = 0; i < l.len; i++) {
          const cx = a + i * C + C / 2;
          ctx.fillStyle = warn && Math.floor(g.time * 8) % 2 ? '#c0392b' : '#2e9e4f';
          ctx.beginPath(); ctx.arc(cx, y + C / 2, 12, 0, 7); ctx.fill();
          ctx.fillStyle = '#7ee08f'; ctx.beginPath(); ctx.arc(cx, y + C / 2, 6, 0, 7); ctx.fill();
        }
      } else {
        const truck = l.kind === 'truck', col = truck ? '#e0e0e0' : l.color;
        ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(a + 3, y + 6, it.w - 6, C - 12, 5); ctx.fill();
        ctx.fillStyle = '#0a0a12';
        const front = l.dir > 0 ? a + it.w - 14 : a + 6;
        ctx.fillRect(front, y + 9, 8, C - 18);
        if (truck) { ctx.fillStyle = '#b0b0b0'; ctx.fillRect(l.dir > 0 ? a + 6 : a + 20, y + 8, it.w - 30, C - 16); }
        ctx.fillStyle = '#fff6a0'; ctx.fillRect(l.dir > 0 ? a + it.w - 5 : a + 2, y + 8, 3, 4); ctx.fillRect(l.dir > 0 ? a + it.w - 5 : a + 2, y + C - 12, 3, 4);
      }
    }
    if (homes) homes.forEach((f, i) => f && drawFrog(ctx, HOMES[i] * C, 0, 'down', 0.9));
    if (!frog) return;
    const t = frog.hop > 0 ? 1 - frog.hop / 0.12 : 1;
    const fx = frog.fromX + (frog.x - frog.fromX) * t, fy = (frog.fromRow + (frog.row - frog.fromRow) * t) * C;
    if (dying) {
      text(ctx, dying.why === 'water' ? 'SPLASH!' : dying.why === 'time' ? 'TOO SLOW!' : 'SPLAT!', fx + C / 2, fy - 8, { size: 9, color: '#ff4f6a' });
      ctx.globalAlpha = dying.t;
    }
    drawFrog(ctx, fx, fy, frog.face, frog.hop > 0 ? 1.15 : 1);
    ctx.globalAlpha = 1;
    // time bar
    const tw = (timeLeft / LIFE_TIME) * (W - 16);
    ctx.fillStyle = timeLeft < 8 ? '#ff4f6a' : '#39ff7a'; ctx.fillRect(8, H - 5, Math.max(0, tw), 3);
  },
});

function drawFrog(ctx, x, y, face, s = 1) {
  ctx.save(); ctx.translate(x + C / 2, y + C / 2);
  ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[face]); ctx.scale(s, s);
  ctx.fillStyle = '#39ff7a';
  ctx.fillRect(-11, -6, 4, 12); ctx.fillRect(7, -6, 4, 12);                          // legs
  ctx.fillRect(-13, 6, 6, 5); ctx.fillRect(7, 6, 6, 5); ctx.fillRect(-13, -11, 6, 4); ctx.fillRect(7, -11, 6, 4);
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(-7, -10, 5, 5); ctx.fillRect(2, -10, 5, 5);
  ctx.fillStyle = '#000'; ctx.fillRect(-5, -9, 2, 3); ctx.fillRect(4, -9, 2, 3);
  ctx.restore();
}
