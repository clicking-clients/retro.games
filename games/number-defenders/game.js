import { defenders } from '../../assets/defenders.js';
import { randInt } from '../../assets/portal.js';

const LEVELS = {
  beginner: { max: 5, cap: 10 },   // ages ~5–7: small additions
  medium: { max: 20, cap: 40 },
  great: { max: 50, cap: 100 },
  expert: { max: 100, cap: 200 },
};

defenders({
  id: 'number-defenders', title: 'Number Defenders', accent: '#ffd23d', mode: 'number',
  intro: 'Sums are falling! Type the answer and your cannon blasts the matching one. Clear the level to launch the rocket.',
  help: 'Type the answer with your number keys · Backspace to fix · Esc to pause',
  settings: [
    { key: 'difficulty', label: 'Difficulty', type: 'select', value: 'beginner', options: [['beginner', 'Beginner (1–5, answers to 10)'], ['medium', 'Medium (up to 20)'], ['great', 'Great (up to 50)'], ['expert', 'Expert (up to 100)']] },
    { key: 'ops', label: 'Sums', type: 'select', value: 'both', options: [['+', 'Addition only'], ['-', 'Subtraction only'], ['both', 'Addition and subtraction'], ['x', 'Times tables (×)']] },
    { key: 'negative', label: 'Allow negative answers', type: 'check', value: false },
  ],
  make(s) {
    const L = LEVELS[s.difficulty] || LEVELS.beginner;
    let op = s.ops === 'both' ? (Math.random() < 0.5 ? '+' : '-') : s.ops;
    if (op === 'x') { const a = randInt(1, Math.min(12, L.max)), b = randInt(1, Math.min(12, L.max === 5 ? 5 : 12)); return { label: `${a}x${b}`, answer: a * b }; }
    let a, b;
    do { a = randInt(1, L.max); b = randInt(1, L.max); } while (op === '+' && a + b > L.cap);
    if (op === '-' && !s.negative && b > a) [a, b] = [b, a];
    return { label: `${a}${op}${b}`, answer: op === '+' ? a + b : a - b };
  },
});
