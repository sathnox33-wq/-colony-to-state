import { CELL, type WorldMap } from './map';
import { canStand, clearWalk, groundHeight, isStairs } from './collide';

const SQ2 = Math.SQRT2;
const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

const passable = (m: WorldMap, i: number) => m.blocked[i] === 0;
const linked = (m: WorldMap, a: number, b: number) => m.stairs[a] === 1 || m.stairs[b] === 1 || m.cellH[a] === m.cellH[b];

/** Binary min-heap keyed by f score. */
class Heap {
  private a: number[] = []; private f: number[] = [];
  get size() { return this.a.length; }
  push(v: number, k: number) {
    const a = this.a, f = this.f; a.push(v); f.push(k);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (f[p]! <= f[i]!) break; [a[p], a[i]] = [a[i]!, a[p]!]; [f[p], f[i]] = [f[i]!, f[p]!]; i = p; }
  }
  pop(): number {
    const a = this.a, f = this.f; const top = a[0]!;
    const lv = a.pop()!, lk = f.pop()!;
    if (a.length) {
      a[0] = lv; f[0] = lk; let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let s = i;
        if (l < a.length && f[l]! < f[s]!) s = l;
        if (r < a.length && f[r]! < f[s]!) s = r;
        if (s === i) break;
        [a[s], a[i]] = [a[i]!, a[s]!]; [f[s], f[i]] = [f[i]!, f[s]!]; i = s;
      }
    }
    return top;
  }
}

/** Finds the nearest cell a character could stand in, searching outward from (x, y). */
export function nearestStandable(m: WorldMap, x: number, y: number, level?: number, maxR = 6): { x: number; y: number } | null {
  const cx0 = Math.floor(x / CELL), cy0 = Math.floor(y / CELL);
  for (let r = 0; r <= maxR; r++) {
    let best: { x: number; y: number; d: number } | null = null;
    for (let cy = cy0 - r; cy <= cy0 + r; cy++) for (let cx = cx0 - r; cx <= cx0 + r; cx++) {
      if (Math.max(Math.abs(cx - cx0), Math.abs(cy - cy0)) !== r) continue;
      const px = (cx + 0.5) * CELL, py = (cy + 0.5) * CELL;
      const lv = level ?? groundHeight(m, px, py);
      if (!canStand(m, px, py, lv, isStairs(m, px, py))) continue;
      const d = Math.hypot(px - x, py - y);
      if (!best || d < best.d) best = { x: px, y: py, d };
    }
    if (best) return { x: best.x, y: best.y };
  }
  return null;
}

/**
 * A* over the collision grid. Height changes only happen through stairs.
 * Returns smoothed waypoints in world units (excluding the start), or null if unreachable.
 */
export function findPath(m: WorldMap, sx: number, sy: number, level: number, tx: number, ty: number, maxNodes = 20000): { x: number; y: number }[] | null {
  const cw = m.cw;
  const s = Math.floor(sy / CELL) * cw + Math.floor(sx / CELL);
  const goal = nearestStandable(m, tx, ty);
  if (!goal) return null;
  const g = Math.floor(goal.y / CELL) * cw + Math.floor(goal.x / CELL);
  if (s === g) return [goal];
  const gx = g % cw, gy = (g / cw) | 0;
  const cost = new Map<number, number>([[s, 0]]);
  const from = new Map<number, number>();
  const open = new Heap();
  const hfun = (i: number) => { const dx = Math.abs((i % cw) - gx), dy = Math.abs(((i / cw) | 0) - gy); return dx + dy + (SQ2 - 2) * Math.min(dx, dy); };
  open.push(s, hfun(s));
  let seen = 0;
  while (open.size) {
    const cur = open.pop();
    if (cur === g) break;
    if (++seen > maxNodes) return null;
    const cx = cur % cw, cy = (cur / cw) | 0;
    for (const [dx, dy, c] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cw || ny >= m.ch) continue;
      const n = ny * cw + nx;
      if (!passable(m, n) || !linked(m, cur, n)) continue;
      if (dx && dy) {
        const a = cy * cw + nx, b = ny * cw + cx;
        if (!passable(m, a) || !passable(m, b) || !linked(m, cur, a) || !linked(m, cur, b)) continue;
      }
      const nc = cost.get(cur)! + c;
      if (nc < (cost.get(n) ?? Infinity)) { cost.set(n, nc); from.set(n, cur); open.push(n, nc + hfun(n)); }
    }
  }
  if (!from.has(g)) return null;
  const cells: number[] = [];
  for (let c = g; c !== s; c = from.get(c)!) cells.push(c);
  cells.reverse();
  const raw = cells.map((c) => ({ x: ((c % cw) + 0.5) * CELL, y: (((c / cw) | 0) + 0.5) * CELL }));
  raw[raw.length - 1] = goal;
  return smooth(m, { x: sx, y: sy }, raw, level);
}

/** String-pulling: drop waypoints that can be skipped in a straight walk. */
function smooth(m: WorldMap, start: { x: number; y: number }, pts: { x: number; y: number }[], level: number) {
  const out: { x: number; y: number }[] = [];
  let from = start, lv = level, i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !clearWalk(m, from.x, from.y, pts[j]!.x, pts[j]!.y, lv)) j--;
    const p = pts[j]!;
    out.push(p);
    if (!isStairs(m, p.x, p.y)) lv = groundHeight(m, p.x, p.y);
    from = p; i = j + 1;
  }
  return out;
}
