// Shared engine for Number Defenders and Word Defenders.
// Targets fall down lanes; type the answer/word and your cannon locks on and fires.
// Clearing a level fills and launches the rocket, then fireworks.
import { mountGame, text, rand, pick } from './portal.js';

const W = 400, H = 640, FLOOR = H - 64;
const PALETTE = ['#39ff7a', '#3de1ff', '#ffd23d', '#ff4f9a', '#ff9a3d', '#b06bff', '#7dffda'];
const SPEED = { slow: 28, normal: 42, fast: 60 };
const PER_LEVEL = 15;

/**
 * @param {object} o
 *  id, title, accent, intro, help, settings (extra, game-specific)
 *  mode: 'number' | 'word'
 *  make(settings) -> { label, answer }   answer: string to type
 */
export function defenders(o) {
  let items, shots, sparks, rocket, fireworks, lanes, cannon, lock, buffer, score, lives, level,
    spawned, cleared, spawnT, speed, timeLeft, timeLimit, phase, phaseT, S, stars;

  const laneX = l => (l + 0.5) * W / lanes;
  function newLevel() {
    items = []; shots = []; spawned = 0; cleared = 0; spawnT = 0.6; lock = null; buffer = '';
    speed = (SPEED[S.speed] || 42) * (1 + (level - 1) * 0.12);
    rocket = { fill: 0, y: FLOOR + 2, vy: 0 }; fireworks = []; phase = 'play';
    g.hud('level', level); g.hud('left', PER_LEVEL);
  }
  function spawn() {
    const free = [...Array(lanes).keys()].filter(l => !items.some(it => it.lane === l && it.y < 90));
    if (!free.length) return;
    const { label, answer } = o.make(S);
    items.push({ lane: pick(free), y: -20, label, answer: String(answer), typed: 0, color: pick(PALETTE), wob: rand(0, 6) });
    spawned++;
  }
  function destroy(it) {
    it.dead = true; cleared++;
    shots.push({ x0: cannon.x, x1: laneX(it.lane), y1: it.y, t: 0.18, color: it.color });
    burst(laneX(it.lane), it.y, it.color, 18);
    score += o.mode === 'word' ? it.answer.length * 10 : 10 + it.answer.length * 5;
    rocket.fill = cleared / PER_LEVEL;
    g.hud('score', score); g.hud('left', PER_LEVEL - cleared);
    g.sfx.good();
    lock = null; buffer = '';
  }
  function burst(x, y, color, n, power = 160) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(power * 0.3, power);
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.5, 1.1), color });
    }
  }
  const lowest = list => list.reduce((a, b) => (!a || b.y > a.y ? b : a), null);

  const g = mountGame({
    id: o.id, title: o.title, accent: o.accent, width: W, height: H, letters: true,
    hud: [{ key: 'score', label: 'Score' }, { key: 'lives', label: 'Lives', value: 3 }, { key: 'level', label: 'Lvl', value: 1 },
      { key: 'left', label: 'Left', value: PER_LEVEL }, { key: 'time', label: 'Time', value: '' }],
    intro: o.intro, help: o.help,
    settings: [
      ...o.settings,
      { key: 'lanes', label: 'Lanes', type: 'select', value: 4, options: [[3, '3 lanes'], [4, '4 lanes'], [5, '5 lanes']] },
      { key: 'speed', label: 'Falling speed', type: 'select', value: 'normal', options: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']] },
      { key: 'timer', label: 'Time limit', type: 'select', value: 0, options: [[0, 'No time limit'], [1, '1 minute'], [3, '3 minutes'], [5, '5 minutes']] },
    ],
    pad: { type: o.mode === 'number' ? 'num' : 'keys' },
    init() { sparks = []; stars = Array.from({ length: 60 }, () => [rand(0, W), rand(0, FLOOR), rand(0.3, 1)]); },

    start(settings) {
      S = settings; lanes = S.lanes || 4; score = 0; lives = 3; level = 1; sparks = [];
      timeLimit = (S.timer || 0) * 60; timeLeft = timeLimit;
      cannon = { x: W / 2 };
      g.hud('score', 0); g.hud('lives', 3); g.hud('time', timeLimit ? fmt(timeLeft) : null);
      newLevel();
    },

    onKey(k) {
      if (phase !== 'play') return;
      const live = items.filter(it => !it.dead && !it.missed);
      if (k === 'Backspace') {
        if (o.mode === 'number') buffer = buffer.slice(0, -1);
        else if (lock) { lock.typed = 0; lock = null; }
        return;
      }
      if (o.mode === 'number') {
        if (!/^[0-9-]$/.test(k)) return;
        const next = buffer + k;
        const hit = lowest(live.filter(it => it.answer === next));
        if (hit) { cannon.target = hit.lane; return destroy(hit); }
        if (live.some(it => it.answer.startsWith(next))) { buffer = next; g.sfx.blip(); }
        else { buffer = ''; g.sfx.bad(); g.toast('Try again!', 700); }
      } else {
        const ch = k.toLowerCase(); if (!/^[a-z]$/.test(ch)) return;
        if (lock && (lock.dead || lock.missed)) lock = null;
        if (!lock) lock = lowest(live.filter(it => it.answer[0] === ch)); // lock onto the closest word starting with that letter
        if (!lock || lock.answer[lock.typed] !== ch) { g.sfx.bad(); return; }
        lock.typed++; cannon.target = lock.lane; g.sfx.blip();
        if (lock.typed >= lock.answer.length) destroy(lock);
      }
    },

    update(dt) {
      for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 140 * dt; s.life -= dt; }
      sparks = sparks.filter(s => s.life > 0);
      for (const s of shots) s.t -= dt;
      shots = shots.filter(s => s.t > 0);
      if (cannon.target != null) cannon.x += (laneX(cannon.target) - cannon.x) * Math.min(1, dt * 14);

      if (timeLimit) {
        timeLeft -= dt; g.hud('time', fmt(Math.max(0, timeLeft)));
        if (timeLeft <= 0) return g.end({ title: "Time's up!", score, text: `You reached level ${level}.` });
      }

      if (phase === 'launch') {                       // rocket flies, then fireworks
        rocket.vy -= 900 * dt; rocket.y += rocket.vy * dt;
        if (Math.random() < 0.8) sparks.push({ x: W - 36 + rand(-4, 4), y: rocket.y + 34, vx: rand(-30, 30), vy: rand(80, 160), life: 0.4, color: pick(['#ffd23d', '#ff9a3d', '#ff4f6a']) });
        if (rocket.y < 120) {
          phase = 'fireworks'; phaseT = 2.2;
          for (let i = 0; i < 5; i++) setTimeout(() => { burst(rand(60, W - 60), rand(80, 260), pick(PALETTE), 50, 220); g.sfx.noise(0.25, 0.05); }, i * 300);
        }
        return;
      }
      if (phase === 'fireworks') {
        if ((phaseT -= dt) <= 0) {
          phase = 'done';
          g.screen(`Level ${level} complete!`, `Score so far: ${score}. Next level is a little faster.`, [
            { label: 'Next level', primary: true, run: () => { level++; newLevel(); } },
          ]);
        }
        return;
      }
      if (phase !== 'play') return;

      if (spawned < PER_LEVEL && (spawnT -= dt) <= 0) { spawn(); spawnT = rand(1.1, 2.3) / (1 + (level - 1) * 0.1); }
      for (const it of items) {
        if (it.dead || it.missed) continue;
        it.y += speed * dt; it.wob += dt * 3;
        if (it.y >= FLOOR - 14) {
          it.missed = true; cleared++; rocket.fill = cleared / PER_LEVEL;
          burst(laneX(it.lane), FLOOR - 14, '#ff4f6a', 14); g.sfx.bad();
          g.hud('lives', --lives); g.hud('left', PER_LEVEL - cleared);
          if (lock === it) lock = null;
          if (o.mode === 'number' && !items.some(x => !x.dead && !x.missed && x.answer.startsWith(buffer))) buffer = '';
          if (lives <= 0) return g.end({ score, text: `You reached level ${level}.` });
        }
      }
      items = items.filter(it => !it.dead && !(it.missed && it.y > FLOOR + 40));
      for (const it of items) if (it.missed) it.y += 60 * dt;
      if (spawned >= PER_LEVEL && !items.some(it => !it.missed)) {
        phase = 'launch'; rocket.vy = -60; g.sfx.levelUp();
        score += 50 * level; g.hud('score', score);
      }
    },

    draw(ctx) {
      ctx.fillStyle = '#04040c'; ctx.fillRect(0, 0, W, H);
      for (const [x, y, b] of stars || []) { ctx.fillStyle = `rgba(200,210,255,${b * 0.5})`; ctx.fillRect(x, y, 1.5, 1.5); }
      if (!items) return;
      ctx.strokeStyle = '#161a36'; ctx.lineWidth = 1;
      for (let l = 1; l < lanes; l++) { ctx.beginPath(); ctx.moveTo(l * W / lanes + .5, 0); ctx.lineTo(l * W / lanes + .5, FLOOR); ctx.stroke(); }
      // ground
      ctx.fillStyle = '#0f1222'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
      ctx.fillStyle = o.accent; ctx.fillRect(0, FLOOR, W, 2);

      for (const it of items) {
        const x = laneX(it.lane) + Math.sin(it.wob) * 2, y = it.y;
        ctx.font = '14px "Press Start 2P", monospace';
        const tw = ctx.measureText(it.label).width, bw = Math.min(W / lanes - 6, tw + 22);
        ctx.globalAlpha = it.missed ? 0.5 : 1;
        ctx.fillStyle = it.missed ? '#3a0d18' : '#0f1530'; ctx.strokeStyle = it.missed ? '#ff4f6a' : (it === lock ? '#fff' : it.color);
        ctx.lineWidth = it === lock ? 3 : 2;
        ctx.beginPath(); ctx.roundRect(x - bw / 2, y - 16, bw, 32, 10); ctx.fill(); ctx.stroke();
        // typed part in white, remainder in colour (words); plain label (numbers)
        const scale = Math.min(1, (W / lanes - 16) / tw);
        ctx.save(); ctx.translate(x, y + 1); ctx.scale(scale, scale);
        if (o.mode === 'word' && it.typed) {
          const a = it.label.slice(0, it.typed), b = it.label.slice(it.typed), wa = ctx.measureText(a).width;
          text(ctx, a, -tw / 2, 0, { size: 14, color: '#ffffff', align: 'left' });
          text(ctx, b, -tw / 2 + wa, 0, { size: 14, color: it.color, align: 'left' });
        } else text(ctx, it.label, 0, 0, { size: 14, color: it.missed ? '#ff4f6a' : it.color });
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      for (const s of shots) {
        ctx.strokeStyle = s.color; ctx.lineWidth = 4 * (s.t / 0.18); ctx.shadowColor = s.color; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(s.x0, FLOOR - 22); ctx.lineTo(s.x1, s.y1); ctx.stroke(); ctx.shadowBlur = 0;
      }
      for (const s of sparks) { ctx.globalAlpha = Math.min(1, s.life * 1.5); ctx.fillStyle = s.color; ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); }
      ctx.globalAlpha = 1;

      // cannon
      const cx = cannon.x;
      ctx.fillStyle = o.accent; ctx.beginPath(); ctx.moveTo(cx - 20, FLOOR); ctx.lineTo(cx - 12, FLOOR - 14); ctx.lineTo(cx + 12, FLOOR - 14); ctx.lineTo(cx + 20, FLOOR); ctx.fill();
      ctx.fillRect(cx - 4, FLOOR - 26, 8, 14);
      // typed buffer (numbers)
      if (o.mode === 'number') {
        ctx.fillStyle = '#05060a'; ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(W / 2 - 70, FLOOR + 14, 140, 34, 8); ctx.fill(); ctx.stroke();
        text(ctx, buffer || (document.body.classList.contains('touch') ? 'TAP KEYS' : 'TYPE ANSWER'), W / 2, FLOOR + 32, { size: buffer ? 16 : 8, color: buffer ? '#ffd23d' : '#8a95bd' });
      } else {
        text(ctx, lock ? lock.label.slice(0, lock.typed).toUpperCase() + '_' : (document.body.classList.contains('touch') ? 'TAP LETTERS' : 'TYPE A WORD'), W / 2, FLOOR + 32, { size: lock ? 14 : 8, color: lock ? '#ffd23d' : '#8a95bd' });
      }
      drawRocket(ctx, rocket);
    },
  });

  function drawRocket(ctx, r) {
    const x = W - 36, y = r.y, h = 44;
    if (phase === 'fireworks' || phase === 'done') return;
    // fuel gauge fills as you clear targets
    ctx.fillStyle = '#1b2042'; ctx.fillRect(x - 26, FLOOR + 10, 8, h);
    ctx.fillStyle = '#ffd23d'; ctx.fillRect(x - 26, FLOOR + 10 + h * (1 - r.fill), 8, h * r.fill);
    ctx.fillStyle = '#e4ecff'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y + 14); ctx.lineTo(x + 10, y + 40); ctx.lineTo(x - 10, y + 40); ctx.lineTo(x - 10, y + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff4f6a'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y + 14); ctx.lineTo(x - 10, y + 14); ctx.fill();
    ctx.fillRect(x - 16, y + 30, 6, 12); ctx.fillRect(x + 10, y + 30, 6, 12);
    ctx.fillStyle = '#3de1ff'; ctx.beginPath(); ctx.arc(x, y + 22, 4, 0, 7); ctx.fill();
  }
  return g;
}

function fmt(s) { s = Math.ceil(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
