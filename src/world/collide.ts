import { CELL, type WorldMap } from './map';

/** Half size of a character's feet box, world units. Small enough to slip through one-cell gaps. */
export const FEET = { hw: 22, hh: 12 };

export interface Body { x: number; y: number; level: number }

const cell = (m: WorldMap, x: number, y: number) => {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  return cx < 0 || cy < 0 || cx >= m.cw || cy >= m.ch ? -1 : cy * m.cw + cx;
};

/** True when a character at this level may stand at (x, y). */
export function canStand(m: WorldMap, x: number, y: number, level: number, onStairs = isStairs(m, x, y)): boolean {
  const x0 = Math.floor((x - FEET.hw) / CELL), x1 = Math.floor((x + FEET.hw) / CELL);
  const y0 = Math.floor((y - FEET.hh) / CELL), y1 = Math.floor((y + FEET.hh) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (cx < 0 || cy < 0 || cx >= m.cw || cy >= m.ch) return false;
    const i = cy * m.cw + cx;
    if (m.blocked[i]) return false;
    // Changing height is only possible on stairs.
    if (!onStairs && !m.stairs[i] && m.cellH[i] !== level) return false;
  }
  return true;
}

export function isStairs(m: WorldMap, x: number, y: number) { const i = cell(m, x, y); return i >= 0 && m.stairs[i] === 1; }
export function groundHeight(m: WorldMap, x: number, y: number) { const i = cell(m, x, y); return i >= 0 ? m.cellH[i]! : 0; }

/** After moving: off the stairs, the character takes the height of the ground under them. */
export function settleLevel(m: WorldMap, b: Body) { if (!isStairs(m, b.x, b.y)) b.level = groundHeight(m, b.x, b.y); }

/**
 * Moves a body by (dx, dy) with sliding: each axis is tried on its own, and when a corner
 * blocks the way the body is nudged sideways around it, so doorways and gaps feel forgiving.
 * Returns the distance actually moved.
 */
export function moveBody(m: WorldMap, b: Body, dx: number, dy: number): number {
  const sx = b.x, sy = b.y;
  const step = (ax: number, ay: number) => {
    const len = Math.hypot(ax, ay);
    // Long moves are split so a fast frame can't tunnel through a thin wall.
    const n = Math.max(1, Math.ceil(len / (CELL / 4)));
    for (let i = 0; i < n; i++) {
      const nx = b.x + ax / n, ny = b.y + ay / n;
      // Standing on stairs, or stepping onto them, lets a character change height.
      const stairs = isStairs(m, b.x, b.y) || isStairs(m, nx, ny);
      if (canStand(m, nx, ny, b.level, stairs)) { b.x = nx; b.y = ny; settleLevel(m, b); continue; }
      // Slide around corners: try a small sideways nudge.
      const along = ax !== 0 ? 'y' : 'x';
      let ok = false;
      for (const k of [6, -6, 12, -12, 18, -18, 24, -24]) {
        const tx = along === 'x' ? nx + k : nx, ty = along === 'y' ? ny + k : ny;
        if (canStand(m, tx, ty, b.level, stairs || isStairs(m, tx, ty))) {
          const push = Math.min(Math.abs(k), Math.abs(ax + ay) / n) * Math.sign(k);
          const px = along === 'x' ? b.x + push : b.x, py = along === 'y' ? b.y + push : b.y;
          if (canStand(m, px, py, b.level, stairs || isStairs(m, px, py))) { b.x = px; b.y = py; settleLevel(m, b); ok = true; }
          break;
        }
      }
      if (!ok) return;
    }
  };
  step(dx, 0);
  step(0, dy);
  return Math.hypot(b.x - sx, b.y - sy);
}

/** Line of sight for a walking character between two points at a level. */
export function clearWalk(m: WorldMap, ax: number, ay: number, bx: number, by: number, level: number) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(d / 16));
  let lv = level, px = ax, py = ay;
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    if (!canStand(m, x, y, lv, isStairs(m, px, py) || isStairs(m, x, y))) return false;
    if (!isStairs(m, x, y)) lv = groundHeight(m, x, y);
    px = x; py = y;
  }
  return true;
}
