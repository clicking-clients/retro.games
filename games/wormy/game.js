import { mountGame, text, randInt } from '../../assets/portal.js';

const N = 20, C = 20; // 20x20 grid, 20px cells
const SPEEDS = { slow: 7, normal: 10, fast: 14 }; // moves per second at start
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

let worm, dir, queue, food, bonus, score, rate, tick, wrap, dead, flash, waiting;

function place() {
  let p;
  do p = { x: randInt(0, N - 1), y: randInt(0, N - 1) };
  while (worm.some(s => s.x === p.x && s.y === p.y) || (food && food.x === p.x && food.y === p.y));
  return p;
}

const g = mountGame({
  id: 'wormy', title: 'Wormy', accent: '#39ff7a', width: N * C, height: N * C,
  hud: [{ key: 'score', label: 'Score' }, { key: 'length', label: 'Length', value: 3 }, { key: 'best', label: 'Best' }],
  intro: 'Eat the food, grow longer, and don’t bite yourself. Golden food is worth extra but disappears fast.',
  help: 'Arrow keys or WASD to steer · P to pause',
  settings: [
    { key: 'speed', label: 'Speed', type: 'select', value: 'normal', options: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']] },
    { key: 'walls', label: 'Walls', type: 'select', value: 'solid', options: [['solid', 'Solid — hitting a wall ends the game'], ['wrap', 'Wrap around the edges']] },
  ],
  pad: { type: 'dpad' }, swipe: true,
  init(g) { g.hud('best', g.best); },

  start(s) {
    worm = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
    dir = 'right'; queue = []; food = null; food = place(); bonus = null;
    score = 0; rate = SPEEDS[s.speed] || 10; tick = 0; wrap = s.walls === 'wrap'; dead = false; flash = 0; waiting = true;
    g.hud('score', 0); g.hud('length', 3);
  },

  onDir(d) {
    if (waiting) { waiting = false; if (d !== 'left') dir = d; return; }
    // Queue up to 2 turns so quick taps aren't lost, and never allow reversing into yourself.
    const lastDir = queue.length ? queue[queue.length - 1] : dir;
    if (d !== lastDir && d !== OPP[lastDir] && queue.length < 2) queue.push(d);
  },

  update(dt) {
    if (flash > 0) flash -= dt;
    if (waiting) return;
    if (bonus && (bonus.t -= dt) <= 0) bonus = null;
    tick += dt;
    const interval = 1 / Math.min(rate + worm.length * 0.12, 22);
    if (tick < interval) return;
    tick -= interval;

    if (queue.length) dir = queue.shift();
    const [dx, dy] = VEC[dir];
    let x = worm[0].x + dx, y = worm[0].y + dy;
    if (wrap) { x = (x + N) % N; y = (y + N) % N; }
    const hitWall = x < 0 || y < 0 || x >= N || y >= N;
    // Tail moves away this tick, so moving into the current tail cell is allowed.
    const hitSelf = worm.slice(0, -1).some(s => s.x === x && s.y === y);
    if (hitWall || hitSelf) {
      dead = true;
      return g.end({ score, text: `Your worm reached ${worm.length} segments.` });
    }
    worm.unshift({ x, y });
    if (x === food.x && y === food.y) {
      score += 10; g.sfx.blip(); food = place();
      if (!bonus && Math.random() < 0.2) bonus = { ...place(), t: 5 };
    } else if (bonus && x === bonus.x && y === bonus.y) {
      score += 50; g.sfx.good(); flash = 0.3; bonus = null; worm.push({ ...worm[worm.length - 1] });
    } else {
      worm.pop();
    }
    g.hud('score', score); g.hud('length', worm.length);
  },

  draw(ctx) {
    ctx.fillStyle = '#05080a'; ctx.fillRect(0, 0, N * C, N * C);
    ctx.fillStyle = '#0c1a12';
    for (let i = 0; i < N; i++) for (let j = (i % 2); j < N; j += 2) ctx.fillRect(i * C, j * C, C, C);
    if (!worm) return text(ctx, 'WORMY', 200, 200, { size: 24, color: '#39ff7a' });

    // food + optional golden bonus
    ctx.fillStyle = '#ff4f6a';
    ctx.beginPath(); ctx.arc(food.x * C + C / 2, food.y * C + C / 2, C * 0.38, 0, 7); ctx.fill();
    if (bonus) {
      const blink = bonus.t < 1.5 && Math.floor(bonus.t * 6) % 2;
      if (!blink) { ctx.fillStyle = '#ffc53d'; ctx.beginPath(); ctx.arc(bonus.x * C + C / 2, bonus.y * C + C / 2, C * 0.45, 0, 7); ctx.fill(); }
    }
    // worm body, fading from head to tail
    worm.forEach((s, i) => {
      const t = i / worm.length;
      ctx.fillStyle = i === 0 ? (dead ? '#ff4f6a' : '#b6ffcf') : `hsl(${140 - t * 30},100%,${55 - t * 20}%)`;
      ctx.fillRect(s.x * C + 1, s.y * C + 1, C - 2, C - 2);
    });
    // eyes
    const hd = worm[0], [dx, dy] = VEC[dir];
    ctx.fillStyle = '#05080a';
    for (const k of [-1, 1]) ctx.fillRect(hd.x * C + C / 2 - 2 + dx * 4 + dy * k * 4, hd.y * C + C / 2 - 2 + dy * 4 + dx * k * 4, 4, 4);
    if (waiting) text(ctx, document.body.classList.contains('touch') ? 'TAP AN ARROW' : 'PRESS AN ARROW', 200, 140, { size: 12, color: '#ffc53d' });
    if (flash > 0) { ctx.fillStyle = `rgba(255,197,61,${flash})`; ctx.fillRect(0, 0, N * C, N * C); }
  },
});
