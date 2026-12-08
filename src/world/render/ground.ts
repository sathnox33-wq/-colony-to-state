import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { TERRAIN, TILE as T, SECRET_GAP, heightAt, kindAt, tileAt, type WorldMap } from '../map';
import type { GroundKind } from '../catalog';
import { shade } from '../blockout';
import type { AssetStore } from '@/assets/store';

const COL: Record<GroundKind, number> = {
  grass: 0x7cc47f, meadow: 0x94d18a, path: 0xd2ad72, cobblestone: 0xb4ada3, sand: 0xecd9a0, water: 0x5bb6de, deep: 0x3a8cc4,
  field: 0x9a7a4a, dock: 0xb07f4c, bridge: 0xb07f4c, stairs: 0xbfb2a0, cliff: 0x8f7c66, stones: 0x5bb6de, forest: 0x2f6b4f,
  hedge: 0x3f7f4a, floor: 0xc0925f, wall: 0xe8dcc0,
};
const SOFT = new Set<GroundKind>(['path', 'cobblestone', 'sand', 'field', 'meadow']);
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };

export interface GroundLayer {
  /** Flat ground, drawn under everything. */
  base: Container;
  /** Forest canopy and hedges: depth-sorted with characters, one piece per row segment. */
  tall: Graphics[];
  /** Water tiles near the camera, for the shimmer effect. */
  water: { x: number; y: number }[];
  cull(view: Rectangle): void;
}

const CH = 16;

/**
 * Builds the ground in 16x16-tile chunks so off-screen parts can be skipped.
 * Ground kinds with delivered tile art use it (512 px tiles cover 4x4 world tiles);
 * the rest are drawn as simple shapes.
 */
export function buildGround(m: WorldMap, assets: AssetStore): GroundLayer {
  const base = new Container();
  const chunks: { g: Container; r: Rectangle }[] = [];
  const tall: Graphics[] = [];
  const water: { x: number; y: number }[] = [];
  const art = new Map<GroundKind, Texture>();
  for (const t of TERRAIN) { const id = `env.portliberty.ground.${t.kind}.a`; if (assets.artReady(id)) art.set(t.kind, assets.texture(id)); }

  for (let cy = 0; cy < m.h; cy += CH) for (let cx = 0; cx < m.w; cx += CH) {
    const c = new Container();
    const g = new Graphics();
    const x1 = Math.min(m.w, cx + CH), y1 = Math.min(m.h, cy + CH);
    // Pass 1: base colour per tile (and art where delivered).
    for (let ty = cy; ty < y1; ty++) for (let tx = cx; tx < x1; tx++) {
      const k = kindAt(m, tx, ty)!;
      const x = tx * T, y = ty * T;
      const tex = art.get(k);
      if (tex) {
        const s = tex.source.width / 4;
        const sp = new Sprite(new Texture({ source: tex.source, frame: new Rectangle((tx % 4) * s, (ty % 4) * s, s, s) }));
        sp.position.set(x, y); sp.width = T; sp.height = T;
        c.addChild(sp);
        continue;
      }
      const under: GroundKind = k === 'bridge' || k === 'stones' || k === 'dock' ? 'water' : SOFT.has(k) || k === 'forest' || k === 'hedge' || k === 'stairs' ? (m.indoor ? 'floor' : 'grass') : k;
      const hi = heightAt(m, tx, ty) > 0 ? 0.08 : 0;
      g.rect(x, y, T, T).fill(shade(COL[under], hi + (hash(tx, ty) - 0.5) * 0.04));
      if (COL[k] && (k === 'water' || k === 'deep')) water.push({ x, y });
    }
    // Pass 2: soft ground (paths, sand) as overlapping rounded tiles, so edges look natural.
    for (const k of ['meadow', 'sand', 'field', 'path', 'cobblestone'] as GroundKind[]) {
      if (art.has(k)) continue;
      for (let ty = cy; ty < y1; ty++) for (let tx = cx; tx < x1; tx++) {
        if (kindAt(m, tx, ty) !== k) continue;
        const x = tx * T, y = ty * T, bleed = k === 'meadow' ? 18 : 10;
        g.roundRect(x - bleed, y - bleed, T + bleed * 2, T + bleed * 2, 40).fill(shade(COL[k], heightAt(m, tx, ty) > 0 ? 0.06 : 0));
      }
    }
    // Pass 3: details per tile.
    for (let ty = cy; ty < y1; ty++) for (let tx = cx; tx < x1; tx++) {
      const k = kindAt(m, tx, ty)!;
      if (art.has(k)) continue;
      const x = tx * T, y = ty * T, r = hash(tx, ty);
      switch (k) {
        case 'grass': case 'meadow':
          for (let i = 0; i < 3; i++) { const px = x + hash(tx + i, ty * 3) * T, py = y + hash(tx * 7, ty + i) * T; g.poly([px - 6, py, px, py - 16, px + 6, py]).fill(shade(COL[k], -0.12)); }
          if (r < 0.12) g.circle(x + r * 900 % T, y + (r * 4000) % T, 6).fill(0xfff4dc);
          break;
        case 'cobblestone':
          for (let i = 0; i < 4; i++) g.roundRect(x + (i % 2) * 64 + 8 + (ty % 2) * 16, y + Math.floor(i / 2) * 64 + 10, 44, 40, 12).fill(shade(COL.cobblestone, (hash(tx * 3 + i, ty) - 0.5) * 0.14));
          break;
        case 'path':
          if (r < 0.5) g.circle(x + 30 + r * 60, y + 40 + r * 50, 7).fill(shade(COL.path, -0.15));
          break;
        case 'field':
          for (let i = 0; i < 4; i++) g.rect(x + 6, y + 14 + i * 30, T - 12, 8).fill(shade(COL.field, -0.2));
          break;
        case 'water': case 'deep': {
          const land = (dx: number, dy: number) => { const n = kindAt(m, tx + dx, ty + dy); return n !== null && !TERRAIN[tileAt(m, tx + dx, ty + dy) & 0x7f]!.water && n !== 'bridge' && n !== 'dock'; };
          const foam = shade(COL.water, 0.35);
          if (land(0, -1)) g.rect(x, y, T, 18).fill(foam);
          if (land(0, 1)) g.rect(x, y + T - 12, T, 12).fill(foam);
          if (land(-1, 0)) g.rect(x, y, 14, T).fill(foam);
          if (land(1, 0)) g.rect(x + T - 14, y, 14, T).fill(foam);
          break;
        }
        case 'stones':
          for (const [px, py] of [[34, 40], [88, 76], [50, 100]] as const) g.ellipse(x + px, y + py, 30, 20).fill(0xa8a29a).stroke({ color: 0x6b6b6b, width: 4 });
          break;
        case 'bridge': {
          for (let i = 0; i < 4; i++) g.rect(x + i * 32 + 2, y, 28, T).fill(shade(COL.bridge, (i % 2) * -0.08));
          const up = kindAt(m, tx, ty - 1), dn = kindAt(m, tx, ty + 1);
          if (up !== 'bridge') g.rect(x, y, T, 16).fill(0x6b4a2e);
          if (dn !== 'bridge') g.rect(x, y + T - 16, T, 16).fill(0x6b4a2e);
          break;
        }
        case 'dock':
          for (let i = 0; i < 4; i++) g.rect(x, y + i * 32 + 2, T, 28).fill(shade(COL.dock, (i % 2) * -0.08));
          if (kindAt(m, tx - 1, ty) !== 'dock' && ty % 2 === 0) g.circle(x + 8, y + 16, 14).fill(0x6b4a2e);
          if (kindAt(m, tx + 1, ty) !== 'dock' && ty % 2 === 0) g.circle(x + T - 8, y + 16, 14).fill(0x6b4a2e);
          break;
        case 'stairs':
          g.rect(x, y, T, T).fill(COL.stairs);
          for (let i = 0; i < 4; i++) g.rect(x, y + i * 32, T, 10).fill(shade(COL.stairs, -0.25));
          break;
        case 'cliff':
          g.rect(x, y, T, T).fill(COL.cliff);
          g.rect(x, y, T, 18).fill(shade(COL.grass, 0.08));
          for (let i = 0; i < 3; i++) g.rect(x + (r * 40 + i * 37) % 90, y + 34 + i * 30, 38, 8).fill(shade(COL.cliff, -0.2));
          break;
        case 'floor':
          for (let i = 0; i < 4; i++) g.rect(x, y + i * 32, T, 3).fill(shade(COL.floor, -0.2));
          if ((tx + ty) % 3 === 0) g.rect(x + (ty % 2) * 64, y, 3, 32).fill(shade(COL.floor, -0.2));
          break;
        case 'wall': {
          const below = kindAt(m, tx, ty + 1);
          if (below === 'floor' && ty <= 1) {
            g.rect(x, y, T, T).fill(COL.wall);
            g.rect(x, y + T * 0.55, T, T * 0.45).fill(0x8a5a33); g.rect(x, y + T - 10, T, 10).fill(0x5a3a20);
          } else if (ty === 0 && kindAt(m, tx, 1) === 'wall' && tx > 0 && tx < m.w - 1) {
            g.rect(x, y, T, T).fill(shade(COL.wall, -0.1));
            g.rect(x, y + T - 8, T, 8).fill(0x8a5a33);
          } else g.rect(x, y, T, T).fill(0x3a2614);
          break;
        }
      }
      // Raised ground: a lip where it drops to lower ground, and a shadow below cliffs.
      const hh = heightAt(m, tx, ty);
      if (hh > 0 && k !== 'cliff') {
        if (heightAt(m, tx - 1, ty) < hh && kindAt(m, tx - 1, ty) !== 'cliff') g.rect(x, y, 10, T).fill(shade(COL.cliff, -0.2));
        if (heightAt(m, tx + 1, ty) < hh && kindAt(m, tx + 1, ty) !== 'cliff') g.rect(x + T - 10, y, 10, T).fill(shade(COL.cliff, -0.2));
        if (heightAt(m, tx, ty - 1) < hh) g.rect(x, y, T, 8).fill(shade(COL.cliff, -0.1));
      }
      if (kindAt(m, tx, ty - 1) === 'cliff' && k !== 'cliff') g.rect(x, y, T, 26).fill({ color: 0x1e2a10, alpha: 0.18 });
    }
    c.addChildAt(g, 0);
    base.addChild(c);
    chunks.push({ g: c, r: new Rectangle(cx * T - T, cy * T - T, (x1 - cx + 2) * T, (y1 - cy + 2) * T) });
  }

  // Forest and hedges stand up: draw them as depth-sorted strips, one per row segment.
  for (let ty = 0; ty < m.h; ty++) for (let cx = 0; cx < m.w; cx += CH) {
    let g: Graphics | null = null;
    for (let tx = cx; tx < Math.min(m.w, cx + CH); tx++) {
      const k = kindAt(m, tx, ty);
      if (k !== 'forest' && k !== 'hedge') continue;
      g ??= new Graphics();
      const x = tx * T, y = ty * T, r = hash(tx, ty);
      if (k === 'forest') {
        const cc = shade(COL.forest, (r - 0.5) * 0.2);
        g.rect(x + 54, y + 70, 20, 50).fill(0x5a3a20);
        g.poly([x + 64, y - 150 - r * 40, x + 140, y + 90, x - 12, y + 90]).fill(cc).stroke({ color: shade(cc, -0.4), width: 5 });
        g.poly([x + 64, y - 210 - r * 40, x + 120, y - 10, x + 8, y - 10]).fill(shade(cc, 0.08)).stroke({ color: shade(cc, -0.4), width: 5 });
      } else {
        const secret = (tileAt(m, tx, ty) & SECRET_GAP) !== 0;
        const hc = COL.hedge;
        for (const [px, r2] of [[24, 46], [64, 52], [104, 46]] as const) g.circle(x + px, y + 60, r2).fill(hc).stroke({ color: shade(hc, -0.4), width: 5 });
        g.circle(x + 50, y + 34, 16).fill({ color: shade(hc, 0.3), alpha: 0.6 });
        if (secret) for (const [px, py] of [[40, 70], [86, 52]] as const) g.circle(x + px, y + py, 7).fill(0xfff4dc);
      }
    }
    if (g) { g.zIndex = (ty + 1) * T - 4; (g as Graphics & { __row?: Rectangle }).__row = new Rectangle(cx * T - T, ty * T - 3 * T, (CH + 2) * T, 5 * T); tall.push(g); }
  }

  return {
    base, tall, water,
    cull(view) {
      for (const ch of chunks) ch.g.visible = ch.r.intersects(view);
      for (const g of tall) { const r = (g as Graphics & { __row?: Rectangle }).__row; g.visible = !r || r.intersects(view); }
    },
  };
}
