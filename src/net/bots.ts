import { mulberry32, pick, type Rng } from '@/core/rng';
import type { NetClient } from './client';
import { makeName } from './names';
import { EMOTES, PHRASES } from './quickchat';
import type { PlayerInfo } from './protocol';
import type { Dir } from '@/rig/types';

const COLORS = ['#D9782D', '#6EC1E4', '#9b4dea', '#c8323a', '#4FB548', '#F2C14E'];

/**
 * A simulated player for testing: joins a lobby over a real transport, wanders between
 * points of interest, and now and then uses quick chat or an emote. Bots are only for
 * testing and quiet practice; they never appear in competitive results.
 */
export class Bot {
  readonly info: PlayerInfo;
  x: number; y: number;
  private target: { x: number; y: number };
  private wait = 0;
  private rng: Rng;
  dir: Dir = 'front';
  flip = false;
  anim = 'idle';

  constructor(readonly net: NetClient, seed: number, private bounds = { w: 1600, h: 1000 }, public speed = 220) {
    this.rng = mulberry32(seed);
    this.info = { id: '', name: makeName(this.rng), color: pick(this.rng, COLORS) };
    this.x = this.rng() * bounds.w; this.y = this.rng() * bounds.h;
    this.target = { x: this.x, y: this.y };
  }

  update(dt: number) {
    if (!this.net.lobby) return;
    if (this.wait > 0) {
      this.wait -= dt;
      this.anim = 'idle';
    } else {
      const dx = this.target.x - this.x, dy = this.target.y - this.y, d = Math.hypot(dx, dy);
      if (d < 8) {
        this.wait = 0.5 + this.rng() * 2.5;
        this.target = { x: 80 + this.rng() * (this.bounds.w - 160), y: 80 + this.rng() * (this.bounds.h - 160) };
        const r = this.rng();
        if (r < 0.15) this.net.chat(pick(this.rng, PHRASES).id);
        else if (r < 0.35) this.net.emote(pick(this.rng, EMOTES));
      } else {
        const step = Math.min(d, this.speed * dt);
        this.x += (dx / d) * step; this.y += (dy / d) * step;
        this.anim = 'walk';
        if (Math.abs(dx) > Math.abs(dy)) { this.dir = 'side'; this.flip = dx < 0; }
        else this.dir = dy > 0 ? 'front' : 'back';
      }
    }
    this.net.tick({ x: this.x, y: this.y, dir: this.dir, flip: this.flip, anim: this.anim });
  }
}
