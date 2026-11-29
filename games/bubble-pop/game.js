import { mountGame, text, rand } from '../../assets/portal.js';

const W = 480, H = 640, PY = 600, PH = 12, BR = 7, R = 22;
const COLORS = ['#ff4f6a', '#ff9a3d', '#ffd23d', '#39ff7a', '#3de1ff', '#b06bff'];

// Pre-render one shiny bubble sprite per colour (cheap to draw every frame).
const sprites = COLORS.map(c => {
  const k = 3, cv = document.createElement('canvas'); cv.width = cv.height = R * 2 * k;
  const x = cv.getContext('2d'); x.scale(k, k);
  const gr = x.createRadialGradient(R * 0.7, R * 0.6, 2, R, R, R);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, c); gr.addColorStop(1, c + '55');
  x.fillStyle = gr; x.beginPath(); x.arc(R, R, R - 1, 0, 7); x.fill();
  x.strokeStyle = c; x.lineWidth = 2; x.stroke();
  x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(R * 0.62, R * 0.55, 5, 3, -0.6, 0, 7); x.fill();
  return cv;
});

let parts = [], paddle, ball, bubbles, score, lives, level, speed, paddleW, pointerX, serveT;

function buildLevel() {
  bubbles = [];
  const rows = Math.min(4 + level, 8);
  for (let r = 0; r < rows; r++) {
    const odd = r % 2, n = odd ? 7 : 8;
    for (let c = 0; c < n; c++) {
      // a few patterns so levels look different
      if (level % 3 === 2 && (c + r) % 3 === 0) continue;
      if (level % 3 === 0 && r > 1 && (c === 3 || c === 4) && !odd) continue;
      const hp = level > 2 && r < Math.floor(level / 2) ? 2 : 1;
      bubbles.push({ x: 30 + c * 60 + odd * 30, y: 70 + r * 46, c: (r + level) % COLORS.length, hp, wob: rand(0, 6) });
    }
  }
}
function serve() {
  paddleW = Math.max(56, 90 - level * 3);
  ball = { x: paddle.x, y: PY - BR - 1, vx: 0, vy: 0, stuck: true };
  serveT = 0;
}
function launch() {
  if (!ball.stuck) return;
  const a = rand(-0.5, 0.5);
  ball.vx = Math.sin(a) * speed; ball.vy = -Math.cos(a) * speed; ball.stuck = false;
  g.sfx.blip();
}
function pop(b) {
  for (let i = 0; i < 12; i++) {
    const a = rand(0, Math.PI * 2), s = rand(60, 220);
    parts.push({ x: b.x + Math.cos(a) * R * 0.6, y: b.y + Math.sin(a) * R * 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), r: rand(2, 5), c: COLORS[b.c] });
  }
  g.sfx.pop();
}

const g = mountGame({
  id: 'bubble-pop', title: 'Bubble Pop', accent: '#3de1ff', width: W, height: H,
  hud: [{ key: 'score', label: 'Score' }, { key: 'lives', label: 'Lives', value: 3 }, { key: 'level', label: 'Level', value: 1 }],
  intro: 'Bounce the ball off your paddle to pop every bubble. Don’t let it fall!',
  help: 'Mouse or ← → to move · Space or click to launch · P to pause',
  pad: { type: 'lr', buttons: [{ id: 'action', label: 'LAUNCH' }] },
  start() {
    score = 0; lives = 3; level = 1; parts = []; speed = 360;
    paddle = { x: W / 2 }; pointerX = null;
    buildLevel(); serve();
    g.hud('score', 0); g.hud('lives', 3); g.hud('level', 1);
  },
  onButton(id) { if (id === 'action' || id === 'tap') launch(); },
  onPointer(type, x) { if (type !== 'up') pointerX = x; else pointerX = null; },

  update(dt) {
    // paddle: follow finger/mouse, or keys/buttons
    const key = (g.held.has('left') ? -1 : 0) + (g.held.has('right') ? 1 : 0);
    if (key) { paddle.x += key * 520 * dt; pointerX = null; }
    else if (pointerX != null) paddle.x += (pointerX - paddle.x) * Math.min(1, dt * 25);
    paddle.x = Math.max(paddleW / 2, Math.min(W - paddleW / 2, paddle.x));

    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
    parts = parts.filter(p => p.life > 0);
    for (const b of bubbles) b.wob += dt * 2;

    if (ball.stuck) { ball.x = paddle.x; if ((serveT += dt) > 3) launch(); return; }

    const steps = Math.ceil(speed * dt / 4);
    for (let s = 0; s < steps; s++) {
      ball.x += ball.vx * dt / steps; ball.y += ball.vy * dt / steps;
      if (ball.x < BR) { ball.x = BR; ball.vx = Math.abs(ball.vx); g.sfx.hit(); }
      if (ball.x > W - BR) { ball.x = W - BR; ball.vx = -Math.abs(ball.vx); g.sfx.hit(); }
      if (ball.y < BR) { ball.y = BR; ball.vy = Math.abs(ball.vy); g.sfx.hit(); }
      // paddle: bounce angle depends on where the ball hits
      if (ball.vy > 0 && ball.y + BR >= PY && ball.y + BR <= PY + PH + 6 && Math.abs(ball.x - paddle.x) <= paddleW / 2 + BR) {
        const off = (ball.x - paddle.x) / (paddleW / 2);
        const a = Math.max(-1, Math.min(1, off)) * 1.05;
        ball.vx = Math.sin(a) * speed; ball.vy = -Math.cos(a) * speed; ball.y = PY - BR;
        g.sfx.tone(330, 0.05, 'square', 0.04);
      }
      for (const b of bubbles) {
        const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy);
        if (d < R + BR) {
          const nx = dx / d, ny = dy / d, dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) { ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny; }
          ball.x = b.x + nx * (R + BR + 0.5); ball.y = b.y + ny * (R + BR + 0.5);
          if (--b.hp <= 0) { b.dead = true; pop(b); score += 10 * level; } else { g.sfx.hit(); score += 2; }
          g.hud('score', score);
          break;
        }
      }
      if (bubbles.some(b => b.dead)) bubbles = bubbles.filter(b => !b.dead);
    }
    // keep the ball from going too flat
    if (Math.abs(ball.vy) < speed * 0.25) { ball.vy = Math.sign(ball.vy || -1) * speed * 0.25; const k = speed / Math.hypot(ball.vx, ball.vy); ball.vx *= k; ball.vy *= k; }

    if (ball.y > H + 20) {
      g.hud('lives', --lives); g.sfx.bad();
      if (lives <= 0) return g.end({ score, text: `You reached level ${level}.` });
      serve();
    }
    if (!bubbles.length) {
      level++; speed = Math.min(560, 360 + (level - 1) * 25);
      score += 100 * level; g.hud('score', score); g.hud('level', level);
      g.sfx.levelUp(); g.toast(`Level ${level}!`);
      buildLevel(); serve();
    }
  },

  draw(ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#071428'); bg.addColorStop(1, '#03050b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (!bubbles) { level = 1; buildLevel(); }
    for (const b of bubbles) {
      const s = 1 + Math.sin(b.wob) * 0.03;
      ctx.drawImage(sprites[b.c], b.x - R * s, b.y - R * s, R * 2 * s, R * 2 * s);
      if (b.hp > 1) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, R + 3, 0, 7); ctx.stroke(); }
    }
    for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (!paddle) return;
    ctx.fillStyle = '#3de1ff'; ctx.shadowColor = '#3de1ff'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.roundRect(paddle.x - paddleW / 2, PY, paddleW, PH, 6); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR, 0, 7); ctx.fill();
    if (ball.stuck && g.state === 'playing') text(ctx, document.body.classList.contains('touch') ? 'TAP TO LAUNCH' : 'SPACE TO LAUNCH', W / 2, 420, { size: 12, color: '#ffc53d' });
  },
});
