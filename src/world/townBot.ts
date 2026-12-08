import { mulberry32, pick, type Rng } from '@/core/rng';
import type { NetClient } from '@/net/client';
import { makeName } from '@/net/names';
import { EMOTES, PHRASES } from '@/net/quickchat';
import type { PlayerInfo } from '@/net/protocol';
import type { Dir } from '@/rig/types';
import type { WorldMap } from './map';
import { findPath, nearestStandable } from './path';
import { moveBody, groundHeight } from './collide';
import { WALK_SPEED } from './game';

const COLORS = ['#D9782D', '#6EC1E4', '#9b4dea', '#c8323a', '#4FB548'];

/**
 * A simulated friend who walks around town over the real multiplayer protocol, using the
 * same collision and pathfinding as players. For testing and quiet practice only.
 */
export class TownBot {
  readonly info: PlayerInfo;
  x: number; y: number; level = 0;
  dir: Dir = 'front'; flip = false; anim = 'idle';
  private path: { x: number; y: number }[] = [];
  private wait = 0;
  private rng: Rng;
  /** Where the bot likes to go: doors, boards, landmarks, NPC homes. */
  private spots: { x: number; y: number }[];
  follow: (() => { x: number; y: number } | null) | null = null;

  constructor(readonly net: NetClient, private map: WorldMap, seed: number) {
    this.rng = mulberry32(seed);
    this.info = { id: '', name: makeName(this.rng), color: pick(this.rng, COLORS) };
    this.spots = map.interactables.filter((i) => !i.onceFlag && i.kind !== 'exit').map((i) => ({ x: i.x, y: i.y + 60 }));
    const s = nearestStandable(map, map.spawn.x + (this.rng() - 0.5) * 300, map.spawn.y + (this.rng() - 0.5) * 200) ?? map.spawn;
    this.x = s.x; this.y = s.y; this.level = groundHeight(map, s.x, s.y);
  }

  update(dt: number) {
    if (!this.net.lobby) return;
    let moved = 0;
    if (this.path.length) {
      const wp = this.path[0]!;
      const dx = wp.x - this.x, dy = wp.y - this.y, d = Math.hypot(dx, dy);
      if (d < 12) this.path.shift();
      else {
        const sp = Math.min(d, WALK_SPEED * 0.85 * dt);
        moved = moveBody(this.map, this, (dx / d) * sp, (dy / d) * sp);
        if (Math.abs(dx) > Math.abs(dy) * 1.1) { this.dir = 'side'; this.flip = dx < 0; } else this.dir = dy > 0 ? 'front' : 'back';
        if (moved < sp * 0.2) this.path = [];
      }
    } else if ((this.wait -= dt) <= 0) {
      const lead = this.follow?.();
      const goal = lead && this.rng() < 0.6 ? { x: lead.x + (this.rng() - 0.5) * 260, y: lead.y + 80 + this.rng() * 120 } : pick(this.rng, this.spots);
      this.path = findPath(this.map, this.x, this.y, this.level, goal.x, goal.y, 12000) ?? [];
      this.wait = 1 + this.rng() * 3;
      const r = this.rng();
      if (r < 0.12) this.net.chat(pick(this.rng, PHRASES).id);
      else if (r < 0.25) this.net.emote(pick(this.rng, EMOTES));
    }
    this.anim = moved > 0.2 ? 'walk' : 'idle';
    this.net.tick({ x: this.x, y: this.y, dir: this.dir, flip: this.flip, anim: this.anim, map: this.map.id });
  }
}
