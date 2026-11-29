// Pure puzzle logic for Pipe Dream (no DOM), so it can be unit-tested.
// Every tile is a pipe piece that changes the water total, e.g. +3, −2, ×2, ÷2.
// Water starts at 0 and flows through the tiles in order (left to right, no precedence).

const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const key = (r, c) => r * 100 + c;

export const DIFF = {
  basic:  { n: 3, len: [2, 3], max: 15, tile: () => plus(1, 5) },
  easy:   { n: 4, len: [3, 3], max: 25, tile: () => Math.random() < 0.7 ? plus(1, 9) : minus(1, 5) },
  medium: { n: 4, len: [3, 4], max: 40, tile: () => { const x = Math.random(); return x < 0.55 ? plus(1, 9) : x < 0.8 ? minus(1, 6) : times(2, 3); } },
  hard:   { n: 5, len: [4, 5], max: 80, tile: () => { const x = Math.random(); return x < 0.4 ? plus(1, 12) : x < 0.65 ? minus(1, 9) : x < 0.85 ? times(2, 4) : divide(2, 3); } },
};
function plus(a, b) { const v = randInt(a, b); return { op: '+', v, label: `+${v}` }; }
function minus(a, b) { const v = randInt(a, b); return { op: '-', v, label: `-${v}` }; }
function times(a, b) { const v = randInt(a, b); return { op: '×', v, label: `×${v}` }; }
function divide(a, b) { const v = randInt(a, b); return { op: '÷', v, label: `÷${v}` }; }

/** Apply one tile to a running total. Returns NaN for a division that doesn't come out even. */
export function apply(total, t) {
  if (t.op === '+') return total + t.v;
  if (t.op === '-') return total - t.v;
  if (t.op === '×') return total * t.v;
  return total % t.v ? NaN : total / t.v;
}
/** Running totals after each tile of the path. */
export function totals(grid, path) {
  const out = []; let v = 0;
  for (const [r, c] of path) { v = apply(v, grid[r][c]); out.push(v); }
  return out;
}

/** Build a grid around a random walk so every puzzle has at least one solution. */
export function makePuzzle(D) {
  const n = D.n;
  for (let tries = 0; tries < 2000; tries++) {
    const sr = randInt(0, n - 1), len = randInt(...D.len);
    const walk = [[sr, 0]], used = new Set([key(sr, 0)]);
    while (walk.length < len) {
      const [r, c] = walk[walk.length - 1];
      const opts = [[r - 1, c], [r + 1, c], [r, c + 1], [r, c - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !used.has(key(a, b)));
      if (!opts.length) break;
      const nx = pick(opts); walk.push(nx); used.add(key(...nx));
    }
    if (walk.length < len) continue;
    const grid = Array.from({ length: n }, () => Array.from({ length: n }, () => D.tile()));
    grid[sr][0] = plus(1, Math.min(9, D.max >> 1));          // the first pipe always adds water
    // Along the solution keep the total positive, whole, and in range at every step.
    let v = 0, ok = true;
    for (const [r, c] of walk) {
      let t = grid[r][c], nv = apply(v, t), guard = 0;
      while ((!Number.isInteger(nv) || nv <= 0 || nv > D.max) && guard++ < 20) { t = guard > 10 ? plus(1, 5) : D.tile(); nv = apply(v, t); }
      if (!Number.isInteger(nv) || nv <= 0 || nv > D.max) { ok = false; break; }
      grid[r][c] = t; v = nv;
    }
    if (!ok) continue;
    const t = totals(grid, walk);
    if (t.slice(0, -1).includes(v)) continue;                 // the full route should be needed
    return { grid, target: v, start: [sr, 0], solution: walk };
  }
  throw new Error('could not build puzzle');
}
