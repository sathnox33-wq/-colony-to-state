import type { PlayerState } from './protocol';

/**
 * Smooths remote players: renders them slightly in the past and blends between the two
 * snapshots around that time, so jittery or lost packets still look like smooth walking.
 */
export class Interpolator {
  private buf: { at: number; s: PlayerState }[] = [];
  constructor(public delayMs = 110, public maxExtrapolateMs = 200) {}

  push(s: PlayerState, receivedAt: number) {
    if (this.buf.length && s.seq <= this.buf[this.buf.length - 1]!.s.seq) return; // stale or duplicate
    this.buf.push({ at: receivedAt, s });
    if (this.buf.length > 30) this.buf.shift();
  }

  /** Teleport (e.g. the server corrected a position). */
  reset(s: PlayerState, at: number) { this.buf = [{ at, s }]; }

  sample(now: number): PlayerState | null {
    const b = this.buf;
    if (!b.length) return null;
    const t = now - this.delayMs;
    if (t <= b[0]!.at) return b[0]!.s;
    for (let i = b.length - 1; i > 0; i--) {
      const a = b[i - 1]!, c = b[i]!;
      if (t >= a.at && t <= c.at) {
        const k = (t - a.at) / Math.max(1, c.at - a.at);
        return { ...c.s, x: a.s.x + (c.s.x - a.s.x) * k, y: a.s.y + (c.s.y - a.s.y) * k, anim: k < 0.5 ? a.s.anim : c.s.anim };
      }
    }
    const last = b[b.length - 1]!, prev = b[b.length - 2];
    if (!prev) return last.s;
    const over = Math.min(t - last.at, this.maxExtrapolateMs);
    const dt = Math.max(1, last.at - prev.at);
    return { ...last.s, x: last.s.x + ((last.s.x - prev.s.x) / dt) * over, y: last.s.y + ((last.s.y - prev.s.y) / dt) * over };
  }
}
