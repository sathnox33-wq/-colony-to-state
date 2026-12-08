import { WORLD_ASSET, type GroundKind } from './catalog';
import { mulberry32, type Rng } from '@/core/rng';

export const TILE = 128;
/** Collision and pathfinding run on a grid twice as fine as the tiles. */
export const CELL = 64;

/** Terrain index stored per tile. Order matters only for the save-free map data. */
export const TERRAIN: { kind: GroundKind; solid: boolean; water?: boolean }[] = [
  { kind: 'grass', solid: false },
  { kind: 'meadow', solid: false },
  { kind: 'path', solid: false },
  { kind: 'cobblestone', solid: false },
  { kind: 'sand', solid: false },
  { kind: 'water', solid: true, water: true },
  { kind: 'deep', solid: true, water: true },
  { kind: 'field', solid: false },
  { kind: 'dock', solid: false },
  { kind: 'bridge', solid: false },
  { kind: 'stairs', solid: false },
  { kind: 'cliff', solid: true },
  { kind: 'stones', solid: false, water: true },
  { kind: 'forest', solid: true },
  { kind: 'hedge', solid: true },
  { kind: 'floor', solid: false },
  { kind: 'wall', solid: true },
];
export const TI = Object.fromEntries(TERRAIN.map((t, i) => [t.kind, i])) as Record<GroundKind, number>;
/** A hedge tile that looks solid but can be walked through: a secret passage. */
export const SECRET_GAP = 0x80;

export interface WorldObject {
  id: string;
  asset: string;
  x: number; y: number;
  /** Mirror horizontally. */
  flip?: boolean;
  /** Overrides the catalog collision box. `null` removes it. */
  block?: [number, number, number, number] | null;
  /** Extra animation hint for the renderer. */
  anim?: 'sway' | 'smoke' | 'windmill' | 'spray' | 'beam' | 'bob' | 'flicker' | 'flag';
  /** Hide until a flag is set (collectibles), or after it is set (opened chest). */
  hiddenIf?: string;
  lit?: boolean;
}

export type InteractKind = 'npc' | 'sign' | 'door' | 'board' | 'chest' | 'page' | 'desk' | 'lobby' | 'locked' | 'landmark' | 'exit';

export interface Interactable {
  id: string;
  kind: InteractKind;
  x: number; y: number;
  /** How close (world units) the player must be. */
  r: number;
  /** Button text: Talk, Read, Enter... */
  verb: string;
  title: string;
  /** Sign or lock text. */
  text?: string;
  /** Door: destination map and spawn point. */
  to?: { map: string; x: number; y: number; face?: 'front' | 'back' | 'side' };
  /** Landmarks are discovered by walking near them; they need no button. */
  auto?: boolean;
  /** Only interactable until this save flag is set (pages, chests). */
  onceFlag?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number; y: number;
  /** Wander radius in world units (0 = stays put). */
  wander: number;
  look: { skin: number; hair: number; hat?: string; body?: string; hairStyle?: string; main?: string; off?: string; back?: string };
  dialogue: string;
  /** Moves along this route of points instead of wandering (lamplighter). */
  route?: { x: number; y: number }[];
  /** Hours (0-24) the NPC is outside; otherwise they are indoors and hidden. */
  hours?: [number, number];
  fictional: boolean;
}

export interface Zone { id: string; name: string; x0: number; y0: number; x1: number; y1: number; mood?: 'town' | 'harbor' | 'meadow' | 'hill' | 'secret' | 'farm' | 'indoor' }

export interface WorldMap {
  id: string;
  name: string;
  w: number; h: number;
  terrain: Uint8Array;
  height: Uint8Array;
  objects: WorldObject[];
  interactables: Interactable[];
  npcs: NpcDef[];
  zones: Zone[];
  spawn: { x: number; y: number };
  indoor: boolean;
  /** Outside colour around an indoor room. */
  backdrop?: number;
  /** Derived collision grid, CELL resolution: 1 = blocked. */
  blocked: Uint8Array;
  /** Derived per cell: ground height and whether it is stairs. */
  cellH: Uint8Array;
  stairs: Uint8Array;
  cw: number; ch: number;
}

/** Builds a map with painting operations, which reads better and is easier to tweak than hand-typed grids. */
export class MapBuilder {
  readonly terrain: Uint8Array;
  readonly height: Uint8Array;
  readonly objects: WorldObject[] = [];
  readonly interactables: Interactable[] = [];
  readonly npcs: NpcDef[] = [];
  readonly zones: Zone[] = [];
  readonly rng: Rng;
  private n = 0;

  constructor(readonly id: string, readonly name: string, readonly w: number, readonly h: number, fill: GroundKind = 'grass', seed = 1) {
    this.terrain = new Uint8Array(w * h).fill(TI[fill]);
    this.height = new Uint8Array(w * h);
    this.rng = mulberry32(seed);
  }

  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x: number, y: number) { return this.inside(x, y) ? this.terrain[y * this.w + x]! & 0x7f : -1; }
  kind(x: number, y: number): GroundKind | null { const t = this.get(x, y); return t < 0 ? null : TERRAIN[t]!.kind; }
  set(x: number, y: number, k: GroundKind, secret = false) { if (this.inside(x, y)) this.terrain[y * this.w + x] = TI[k] | (secret ? SECRET_GAP : 0); }
  setH(x: number, y: number, v: number) { if (this.inside(x, y)) this.height[y * this.w + x] = v; }

  rect(x0: number, y0: number, x1: number, y1: number, k: GroundKind, only?: GroundKind[]) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!only || only.includes(this.kind(x, y)!)) this.set(x, y, k);
  }
  heightRect(x0: number, y0: number, x1: number, y1: number, v: number) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.setH(x, y, v); }
  disc(cx: number, cy: number, r: number, k: GroundKind, only?: GroundKind[]) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r && (!only || only.includes(this.kind(x, y)!))) this.set(x, y, k);
  }
  /** Paints a thick line through points (tile coordinates). */
  line(pts: [number, number][], width: number, k: GroundKind, only?: GroundKind[]) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!;
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
      for (let s = 0; s <= steps; s++) this.disc(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, width / 2, k, only);
    }
  }
  /** Rough edge: randomly turns some border tiles of a kind into another. */
  roughen(k: GroundKind, into: GroundKind, chance: number) {
    const hits: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.kind(x, y) !== k) continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const n = this.kind(x + dx!, y + dy!); return n !== null && n !== k; });
      if (edge && this.rng() < chance) hits.push([x, y]);
    }
    for (const [x, y] of hits) this.set(x, y, into);
  }

  obj(asset: string, x: number, y: number, o: Partial<WorldObject> = {}): WorldObject {
    const ob: WorldObject = { id: o.id ?? `${asset}#${this.n++}`, asset, x, y, ...o };
    this.objects.push(ob);
    return ob;
  }
  /** Places an object on a tile's bottom centre. */
  at(asset: string, tx: number, ty: number, o: Partial<WorldObject> = {}) { return this.obj(asset, (tx + 0.5) * TILE, (ty + 1) * TILE, o); }
  interact(i: Interactable) { this.interactables.push(i); return i; }
  npc(n: NpcDef) { this.npcs.push(n); return n; }
  zone(z: Zone) { this.zones.push(z); }

  /** Horizontal fence along a tile row, from x0 to x1 inclusive, skipping gaps. */
  fenceH(x0: number, x1: number, ty: number, gaps: number[] = []) { for (let x = x0; x <= x1; x++) if (!gaps.includes(x)) this.at('prop.fence.h', x, ty); }
  fenceV(tx: number, y0: number, y1: number, gaps: number[] = []) { for (let y = y0; y <= y1; y++) if (!gaps.includes(y)) this.obj('prop.fence.v', tx * TILE, (y + 1) * TILE); }

  build(spawn: { x: number; y: number }, opts: { indoor?: boolean; backdrop?: number } = {}): WorldMap {
    const map: WorldMap = {
      id: this.id, name: this.name, w: this.w, h: this.h, terrain: this.terrain, height: this.height,
      objects: this.objects, interactables: this.interactables, npcs: this.npcs, zones: this.zones, spawn,
      indoor: !!opts.indoor, backdrop: opts.backdrop,
      blocked: new Uint8Array(0), cellH: new Uint8Array(0), stairs: new Uint8Array(0), cw: this.w * 2, ch: this.h * 2,
    };
    deriveCollision(map);
    return map;
  }
}

export const tileAt = (m: WorldMap, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? -1 : m.terrain[ty * m.w + tx]!);
export const kindAt = (m: WorldMap, tx: number, ty: number): GroundKind | null => { const t = tileAt(m, tx, ty); return t < 0 ? null : TERRAIN[t & 0x7f]!.kind; };
export const heightAt = (m: WorldMap, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? 0 : m.height[ty * m.w + tx]!);

/** Builds the collision grid from terrain plus every object's collision box. */
export function deriveCollision(m: WorldMap) {
  const cw = m.w * 2, ch = m.h * 2;
  m.cw = cw; m.ch = ch;
  m.blocked = new Uint8Array(cw * ch);
  m.cellH = new Uint8Array(cw * ch);
  m.stairs = new Uint8Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    const t = tileAt(m, cx >> 1, cy >> 1);
    const info = TERRAIN[t & 0x7f]!;
    const i = cy * cw + cx;
    m.blocked[i] = info.solid && !(t & SECRET_GAP) ? 1 : 0;
    m.cellH[i] = heightAt(m, cx >> 1, cy >> 1);
    m.stairs[i] = info.kind === 'stairs' ? 1 : 0;
  }
  for (const o of m.objects) {
    const box = o.block === null ? undefined : o.block ?? WORLD_ASSET.get(o.asset)?.block;
    if (!box) continue;
    const [l, t, r, b] = o.flip ? [-box[2], box[1], -box[0], box[3]] : box;
    // A cell is blocked when the box covers at least a third of it, so thin props don't seal paths.
    const x0 = o.x + l, x1 = o.x + r, y0 = o.y + t, y1 = o.y + b;
    for (let cy = Math.floor(y0 / CELL); cy <= Math.floor((y1 - 1) / CELL); cy++) for (let cx = Math.floor(x0 / CELL); cx <= Math.floor((x1 - 1) / CELL); cx++) {
      if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
      const ox = Math.min(x1, (cx + 1) * CELL) - Math.max(x0, cx * CELL);
      const oy = Math.min(y1, (cy + 1) * CELL) - Math.max(y0, cy * CELL);
      if (ox * oy >= (CELL * CELL) / 3 || (ox >= CELL / 3 && oy >= CELL / 3)) m.blocked[cy * cw + cx] = 1;
    }
    // Thin props (lamp posts, signposts) still block the cell they stand in.
    const mx = Math.floor((x0 + x1) / 2 / CELL), my = Math.floor((y0 + y1) / 2 / CELL);
    if (mx >= 0 && my >= 0 && mx < cw && my < ch && (x1 - x0 < CELL || y1 - y0 < CELL)) m.blocked[my * cw + mx] = 1;
  }
}

/** The map as text, one character per tile, for tests and debugging. */
export function mapToText(m: WorldMap) {
  const ch: Partial<Record<GroundKind, string>> = { grass: '.', meadow: ',', path: ':', cobblestone: '=', sand: 's', water: '~', deep: 'w', field: 'f', dock: 'd', bridge: 'b', stairs: '/', cliff: '^', stones: 'o', forest: 'T', hedge: 'h', floor: '_', wall: '#' };
  const rows: string[] = [];
  for (let y = 0; y < m.h; y++) {
    let r = '';
    for (let x = 0; x < m.w; x++) { const t = tileAt(m, x, y); r += t & SECRET_GAP ? 'g' : ch[TERRAIN[t & 0x7f]!.kind] ?? '?'; }
    rows.push(r);
  }
  return rows.join('\n');
}
