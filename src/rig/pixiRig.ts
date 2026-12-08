import { Container, Graphics, Matrix, Sprite } from 'pixi.js';
import type { AssetStore } from '@/assets/store';
import type { DrawItem } from './solve';

export interface RigTints { skin: number; hair: number; eyes: number }

/** Draws a solved rig with Pixi. One sprite per draw item, reused every frame. */
export class RigView {
  readonly root = new Container();
  private body = new Container();
  private shadow = new Graphics();
  private debug = new Graphics();
  private sprites = new Map<string, Sprite>();
  tints: RigTints = { skin: 0xf2c9a0, hair: 0x6b3f1e, eyes: 0x2b2233 };
  showPivots = false;

  constructor(private store: AssetStore) {
    this.body.sortableChildren = true;
    this.shadow.ellipse(0, 0, 54, 14).fill({ color: 0x1e2a10, alpha: 0.22 });
    this.root.addChild(this.shadow, this.body, this.debug);
  }

  render(items: DrawItem[], shadowScale = 1) {
    const used = new Set<string>();
    this.debug.clear();
    items.forEach((d, i) => {
      used.add(d.key);
      let s = this.sprites.get(d.key);
      if (!s) { s = new Sprite(); this.sprites.set(d.key, s); this.body.addChild(s); }
      s.texture = this.store.texture(d.asset);
      s.anchor.set(d.pivot.x, d.pivot.y);
      const r = this.store.sizeRatio(d.asset);
      const [a, b, c, dd, tx, ty] = d.m;
      s.setFromMatrix(new Matrix(a * r, b * r, c * r, dd * r, tx, ty));
      s.zIndex = i;
      s.tint = d.tint === 'skin' ? this.tints.skin : d.tint === 'hair' ? this.tints.hair : d.tint === 'eyes' ? this.tints.eyes : 0xffffff;
      if (this.showPivots) this.debug.circle(tx, ty, 4).fill({ color: d.kind === 'attach' ? 0xc8323a : 0xffffff }).stroke({ color: 0x2b2233, width: 2 });
    });
    for (const [k, s] of this.sprites) if (!used.has(k)) { s.destroy(); this.sprites.delete(k); }
    this.shadow.scale.set(shadowScale);
  }

  destroy() { this.root.destroy({ children: true }); this.sprites.clear(); }
}
