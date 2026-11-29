import { mountGame, text, rand } from '../../assets/portal.js';

const W = 420, H = 640, PW = 84, PH = 12, BR = 8, MARGIN = 28;
const CPU = { easy: { speed: 230, err: 60 }, normal: { speed: 330, err: 30 }, hard: { speed: 460, err: 10 } };

let p1, p2, ball, score, target, mode, cpu, serveT, servingTo, rally, touches, flash;

function serve(toward) {
  ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, speed: 300 };
  servingTo = toward; serveT = 0.9; rally = 0;
}
function launch() {
  const a = rand(-0.6, 0.6);
  ball.vx = Math.sin(a) * ball.speed; ball.vy = Math.cos(a) * ball.speed * (servingTo === 'p1' ? 1 : -1);
}
function bounce(p, dirY) {
  const off = Math.max(-1, Math.min(1, (ball.x - p.x) / (PW / 2)));
  ball.speed = Math.min(680, ball.speed * 1.05);
  const a = off * 1.0;
  ball.vx = Math.sin(a) * ball.speed; ball.vy = Math.cos(a) * ball.speed * dirY;
  rally++; g.sfx.tone(dirY < 0 ? 440 : 520, 0.05, 'square', 0.05);
}
function point(winner) {
  score[winner]++; g.hud('p1', score.p1); g.hud('p2', score.p2); flash = { who: winner, t: 0.5 };
  if (score[winner] >= target) {
    const youWon = winner === 'p1';
    const title = mode === '2p' ? (youWon ? 'Bottom player wins!' : 'Top player wins!') : (youWon ? 'You win!' : 'CPU wins');
    // In 1-player mode the "score" saved as best is your winning margin.
    return g.end({ title, win: youWon || mode === '2p', score: mode === '1p' ? Math.max(0, score.p1 - score.p2) : undefined,
      text: `${score.p1} – ${score.p2}${mode === '1p' ? ' · best score = biggest winning margin' : ''}` });
  }
  winner === 'p1' ? g.sfx.good() : g.sfx.bad();
  serve(winner === 'p1' ? 'p2' : 'p1');
}

const g = mountGame({
  id: 'paddle-ball', title: 'Paddle Ball', accent: '#ff4f9a', width: W, height: H, letters: true,
  hud: [{ key: 'p1', label: 'You' }, { key: 'p2', label: 'CPU' }],
  intro: 'Classic table tennis, turned upright. Play the computer, or a friend on the same screen — one player at each end.',
  help: 'Bottom paddle: ← → (or mouse) · Top paddle (2 players): A / D · P to pause',
  settings: [
    { key: 'mode', label: 'Players', type: 'select', value: '1p', options: [['1p', '1 player vs CPU'], ['2p', '2 players, same screen']] },
    { key: 'cpu', label: 'CPU skill', type: 'select', value: 'normal', options: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    { key: 'target', label: 'Points to win', type: 'select', value: 7, options: [[5, '5'], [7, '7'], [11, '11']] },
  ],
  pad: { type: 'none' },

  start(s) {
    mode = s.mode; cpu = CPU[s.cpu] || CPU.normal; target = s.target || 7;
    p1 = { x: W / 2, y: H - MARGIN - PH, tx: null }; p2 = { x: W / 2, y: MARGIN, tx: null, aim: W / 2 };
    score = { p1: 0, p2: 0 }; touches = new Map(); flash = null;
    document.querySelectorAll('.stat b')[0].textContent = mode === '2p' ? 'Bottom' : 'You';
    document.querySelectorAll('.stat b')[1].textContent = mode === '2p' ? 'Top' : 'CPU';
    g.hud('p1', 0); g.hud('p2', 0);
    serve(Math.random() < 0.5 ? 'p1' : 'p2');
  },
  // Touch: each finger steers the paddle on its own half of the table.
  onPointer(type, x, y, e) {
    if (type === 'up') { touches.delete(e.pointerId); return; }
    if (type === 'down' || touches.has(e.pointerId) || e.pointerType === 'mouse') {
      const who = touches.get(e.pointerId) || (mode === '2p' && y < H / 2 ? 'p2' : 'p1');
      touches.set(e.pointerId, who);
      (who === 'p1' ? p1 : p2).tx = x;
    }
  },

  update(dt) {
    if (flash && (flash.t -= dt) <= 0) flash = null;
    // bottom paddle
    let k1 = (g.keys.has('ArrowLeft') ? -1 : 0) + (g.keys.has('ArrowRight') ? 1 : 0);
    if (mode === '1p') k1 += (g.keys.has('KeyA') ? -1 : 0) + (g.keys.has('KeyD') ? 1 : 0);
    if (k1) { p1.x += Math.sign(k1) * 480 * dt; p1.tx = null; } else if (p1.tx != null) p1.x += (p1.tx - p1.x) * Math.min(1, dt * 25);
    // top paddle: second player or CPU
    if (mode === '2p') {
      const k2 = (g.keys.has('KeyA') ? -1 : 0) + (g.keys.has('KeyD') ? 1 : 0);
      if (k2) { p2.x += k2 * 480 * dt; p2.tx = null; } else if (p2.tx != null) p2.x += (p2.tx - p2.x) * Math.min(1, dt * 25);
    } else {
      if (ball.vy < 0) {
        // predict where the ball will cross the CPU's line, including wall bounces
        const t = (ball.y - (p2.y + PH)) / -ball.vy;
        let px = ball.x + ball.vx * t; const span = W - 2 * BR;
        px = ((px - BR) % (2 * span) + 2 * span) % (2 * span); px = px > span ? 2 * span - px : px; px += BR;
        if (!p2.err) p2.err = rand(-cpu.err, cpu.err);
        p2.aim = px + p2.err;
      } else { p2.aim = W / 2; p2.err = 0; }
      const d = p2.aim - p2.x; p2.x += Math.sign(d) * Math.min(Math.abs(d), cpu.speed * dt);
    }
    for (const p of [p1, p2]) p.x = Math.max(PW / 2, Math.min(W - PW / 2, p.x));

    if (serveT > 0) { if ((serveT -= dt) <= 0) launch(); return; }
    const steps = Math.ceil(ball.speed * dt / 5);
    for (let i = 0; i < steps; i++) {
      ball.x += ball.vx * dt / steps; ball.y += ball.vy * dt / steps;
      if (ball.x < BR) { ball.x = BR; ball.vx = Math.abs(ball.vx); g.sfx.tone(300, 0.03, 'square', 0.03); }
      if (ball.x > W - BR) { ball.x = W - BR; ball.vx = -Math.abs(ball.vx); g.sfx.tone(300, 0.03, 'square', 0.03); }
      if (ball.vy > 0 && ball.y + BR >= p1.y && ball.y + BR <= p1.y + PH + 8 && Math.abs(ball.x - p1.x) <= PW / 2 + BR) { ball.y = p1.y - BR; bounce(p1, -1); }
      if (ball.vy < 0 && ball.y - BR <= p2.y + PH && ball.y - BR >= p2.y - 8 && Math.abs(ball.x - p2.x) <= PW / 2 + BR) { ball.y = p2.y + PH + BR; bounce(p2, 1); p2.err = 0; }
      if (ball.y > H + BR) return point('p2');
      if (ball.y < -BR) return point('p1');
    }
  },

  draw(ctx) {
    ctx.fillStyle = '#06050d'; ctx.fillRect(0, 0, W, H);
    if (flash) { ctx.fillStyle = flash.who === 'p1' ? 'rgba(57,255,122,.12)' : 'rgba(255,79,154,.12)'; ctx.fillRect(0, flash.who === 'p1' ? H / 2 : 0, W, H / 2); }
    ctx.fillStyle = '#2a2350'; for (let x = 6; x < W; x += 24) ctx.fillRect(x, H / 2 - 2, 12, 4);
    if (score) {
      text(ctx, String(score.p2), W / 2, H / 4, { size: 56, color: 'rgba(255,79,154,.18)' });
      text(ctx, String(score.p1), W / 2, H * 3 / 4, { size: 56, color: 'rgba(57,255,122,.18)' });
    }
    if (!p1) return;
    const paddle = (p, c) => { ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 14; ctx.beginPath(); ctx.roundRect(p.x - PW / 2, p.y, PW, PH, 6); ctx.fill(); ctx.shadowBlur = 0; };
    paddle(p2, '#ff4f9a'); paddle(p1, '#39ff7a');
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, BR, 0, 7); ctx.fill();
    if (serveT > 0 && rally === 0 && score.p1 + score.p2 === 0) text(ctx, document.body.classList.contains('touch') ? (mode === '2p' ? 'DRAG IN YOUR HALF' : 'DRAG TO MOVE') : 'GET READY', W / 2, H / 2 + 40, { size: 11, color: '#ffc53d' });
  },
});
