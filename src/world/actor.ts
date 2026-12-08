import { Container, Graphics, Text } from 'pixi.js';
import { RigView } from '@/rig/pixiRig';
import { Animator } from '@/rig/anim';
import { solveRig } from '@/rig/solve';
import type { Dir, RigDef } from '@/rig/types';
import type { AssetStore } from '@/assets/store';
import type { NpcDef } from './map';

export type Look = NpcDef['look'];

const labelStyle = { fontFamily: 'Nunito', fontWeight: '900' as const, fontSize: 26, fill: 0xffffff, stroke: { color: 0x2a1608, width: 6 } };
const bubbleStyle = { fontFamily: 'Nunito', fontWeight: '900' as const, fontSize: 28, fill: 0x2a1608, align: 'center' as const, wordWrap: true, wordWrapWidth: 420 };

/** A character in the world: the player, a townsperson or another player. */
export class Actor {
  readonly view: RigView;
  readonly anim = new Animator('front');
  readonly label: Text | null;
  readonly bubble = new Container();
  private bubbleText: Text;
  private bubbleBg = new Graphics();
  bubbleT = 0;
  readonly ring: Graphics | null;
  x = 0; y = 0; level = 0;
  dir: Dir = 'front'; flip = false;
  vx = 0; vy = 0;
  path: { x: number; y: number }[] = [];
  moving = false;
  hidden = false;

  constructor(readonly id: string, public name: string, public look: Look, private rig: RigDef, assets: AssetStore, opts: { label?: boolean; ring?: number } = {}) {
    this.view = new RigView(assets);
    this.view.tints = { skin: look.skin, hair: look.hair, eyes: 0x2b2233 };
    this.label = opts.label ? new Text({ text: name, style: labelStyle }) : null;
    this.label?.anchor.set(0.5, 1);
    this.bubbleText = new Text({ text: '', style: bubbleStyle });
    this.bubbleText.anchor.set(0.5, 1);
    this.bubble.addChild(this.bubbleBg, this.bubbleText);
    this.bubble.visible = false;
    this.ring = opts.ring !== undefined ? new Graphics().ellipse(0, 0, 44, 13).stroke({ color: opts.ring, width: 6, alpha: 0.9 }) : null;
  }

  say(text: string, seconds = 3.2) {
    this.bubbleText.text = text;
    const w = this.bubbleText.width + 36, h = this.bubbleText.height + 22;
    this.bubbleBg.clear().roundRect(-w / 2, -h - 6, w, h, 18).fill(0xfff4dc).stroke({ color: 0x2a1608, width: 5 }).poly([-14, -8, 14, -8, 0, 12]).fill(0xfff4dc);
    this.bubbleText.position.set(0, -16);
    this.bubbleT = seconds;
  }

  setRig(rig: RigDef) { this.rig = rig; }

  /** Turns to face a point. */
  face(x: number, y: number) {
    const dx = x - this.x, dy = y - this.y;
    if (Math.abs(dx) > Math.abs(dy) * 0.9) { this.dir = 'side'; this.flip = dx < 0; } else this.dir = dy > 0 ? 'front' : 'back';
  }

  /** Updates facing from a movement vector. */
  faceMove(vx: number, vy: number) {
    if (Math.hypot(vx, vy) < 1e-3) return;
    if (Math.abs(vx) > Math.abs(vy) * 1.1) { this.dir = 'side'; this.flip = vx < 0; } else if (Math.abs(vy) > Math.abs(vx) * 0.9) this.dir = vy > 0 ? 'front' : 'back';
  }

  /** Poses and positions the character. `moved` is the distance walked this frame. */
  render(dt: number, moved: number, animName?: string) {
    this.anim.dir = this.dir;
    const base = animName ?? (moved > 0.2 ? 'walk' : 'idle');
    if (!this.anim.busy) this.anim.setBase(base === 'walk' || base === 'run' ? base : 'idle');
    const pose = this.anim.update(dt, moved / this.rig.proportions.scale);
    const L = this.look;
    const equipment: Record<string, string> = {};
    if (L.hat) equipment.hat = L.hat;
    if (L.body) equipment.body = L.body;
    if (L.main) equipment.main = L.main;
    if (L.off) equipment.off = L.off;
    if (L.back) equipment.back = L.back;
    const style = L.hairStyle ?? 'short';
    const override = { hair_front: `char.hair.${style}.front`, hair_back: `char.hair.${style}.back` };
    this.view.render(solveRig(this.rig, { dir: this.dir, flip: this.flip, pose, equipment, override, hide: L.hat ? ['hair_front'] : [] }));
    this.view.root.position.set(this.x, this.y);
    this.view.root.zIndex = this.y;
    this.view.root.visible = !this.hidden;
    if (this.ring) { this.ring.position.set(this.x, this.y); this.ring.visible = !this.hidden; }
    const top = this.y - this.rig.targetHeight * 1.2 - 24;
    if (this.label) { this.label.position.set(this.x, top); this.label.visible = !this.hidden; }
    this.bubbleT -= dt;
    this.bubble.visible = this.bubbleT > 0 && !this.hidden;
    this.bubble.position.set(this.x, top - (this.label ? 34 : 0));
  }

  destroy() { this.view.destroy(); this.label?.destroy(); this.bubble.destroy({ children: true }); this.ring?.destroy(); }
}
