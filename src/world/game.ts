import { Application, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { Emitter } from '@/core/events';
import { clamp, damp } from '@/core/math';
import { mulberry32 } from '@/core/rng';
import type { AssetStore } from '@/assets/store';
import type { RigDef } from '@/rig/types';
import { WORLD_ASSET, type WorldAsset } from './catalog';
import { drawBlockout, hex, type BlockoutParts } from './blockout';
import { TILE as T, type Interactable, type NpcDef, type WorldMap, type WorldObject, type Zone } from './map';
import { moveBody, settleLevel, groundHeight } from './collide';
import { findPath, nearestStandable } from './path';
import { buildGround, type GroundLayer } from './render/ground';
import { Actor, type Look } from './actor';
import { DayClock, ambientTint } from './daynight';

export const WALK_SPEED = 470;
const RUN_SPEED = 700;
const NPC_SPEED = 170;

/** Lets the world read and set one-time flags (pages found, chests opened) in the save. */
export interface WorldFlags { has(flag: string): boolean }

export interface RemotePlayer { id: string; name: string; color: string; x: number; y: number; dir: 'front' | 'back' | 'side'; flip: boolean; anim: string; map?: string }

type Events = {
  zone: Zone;
  prompt: { verb: string; title: string } | null;
  interact: Interactable;
  talk: { npc: NpcDef; actor: Actor };
  discover: Interactable;
  map: WorldMap;
  fade: boolean;
};

interface ObjView {
  o: WorldObject; a?: WorldAsset; node: Container; parts?: BlockoutParts; bounds: Rectangle;
  lights: Sprite[]; alpha: number; phase: number; tall: boolean; smokeT: number;
}

interface NpcRun { def: NpcDef; actor: Actor; home: { x: number; y: number }; wait: number; talking: boolean; routeI: number; stuck: number; lastX: number; lastY: number }

interface Particle { s: Sprite; vx: number; vy: number; life: number; max: number; grow: number; add?: boolean }

const isTouch = () => matchMedia('(pointer: coarse)').matches;

function glowTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return Texture.from(c);
}
function dotTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
  return Texture.from(c);
}

const PLAQUES: Record<string, string> = { tavern: 'Salt & Pine', statehouse: 'Statehouse', general_store: 'General Store', print_shop: 'Print Shop', harbor_house: 'Harbor House', smithy: 'Smithy', livery: 'Livery', warehouse: 'Warehouse' };

/**
 * The world runtime: draws a map, moves the player with collision, runs townsfolk,
 * interactions, the camera, day and night, and ambient life. The DOM interface
 * (dialogue, HUD, party) listens to its events.
 */
export class WorldGame extends Emitter<Events> {
  readonly world = new Container();
  private groundBase = new Container();
  private entities = new Container();
  private fxTop = new Container();
  private top = new Container();
  private lights = new Container();
  private overlay = new Graphics();
  private fade = new Graphics();
  private joyG = new Graphics();
  private shimmer = new Graphics();
  private beam = new Graphics();
  private promptBox = new Container();
  private promptText: Text;
  private promptBg = new Graphics();
  private glowTex = glowTexture();
  private dotTex = dotTexture();

  map!: WorldMap;
  private ground: GroundLayer | null = null;
  private objs: ObjView[] = [];
  private npcs: NpcRun[] = [];
  readonly player: Actor;
  private remotes = new Map<string, Actor>();
  private particles: Particle[] = [];
  private fireflies: Sprite[] = [];
  private gulls: { g: Graphics; cx: number; cy: number; r: number; a: number; s: number }[] = [];
  private lampLit = new Set<string>();

  readonly clock = new DayClock(16, 8.5);
  cam = { x: 0, y: 0, zoom: 0.6 };
  userZoom = 1;
  reducedMotion = false;
  showCollision = false;
  frozen = false;
  private collisionG = new Graphics();

  // input
  readonly keys = new Set<string>();
  private joy = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0, t0: 0, moved: false };
  private pinch = new Map<number, { x: number; y: number }>();
  private pinchD = 0;
  private pending: { kind: 'interact'; i: Interactable } | { kind: 'npc'; n: NpcRun } | null = null;
  private target: Interactable | NpcRun | null = null;
  private zone: Zone | null = null;
  private time = 0;
  private exitCooldown = 0;
  private stuckT = 0;
  private rng = mulberry32(42);
  private disposers: (() => void)[] = [];
  running = false;

  constructor(readonly app: Application, readonly assets: AssetStore, readonly maps: Record<string, () => WorldMap>, private rig: RigDef, private flags: WorldFlags, look: Look) {
    super();
    this.player = new Actor('me', 'You', look, rig, assets, { ring: 0xf2c14e });
    this.entities.sortableChildren = true;
    this.world.addChild(this.groundBase, this.shimmer, this.entities, this.fxTop, this.collisionG, this.top);
    this.lights.blendMode = 'add';
    this.overlay.blendMode = 'multiply';
    this.app.stage.addChild(this.world, this.overlay, this.lights, this.joyG, this.fade);
    this.promptText = new Text({ text: '', style: { fontFamily: 'Nunito', fontWeight: '900', fontSize: 30, fill: 0x2a1608 } });
    this.promptText.anchor.set(0.5);
    this.promptBox.addChild(this.promptBg, this.promptText);
    this.promptBox.visible = false;
    this.top.addChild(this.promptBox);
    this.lights.addChild(this.beam);
    for (let i = 0; i < 26; i++) { const s = new Sprite(this.glowTex); s.anchor.set(0.5); s.scale.set(0.12); s.tint = 0xd8ff7a; s.visible = false; this.lights.addChild(s); this.fireflies.push(s); }
    this.bindInput();
    const onAsset = (id: string) => { if (id.startsWith('env.')) this.rebuildGround(); else if (this.objs.some((v) => v.o.asset === id)) this.load(this.map.id, { x: this.player.x, y: this.player.y }); };
    const off = this.assets.on('change', onAsset);
    this.disposers.push(() => { if (typeof off === 'function') off(); });
  }

  // ---------------------------------------------------------------- loading

  load(mapId: string, at?: { x: number; y: number; face?: 'front' | 'back' | 'side' }) {
    const make = this.maps[mapId];
    if (!make) throw new Error(`No map ${mapId}`);
    for (const v of this.objs) v.node.destroy({ children: true });
    for (const v of this.objs) for (const l of v.lights) l.destroy();
    for (const n of this.npcs) n.actor.destroy();
    for (const a of this.remotes.values()) a.destroy();
    for (const p of this.particles) p.s.destroy();
    for (const g of this.gulls) g.g.destroy();
    this.remotes.clear(); this.particles = []; this.gulls = []; this.objs = []; this.npcs = [];
    this.groundBase.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.entities.removeChildren();
    this.map = make();
    this.rebuildGround();

    for (const o of this.map.objects) this.objs.push(this.makeObj(o));
    const p = at ?? this.map.spawn;
    const spot = nearestStandable(this.map, p.x, p.y) ?? p;
    Object.assign(this.player, { x: spot.x, y: spot.y, vx: 0, vy: 0, path: [] });
    this.player.level = groundHeight(this.map, spot.x, spot.y);
    if (at?.face) this.player.dir = at.face;
    this.entities.addChild(this.player.ring!, this.player.view.root);
    this.top.addChild(this.player.bubble);

    for (const def of this.map.npcs) {
      const a = new Actor(def.id, def.name, def.look, this.rig, this.assets, { label: false });
      const s = nearestStandable(this.map, def.x, def.y) ?? def;
      a.x = s.x; a.y = s.y; a.level = groundHeight(this.map, s.x, s.y);
      this.entities.addChild(a.view.root);
      this.top.addChild(a.bubble);
      this.npcs.push({ def, actor: a, home: { x: s.x, y: s.y }, wait: this.rng() * 3, talking: false, routeI: 0, stuck: 0, lastX: s.x, lastY: s.y });
    }
    if (!this.map.indoor) for (let i = 0; i < 6; i++) {
      const g = new Graphics();
      g.moveTo(-26, -6).quadraticCurveTo(-12, -20, 0, 0).quadraticCurveTo(12, -20, 26, -6).stroke({ color: 0xffffff, width: 7, cap: 'round' });
      this.fxTop.addChild(g);
      this.gulls.push({ g, cx: (24 + this.rng() * 22) * T, cy: (33 + this.rng() * 8) * T, r: 300 + this.rng() * 500, a: this.rng() * 6.28, s: (0.25 + this.rng() * 0.25) * (this.rng() < 0.5 ? -1 : 1) });
    }
    this.cam.x = this.player.x; this.cam.y = this.player.y;
    this.zone = null;
    this.pending = null;
    this.exitCooldown = 0.6;
    this.emit('map', this.map);
  }

  private rebuildGround() {
    if (!this.map) return;
    for (const g of this.ground?.tall ?? []) g.destroy();
    this.groundBase.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.ground = buildGround(this.map, this.assets);
    this.groundBase.addChild(this.ground.base);
    for (const g of this.ground.tall) this.entities.addChild(g);
  }

  private makeObj(o: WorldObject): ObjView {
    const a = WORLD_ASSET.get(o.asset);
    const node = new Container();
    let parts: BlockoutParts | undefined;
    const w = a?.w ?? 128, h = a?.h ?? 128;
    if (a && !this.assets.artReady(o.asset)) {
      parts = drawBlockout(a);
      node.addChild(parts.root);
      if (this.assets.hasArt(o.asset)) this.assets.texture(o.asset);
    } else {
      const s = new Sprite(this.assets.texture(o.asset));
      const e = this.assets.entry(o.asset);
      s.anchor.set(e?.anchor?.x ?? 0.5, e?.anchor?.y ?? 1);
      const k = this.assets.sizeRatio(o.asset);
      s.scale.set(k);
      node.addChild(s);
    }
    if (o.flip) node.scale.x = -1;
    node.position.set(o.x, o.y);
    node.zIndex = a?.flat ? -1e6 + o.y : o.y;
    const name = PLAQUES[o.id];
    if (name && o.asset.startsWith('bldg.')) {
      const t = new Text({ text: name, style: { fontFamily: 'Lilita One', fontSize: 34, fill: 0xfff4dc, stroke: { color: 0x2a1608, width: 6 } } });
      t.anchor.set(0.5);
      const plate = new Graphics().roundRect(-t.width / 2 - 18, -26, t.width + 36, 52, 10).fill(0x6b4a2e).stroke({ color: 0x2a1608, width: 5 });
      const c = new Container(); c.addChild(plate, t); c.position.set(0, -h * 0.5 + 40);
      if (o.flip) c.scale.x = -1;
      node.addChild(c);
    }
    this.entities.addChild(node);
    const lights: Sprite[] = [];
    if (a?.light) {
      const s = new Sprite(this.glowTex);
      s.anchor.set(0.5);
      s.scale.set((a.light.r * 2) / 256);
      s.tint = a.light.color ?? 0xffd890;
      s.position.set(o.x + (a.light.dx ?? 0), o.y - a.light.dy);
      s.alpha = 0;
      this.lights.addChild(s);
      lights.push(s);
    }
    const ax = a?.ax ?? 0.5, ay = a?.ay ?? 1;
    return { o, a, node, parts, bounds: new Rectangle(o.x - w * ax - 40, o.y - h * ay - 40, w + 80, h + 80), lights, alpha: 1, phase: this.rng() * 6.28, tall: !!a?.tall || (a?.h ?? 0) >= 200, smokeT: this.rng() };
  }

  // ---------------------------------------------------------------- input

  private bindInput() {
    const c = this.app.canvas;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      const moveKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
      if (moveKeys.includes(k)) {
        if (this.frozen && k !== 'shift') return;
        e.preventDefault();
        if (e.type === 'keydown') { this.keys.add(k); this.player.path = []; this.pending = null; } else this.keys.delete(k);
      }
      if (e.type === 'keydown' && !e.repeat && (k === 'e' || k === ' ' || k === 'enter') && !this.frozen) { e.preventDefault(); this.interact(); }
    };
    const blur = () => this.keys.clear();
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('blur', blur);
    const down = (e: PointerEvent) => {
      if (this.frozen) return;
      this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch.size === 2) { const [a, b] = [...this.pinch.values()]; this.pinchD = Math.hypot(a!.x - b!.x, a!.y - b!.y); this.joy.active = false; return; }
      if (e.pointerType === 'mouse') { if (e.button === 0) this.tapAt(e.clientX, e.clientY); return; }
      Object.assign(this.joy, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, t0: performance.now(), moved: false });
      c.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (this.pinch.has(e.pointerId)) this.pinch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch.size === 2) {
        const [a, b] = [...this.pinch.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinchD > 0) this.userZoom = clamp(this.userZoom * (d / this.pinchD), 0.7, 1.6);
        this.pinchD = d;
        return;
      }
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      this.joy.dx = e.clientX - this.joy.ox; this.joy.dy = e.clientY - this.joy.oy;
      if (Math.hypot(this.joy.dx, this.joy.dy) > 14) { this.joy.moved = true; this.player.path = []; this.pending = null; }
      // Keep the stick under the thumb: the base follows when dragged far.
      const L = Math.hypot(this.joy.dx, this.joy.dy);
      if (L > 90) { this.joy.ox += (this.joy.dx / L) * (L - 90); this.joy.oy += (this.joy.dy / L) * (L - 90); this.joy.dx = e.clientX - this.joy.ox; this.joy.dy = e.clientY - this.joy.oy; }
    };
    const up = (e: PointerEvent) => {
      this.pinch.delete(e.pointerId);
      if (this.pinch.size < 2) this.pinchD = 0;
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      if (!this.joy.moved && performance.now() - this.joy.t0 < 300) this.tapAt(e.clientX, e.clientY);
      this.joy.active = false; this.joy.dx = this.joy.dy = 0;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); this.userZoom = clamp(this.userZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.7, 1.6); };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wheel, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    this.disposers.push(() => {
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('blur', blur);
    });
  }

  toWorld(cx: number, cy: number) {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: (cx - r.left - this.world.x) / this.world.scale.x, y: (cy - r.top - this.world.y) / this.world.scale.y };
  }

  /** A tap or click: walk to the spot, or to whatever was tapped and use it. */
  tapAt(cx: number, cy: number) {
    const p = this.toWorld(cx, cy);
    const npc = this.npcs.find((n) => !n.actor.hidden && Math.abs(p.x - n.actor.x) < 80 && p.y < n.actor.y + 30 && p.y > n.actor.y - 260);
    let goal: { x: number; y: number } = p;
    this.pending = null;
    if (npc) { this.pending = { kind: 'npc', n: npc }; goal = { x: npc.actor.x, y: npc.actor.y + 60 }; }
    else {
      const it = this.usable().filter((i) => Math.hypot(i.x - p.x, i.y - p.y) < 150).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
        ?? this.doorFor(p);
      if (it) { this.pending = { kind: 'interact', i: it }; goal = { x: it.x, y: it.y + 30 }; }
    }
    const path = findPath(this.map, this.player.x, this.player.y, this.player.level, goal.x, goal.y);
    this.player.path = path ?? [];
    this.stuckT = 0;
    if (!path && !this.pending) this.player.say('...', 0.8);
    this.marker = { x: (path?.[path.length - 1] ?? goal).x, y: (path?.[path.length - 1] ?? goal).y, t: 0.7 };
  }
  private marker: { x: number; y: number; t: number } | null = null;

  /** Tapping a building walks to its door. */
  private doorFor(p: { x: number; y: number }): Interactable | undefined {
    const b = this.objs.find((v) => v.o.asset.startsWith('bldg.') && v.bounds.contains(p.x, p.y) && p.y < v.o.y);
    if (!b) return undefined;
    return this.map.interactables.find((i) => (i.kind === 'door' || i.kind === 'locked') && Math.abs(i.x - b.o.x) < 140 && Math.abs(i.y - b.o.y) < 120);
  }

  private usable() { return this.map.interactables.filter((i) => !i.auto && !(i.onceFlag && this.flags.has(i.onceFlag))); }

  /** Uses whatever is in front of the player (button, E or Space). */
  interact() {
    const t = this.target;
    if (!t) return;
    this.player.path = [];
    if ('def' in t) { this.startTalk(t); return; }
    this.use(t);
  }

  private startTalk(n: NpcRun) {
    n.talking = true;
    n.actor.path = [];
    n.actor.face(this.player.x, this.player.y);
    this.player.face(n.actor.x, n.actor.y);
    this.emit('talk', { npc: n.def, actor: n.actor });
  }

  endTalk() { for (const n of this.npcs) n.talking = false; }

  private use(i: Interactable) {
    if ((i.kind === 'door' || i.kind === 'exit') && i.to) { this.travel(i.to.map, i.to); return; }
    this.player.face(i.x, i.y - 40);
    this.emit('interact', i);
  }

  /** Changes map with a short fade. */
  travel(mapId: string, at: { x: number; y: number; face?: 'front' | 'back' | 'side' }) {
    if (this.fadeState) return;
    this.fadeState = { t: 0, dir: 1, then: () => this.load(mapId, at) };
    this.emit('fade', true);
  }
  private fadeState: { t: number; dir: 1 | -1; then?: () => void } | null = null;

  // ---------------------------------------------------------------- party

  syncRemotes(list: RemotePlayer[], dt: number) {
    const seen = new Set<string>();
    for (const r of list) {
      if ((r.map ?? 'port-liberty') !== this.map.id) continue;
      seen.add(r.id);
      let a = this.remotes.get(r.id);
      if (!a) {
        a = new Actor(r.id, r.name, { skin: 0xf2c9a0, hair: 0x6b3f1e, hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat' }, this.rig, this.assets, { label: true, ring: hex(r.color) });
        a.x = r.x; a.y = r.y;
        this.entities.addChild(a.ring!, a.view.root); this.top.addChild(a.label!, a.bubble);
        this.remotes.set(r.id, a);
      }
      const d = Math.hypot(r.x - a.x, r.y - a.y);
      Object.assign(a, { x: r.x, y: r.y, dir: r.dir, flip: r.flip });
      a.render(dt, d, r.anim);
    }
    for (const [id, a] of this.remotes) if (!seen.has(id)) { a.destroy(); this.remotes.delete(id); }
  }

  remote(id: string) { return this.remotes.get(id); }

  // ---------------------------------------------------------------- frame

  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.clock.update(dt);
    if (!this.map) return;
    this.exitCooldown -= dt;
    this.updateFade(dt);
    this.updatePlayer(dt);
    this.updateNpcs(dt);
    this.updateTargets();
    this.updateCamera(dt);
    this.updateObjects(dt);
    this.updateLighting(dt);
    this.updateAmbient(dt);
    this.drawJoystick();
    if (this.showCollision) this.drawCollision(); else this.collisionG.clear();
  }

  private updateFade(dt: number) {
    const f = this.fadeState;
    const W = this.app.screen.width, H = this.app.screen.height;
    this.fade.clear();
    if (!f) return;
    f.t += dt / (this.reducedMotion ? 0.12 : 0.28);
    const k = f.dir === 1 ? Math.min(1, f.t) : Math.max(0, 1 - f.t);
    this.fade.rect(0, 0, W, H).fill({ color: 0x140c06, alpha: k });
    if (f.t >= 1) {
      if (f.dir === 1) { f.then?.(); this.fadeState = { t: 0, dir: -1 }; }
      else { this.fadeState = null; this.emit('fade', false); }
    }
  }

  private inputVector() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    let l = Math.hypot(x, y);
    if (l > 0) { x /= l; y /= l; }
    if (this.joy.active && this.joy.moved) {
      l = Math.hypot(this.joy.dx, this.joy.dy);
      if (l > 12) { const m = Math.min(1, (l - 12) / 60); x = (this.joy.dx / l) * m; y = (this.joy.dy / l) * m; }
    }
    return { x, y };
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    let { x: ix, y: iy } = this.frozen || this.fadeState ? { x: 0, y: 0 } : this.inputVector();
    const run = this.keys.has('shift');
    let speed = run ? RUN_SPEED : WALK_SPEED;
    if (ix === 0 && iy === 0 && p.path.length && !this.frozen) {
      const wp = p.path[0]!;
      const dx = wp.x - p.x, dy = wp.y - p.y, d = Math.hypot(dx, dy);
      if (d < 14) p.path.shift();
      else { ix = dx / d; iy = dy / d; speed = WALK_SPEED * Math.min(1, d / 40 + 0.4); }
    }
    const tvx = ix * speed, tvy = iy * speed;
    const k = ix || iy ? 16 : 22;
    p.vx = damp(p.vx, tvx, k, dt); p.vy = damp(p.vy, tvy, k, dt);
    if (Math.abs(p.vx) < 2 && Math.abs(p.vy) < 2 && !ix && !iy) { p.vx = 0; p.vy = 0; }
    const want = Math.hypot(p.vx, p.vy) * dt;
    const moved = moveBody(this.map, p, p.vx * dt, p.vy * dt);
    if (p.path.length && want > 1 && moved < want * 0.25) {
      this.stuckT += dt;
      if (this.stuckT > 0.5) {
        this.stuckT = 0;
        const last = p.path[p.path.length - 1]!;
        p.path = findPath(this.map, p.x, p.y, p.level, last.x, last.y) ?? [];
      }
    } else this.stuckT = 0;
    settleLevel(this.map, p);
    if (ix || iy) p.faceMove(ix, iy);
    p.render(dt, moved, moved > 0.2 ? (run && !p.path.length ? 'run' : 'walk') : 'idle');

    // Arrived next to something the player tapped: use it.
    const pend = this.pending;
    if (pend) {
      const tx = pend.kind === 'npc' ? pend.n.actor.x : pend.i.x, ty = pend.kind === 'npc' ? pend.n.actor.y : pend.i.y;
      const r = pend.kind === 'npc' ? 190 : pend.i.r;
      if (Math.hypot(tx - p.x, ty - p.y) < r) { this.pending = null; p.path = []; p.vx = p.vy = 0; if (pend.kind === 'npc') this.startTalk(pend.n); else this.use(pend.i); }
      else if (!p.path.length) this.pending = null;
    }

    // Walking into an exit or near a landmark triggers it without a button.
    if (this.exitCooldown <= 0 && !this.fadeState) for (const i of this.map.interactables) {
      if (!i.auto) continue;
      const d = Math.hypot(i.x - p.x, i.y - p.y);
      if (d > i.r) continue;
      if (i.kind === 'exit' && p.vy > 20) this.use(i);
      if (i.kind === 'landmark' && !this.flags.has(`discover.${i.id}`)) this.emit('discover', i);
    }

    // Which zone are we in?
    const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
    const z = this.map.zones.find((z) => tx >= z.x0 && tx <= z.x1 && ty >= z.y0 && ty <= z.y1) ?? null;
    if (z && z !== this.zone) { this.zone = z; this.emit('zone', z); }
  }

  private updateNpcs(dt: number) {
    const hour = this.clock.hour;
    const p = this.player;
    for (const n of this.npcs) {
      const a = n.actor, d = n.def;
      const out = !d.hours || (hour >= d.hours[0] && hour < d.hours[1]);
      a.hidden = !out;
      if (!out) { a.render(dt, 0); continue; }
      let moved = 0;
      const near = Math.hypot(p.x - a.x, p.y - a.y);
      if (n.talking) { a.path = []; a.face(p.x, p.y); }
      else if (near < 210 && Math.hypot(p.vx, p.vy) < 30 && !d.route) { a.path = []; a.face(p.x, p.y); n.wait = Math.max(n.wait, 0.8); }
      else if (a.path.length) {
        const wp = a.path[0]!;
        const dx = wp.x - a.x, dy = wp.y - a.y, dd = Math.hypot(dx, dy);
        if (dd < 10) a.path.shift();
        else {
          const sp = Math.min(dd, NPC_SPEED * (d.route ? 1.4 : 1) * dt);
          moved = moveBody(this.map, a, (dx / dd) * sp, (dy / dd) * sp);
          a.faceMove(dx, dy);
          if (moved < sp * 0.2) { n.stuck += dt; if (n.stuck > 1) { a.path = []; n.stuck = 0; n.wait = 1; } } else n.stuck = 0;
        }
        if (!a.path.length && d.route) {
          const lamp = this.objs.filter((v) => v.o.asset === 'prop.lamp_post')[n.routeI % Math.max(1, d.route.length)];
          if (lamp && hour >= 17 && hour < 23.5) { this.lampLit.add(lamp.o.id); a.anim.play('interact'); }
          n.routeI++;
          n.wait = 1.2;
        }
      } else if ((n.wait -= dt) <= 0) {
        let goal: { x: number; y: number } | null = null;
        if (d.route && hour >= 17 && hour < 23.5) goal = d.route[n.routeI % d.route.length]!;
        else if (d.wander > 0) {
          const ang = this.rng() * Math.PI * 2, r = d.wander * Math.sqrt(this.rng());
          goal = { x: n.home.x + Math.cos(ang) * r, y: n.home.y + Math.sin(ang) * r };
        }
        if (goal) a.path = findPath(this.map, a.x, a.y, a.level, goal.x, goal.y, 6000) ?? [];
        n.wait = 1.5 + this.rng() * 4;
        if (!a.path.length && d.route) n.routeI++;
      }
      a.render(dt, moved);
    }
    if (hour >= 6.5 && hour < 17) this.lampLit.clear();
  }

  private updateTargets() {
    const p = this.player;
    let best: Interactable | NpcRun | null = null, bd = Infinity;
    if (!this.frozen && !this.fadeState) {
      for (const n of this.npcs) {
        if (n.actor.hidden) continue;
        const d = Math.hypot(n.actor.x - p.x, (n.actor.y - p.y) * 1.3);
        if (d < 190 && d < bd) { best = n; bd = d; }
      }
      for (const i of this.usable()) {
        const d = Math.hypot(i.x - p.x, i.y - p.y);
        if (d < i.r && d < bd) { best = i; bd = d; }
      }
    }
    if (best !== this.target) {
      this.target = best;
      this.emit('prompt', best ? ('def' in best ? { verb: 'Talk', title: best.def.name } : { verb: best.verb, title: best.title }) : null);
    }
    const b = this.target;
    this.promptBox.visible = !!b;
    if (b) {
      const touch = isTouch();
      const label = 'def' in b ? `${touch ? '' : 'E · '}Talk to ${b.def.name.split(' ').slice(-1)[0]}` : `${touch ? '' : 'E · '}${b.verb}`;
      if (this.promptText.text !== label) {
        this.promptText.text = label;
        const w = this.promptText.width + 40;
        this.promptBg.clear().roundRect(-w / 2, -30, w, 60, 30).fill(0xfff4dc).stroke({ color: 0x2a1608, width: 5 });
      }
      const x = 'def' in b ? b.actor.x : b.x, y = 'def' in b ? b.actor.y - 300 : b.y - 230;
      this.promptBox.position.set(x, y + Math.sin(this.time * 4) * (this.reducedMotion ? 0 : 5));
    }
  }

  private viewRect = new Rectangle();

  private updateCamera(dt: number) {
    const W = this.app.screen.width, H = this.app.screen.height;
    const base = clamp(Math.min(W, H) / 1250, 0.34, 0.7) * (W < 700 ? 1.08 : 1);
    const zoom = base * this.userZoom;
    this.cam.zoom = damp(this.cam.zoom, zoom, 10, dt);
    const look = this.reducedMotion ? 0 : 0.24;
    const tx = this.player.x + this.player.vx * look, ty = this.player.y - 70 + this.player.vy * look;
    this.cam.x = damp(this.cam.x, tx, this.reducedMotion ? 14 : 6, dt);
    this.cam.y = damp(this.cam.y, ty, this.reducedMotion ? 14 : 6, dt);
    const z = this.cam.zoom, mw = this.map.w * T * z, mh = this.map.h * T * z;
    let ox = W / 2 - this.cam.x * z, oy = H / 2 - this.cam.y * z;
    ox = mw <= W ? (W - mw) / 2 : clamp(ox, W - mw, 0);
    oy = mh <= H ? (H - mh) / 2 : clamp(oy, H - mh, 0);
    this.world.scale.set(z); this.world.position.set(Math.round(ox), Math.round(oy));
    this.lights.scale.set(z); this.lights.position.copyFrom(this.world.position);
    this.viewRect.x = -ox / z; this.viewRect.y = -oy / z; this.viewRect.width = W / z; this.viewRect.height = H / z;
    this.ground?.cull(this.viewRect);
    const bg = this.map.indoor ? this.map.backdrop ?? 0x2a1a10 : 0x3a8cc4;
    if (this.app.renderer.background.color.toNumber() !== bg) this.app.renderer.background.color = bg;
  }

  private updateObjects(dt: number) {
    const p = this.player, t = this.time, rm = this.reducedMotion;
    const night = this.map.indoor ? 0.6 : this.clock.night;
    for (const v of this.objs) {
      const vis = v.bounds.intersects(this.viewRect);
      const hidden = !!v.o.hiddenIf && this.flags.has(v.o.hiddenIf) && v.o.asset !== 'prop.chest';
      v.node.visible = vis && !hidden;
      if (v.o.asset === 'prop.chest' && v.o.hiddenIf) v.node.alpha = this.flags.has(v.o.hiddenIf) ? 0.55 : 1;
      if (!vis || hidden) { for (const l of v.lights) l.visible = false; continue; }
      // Fade tall things when the player walks behind them.
      if (v.tall && v.a) {
        const ax = v.a.ax ?? 0.5;
        const behind = p.y < v.o.y - 10 && p.y > v.o.y - v.a.h * 0.9 && p.x + 50 > v.o.x - v.a.w * ax + 20 && p.x - 50 < v.o.x + v.a.w * (1 - ax) - 20;
        v.alpha = damp(v.alpha, behind ? 0.42 : 1, 10, dt);
        v.node.alpha = v.alpha;
      }
      const parts = v.parts;
      if (!rm) switch (v.o.anim) {
        case 'sway': v.node.skew.x = Math.sin(t * 1.7 + v.phase) * (v.o.asset.includes('tree') ? 0.015 : 0.06); break;
        case 'bob': v.node.y = v.o.y + Math.sin(t * 1.6 + v.phase) * (v.o.asset === 'prop.horse' ? 2 : 5); break;
        case 'windmill': if (parts?.spin) parts.spin.rotation += dt * 0.7; break;
        case 'flag': if (parts?.wave) parts.wave.skew.y = Math.sin(t * 4.5 + v.phase) * 0.12; break;
      }
      if (v.o.asset === 'prop.sloop' && parts?.wave && !rm) parts.wave.scale.x = 1 + Math.sin(t * 1.3) * 0.03;
      if (parts?.fire) { parts.fire.scale.y = 1 + Math.sin(t * 13 + v.phase) * 0.08 + Math.sin(t * 7.3) * 0.05; }
      if (parts?.glow) { parts.glow.visible = night > 0.3; parts.glow.alpha = clamp((night - 0.3) * 2, 0, 1); }
      // Lights: lamps light when the lamplighter reaches them (or late at night), buildings glow after dusk.
      for (const l of v.lights) {
        let on = night;
        if (v.o.asset === 'prop.lamp_post' && !this.map.indoor) on = this.lampLit.has(v.o.id) || this.clock.hour >= 21 || this.clock.hour < 6 ? night : 0;
        if (v.o.asset === 'bldg.lighthouse') on = night;
        const flick = v.o.anim === 'flicker' && !rm ? 0.9 + Math.sin(t * 11 + v.phase) * 0.06 + Math.sin(t * 17.3 + v.phase) * 0.04 : 1;
        l.alpha = damp(l.alpha, clamp(on, 0, 1) * 0.9 * flick, 4, dt);
        l.visible = l.alpha > 0.01;
      }
      // Chimney smoke and fountain spray.
      if (v.o.anim === 'smoke' && v.a && (v.smokeT -= dt) <= 0) { v.smokeT = rm ? 1.2 : 0.35; const flip = v.o.flip ? -1 : 1; this.puff(v.o.x + flip * (v.a.w / 4 + 22), v.o.y - v.a.h - 10, 0xe8e0d8, 0.5, -60, 2.6, 0.9); }
      if (v.o.anim === 'spray' && (v.smokeT -= dt) <= 0) { v.smokeT = rm ? 0.5 : 0.06; this.puff(v.o.x + (this.rng() - 0.5) * 20, v.o.y - 230, 0xd8f2ff, 0.32, -260, 0.9, 0.2, (this.rng() - 0.5) * 220, 600); }
    }
  }

  private puff(x: number, y: number, color: number, scale: number, vy: number, life: number, grow: number, vx = 0, gravity = 0) {
    if (this.particles.length > 220) return;
    const s = new Sprite(this.dotTex);
    s.anchor.set(0.5); s.tint = color; s.scale.set(scale); s.position.set(x, y); s.alpha = 0.7;
    this.fxTop.addChild(s);
    this.particles.push({ s, vx: vx + (this.rng() - 0.5) * 20, vy, life, max: life, grow, ...(gravity ? { add: true } : {}) });
    if (gravity) (this.particles[this.particles.length - 1] as Particle & { g?: number }).g = gravity;
  }

  private updateLighting(dt: number) {
    const W = this.app.screen.width, H = this.app.screen.height;
    const tint = this.map.indoor ? 0xe9d2b4 : ambientTint(this.clock.hour);
    this.overlay.clear().rect(0, 0, W, H).fill(tint);
    this.overlay.visible = tint !== 0xffffff;
    // Lighthouse beam sweeps the sea at night.
    this.beam.clear();
    const lh = this.objs.find((v) => v.o.asset === 'bldg.lighthouse');
    const night = this.clock.night;
    if (lh && night > 0.2 && !this.map.indoor) {
      const a = this.time * (this.reducedMotion ? 0.2 : 0.6), x = lh.o.x, y = lh.o.y - 860;
      for (const [L, w, al] of [[2200, 0.12, 0.07], [1700, 0.07, 0.09], [1100, 0.035, 0.12]] as const)
        this.beam.poly([x, y, x + Math.cos(a - w) * L, y + Math.sin(a - w) * L * 0.55, x + Math.cos(a + w) * L, y + Math.sin(a + w) * L * 0.55]).fill({ color: 0xfff0b0, alpha: al * night });
    }
    // Fireflies on summer nights.
    const showFF = !this.map.indoor && night > 0.5;
    this.fireflies.forEach((f, i) => {
      f.visible = showFF;
      if (!showFF) return;
      const k = i * 97.13;
      const cx = this.viewRect.x + ((k * 13.7) % 1) * this.viewRect.width, cy = this.viewRect.y + ((k * 7.3) % 1) * this.viewRect.height;
      f.position.set(cx + Math.sin(this.time * 0.6 + k) * 120, cy + Math.cos(this.time * 0.45 + k) * 90);
      f.alpha = (0.5 + Math.sin(this.time * 3 + k) * 0.5) * night;
    });
    void dt;
  }

  private updateAmbient(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]! as Particle & { g?: number };
      p.life -= dt;
      if (p.life <= 0) { p.s.destroy(); this.particles.splice(i, 1); continue; }
      if (p.g) p.vy += p.g * dt;
      p.s.x += p.vx * dt; p.s.y += p.vy * dt;
      const k = p.life / p.max;
      p.s.alpha = 0.7 * k;
      p.s.scale.set(p.s.scale.x + p.grow * dt * 0.3);
    }
    const day = 1 - this.clock.night;
    for (const g of this.gulls) {
      g.a += g.s * dt * (this.reducedMotion ? 0.3 : 1);
      g.g.visible = day > 0.4;
      g.g.position.set(g.cx + Math.cos(g.a) * g.r, g.cy + Math.sin(g.a) * g.r * 0.45 - 500);
      g.g.scale.set(1, 0.7 + Math.sin(this.time * 9 + g.cx) * 0.3);
      g.g.zIndex = 1e6;
    }
    // Water shimmer near the camera.
    this.shimmer.clear();
    if (this.marker) {
      this.marker.t -= dt;
      const k = Math.max(0, this.marker.t / 0.7);
      this.shimmer.ellipse(this.marker.x, this.marker.y, 40 + (1 - k) * 30, 14 + (1 - k) * 10).stroke({ color: 0xfff4dc, width: 6, alpha: k });
      if (this.marker.t <= 0) this.marker = null;
    }
    if (this.reducedMotion || !this.ground) return;
    let n = 0;
    for (const wt of this.ground.water) {
      if (wt.x + T < this.viewRect.x || wt.x > this.viewRect.right || wt.y + T < this.viewRect.y || wt.y > this.viewRect.bottom) continue;
      if (++n > 260) break;
      const ph = (wt.x * 0.013 + wt.y * 0.021) % 6.28;
      const s = Math.sin(this.time * 1.3 + ph);
      if (s < 0.2) continue;
      this.shimmer.roundRect(wt.x + 20 + Math.sin(this.time * 0.7 + ph) * 16, wt.y + 40 + ((ph * 17) % 50), 44, 7, 4).fill({ color: 0xffffff, alpha: (s - 0.2) * 0.45 });
    }
  }

  private drawJoystick() {
    const g = this.joyG;
    g.clear();
    if (!this.joy.active || !this.joy.moved) return;
    const r = this.app.canvas.getBoundingClientRect();
    const ox = this.joy.ox - r.left, oy = this.joy.oy - r.top;
    const L = Math.hypot(this.joy.dx, this.joy.dy), m = Math.min(L, 70);
    const kx = L ? (this.joy.dx / L) * m : 0, ky = L ? (this.joy.dy / L) * m : 0;
    g.circle(ox, oy, 70).fill({ color: 0xffffff, alpha: 0.18 }).stroke({ color: 0xffffff, width: 4, alpha: 0.55 });
    g.circle(ox + kx, oy + ky, 30).fill({ color: 0xfff4dc, alpha: 0.85 }).stroke({ color: 0x2a1608, width: 3, alpha: 0.6 });
  }

  private drawCollision() {
    const g = this.collisionG, m = this.map, C = 64;
    g.clear();
    const x0 = Math.max(0, Math.floor(this.viewRect.x / C)), y0 = Math.max(0, Math.floor(this.viewRect.y / C));
    const x1 = Math.min(m.cw - 1, Math.ceil(this.viewRect.right / C)), y1 = Math.min(m.ch - 1, Math.ceil(this.viewRect.bottom / C));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const i = cy * m.cw + cx;
      if (m.blocked[i]) g.rect(cx * C, cy * C, C, C).fill({ color: 0xc8323a, alpha: 0.28 });
      else if (m.stairs[i]) g.rect(cx * C, cy * C, C, C).fill({ color: 0x4fb548, alpha: 0.3 });
      else if (m.cellH[i]) g.rect(cx * C + 24, cy * C + 24, 16, 16).fill({ color: 0x6ec1e4, alpha: 0.5 });
    }
    for (const i of m.interactables) g.circle(i.x, i.y, i.r).stroke({ color: 0xf2c14e, width: 3, alpha: 0.7 });
    g.zIndex = 1e7;
  }

  /** NPCs currently in the map (for the bot party and tests). */
  get townsfolk() { return this.npcs.map((n) => n.actor); }

  dispose() {
    this.disposers.forEach((d) => d());
    for (const n of this.npcs) n.actor.destroy();
    for (const a of this.remotes.values()) a.destroy();
  }
}
