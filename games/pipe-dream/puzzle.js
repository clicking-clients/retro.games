// Pure puzzle logic for Pipe Dream (no DOM) — unit-testable.
export const isNum = (r, c) => (r + c) % 2 === 0;
const key = (r, c) => r * 100 + c;
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];

/** Value of a pipe path (null if it doesn't end on a number, NaN if a division isn't exact). */
export function evaluate(grid, cells, precedence) {
  const toks = cells.map(([r, c]) => grid[r][c]);
  if (!toks.length || !isNum(...cells[cells.length - 1])) return null;
  if (precedence) {                                     // × ÷ first, then + −
    const st = [toks[0]];
    for (let i = 1; i < toks.length; i += 2) {
      const op = toks[i], v = toks[i + 1];
      if (op === '×') st.push(st.pop() * v);
      else if (op === '÷') { const a = st.pop(); if (a % v) return NaN; st.push(a / v); }
      else st.push(op, v);
    }
    let v = st[0];
    for (let i = 1; i < st.length; i += 2) v = st[i] === '+' ? v + st[i + 1] : v - st[i + 1];
    return v;
  }
  let v = toks[0];
  for (let i = 1; i < toks.length; i += 2) {
    const op = toks[i], b = toks[i + 1];
    if (op === '+') v += b; else if (op === '-') v -= b; else if (op === '×') v *= b;
    else { if (v % b) return NaN; v /= b; }
  }
  return v;
}

/** Build a grid from a random walk so there is always at least one solution. */
export function makePuzzle(D) {
  const n = D.n;
  for (let tries = 0; tries < 1000; tries++) {
    const sr = randInt(0, Math.floor((n - 1) / 2)) * 2;           // start on a number cell in column 0
    const len = randInt(...D.len) * 2 - 1;
    const walk = [[sr, 0]], used = new Set([key(sr, 0)]);
    while (walk.length < len) {
      const [r, c] = walk[walk.length - 1];
      const opts = [[r - 1, c], [r + 1, c], [r, c + 1], [r, c - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !used.has(key(a, b)));
      if (!opts.length) break;
      const nx = pick(opts); walk.push(nx); used.add(key(...nx));
    }
    if (walk.length < len) continue;
    const grid = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => isNum(r, c) ? randInt(...D.nums) : pick(D.ops)));
    walk.forEach(([r, c], i) => { if (grid[r][c] === '÷') { const [nr, nc] = walk[i + 1]; grid[nr][nc] = randInt(2, 4); } });
    const v = evaluate(grid, walk, D.precedence);
    if (!Number.isInteger(v) || v <= 0 || v > D.max || v === grid[sr][0]) continue;
    return { grid, target: v, start: [sr, 0], solution: walk };
  }
  throw new Error('could not build puzzle');
}
