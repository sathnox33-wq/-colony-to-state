import { Container, Graphics } from 'pixi.js';
import type { WorldAsset } from './catalog';

/**
 * Simple shape stand-ins for world objects, drawn until real art is delivered.
 * They are deliberately plain: their job is to show size, footprint, silhouette and
 * where doors and lights are, so gameplay can be built and tested now. Real art from
 * the asset manifest replaces them automatically.
 */
export const hex = (c: string) => parseInt(c.slice(1), 16);
export function shade(c: number, f: number) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return (k(r) << 16) | (k(g) << 8) | k(b);
}

export interface BlockoutParts {
  root: Container;
  /** Rotating parts (windmill sails). */
  spin?: Container;
  /** Parts that wave (flags). */
  wave?: Graphics;
  /** Fire that flickers. */
  fire?: Graphics;
  /** Lit windows: shown at night. */
  glow?: Graphics;
}

const OUT = 6;
const line = (c: number) => ({ color: shade(c, -0.45), width: OUT, join: 'round' as const });

export function drawBlockout(a: WorldAsset): BlockoutParts {
  const root = new Container();
  const g = new Graphics();
  root.addChild(g);
  const parts: BlockoutParts = { root };
  const c = hex(a.color);
  const { w, h } = a;
  const id = a.id;

  if (id.startsWith('bldg.')) return building(a, parts, g);

  if (id.startsWith('prop.tree.pine')) {
    g.ellipse(0, -4, w * 0.36, 18).fill({ color: 0x0f2a10, alpha: 0.22 });
    g.rect(-14, -60, 28, 60).fill(0x6b4a2e).stroke(line(0x6b4a2e));
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const tw = w * (0.5 - i * 0.12), top = -h + i * h * 0.22, bot = -h * 0.18 - (tiers - 1 - i) * h * 0.2;
      g.poly([0, top, tw, bot, -tw, bot]).fill(shade(c, i * 0.08)).stroke(line(c));
    }
    return parts;
  }
  if (id === 'prop.tree.round' || id === 'prop.tree.old_oak') {
    const big = id.endsWith('old_oak');
    g.ellipse(0, -6, w * 0.4, big ? 40 : 22).fill({ color: 0x0f2a10, alpha: 0.22 });
    g.roundRect(big ? -46 : -18, -h * 0.42, big ? 92 : 36, h * 0.42, 12).fill(0x7a5236).stroke(line(0x7a5236));
    const blobs = big ? [[0, -0.72, 0.34], [-0.26, -0.6, 0.24], [0.27, -0.6, 0.25], [-0.14, -0.86, 0.22], [0.16, -0.84, 0.22], [0, -0.52, 0.26]] : [[0, -0.66, 0.36], [-0.22, -0.55, 0.26], [0.22, -0.55, 0.26], [0, -0.82, 0.26]];
    for (const [x, y, r] of blobs) g.circle(x! * w, y! * h, r! * w).fill(c).stroke(line(c));
    for (const [x, y, r] of blobs.slice(0, 3)) g.circle(x! * w - r! * w * 0.3, y! * h - r! * w * 0.3, r! * w * 0.35).fill({ color: shade(c, 0.25), alpha: 0.6 });
    return parts;
  }

  switch (id) {
    case 'prop.fountain':
      g.ellipse(0, -60, w * 0.46, 70).fill(0xbfc6ca).stroke(line(0x9aa3a8));
      g.ellipse(0, -66, w * 0.38, 52).fill(0x6ec1e4);
      g.roundRect(-26, -230, 52, 170, 14).fill(0xbfc6ca).stroke(line(0x9aa3a8));
      g.ellipse(0, -230, 70, 24).fill(0xbfc6ca).stroke(line(0x9aa3a8));
      break;
    case 'prop.market_stall': {
      g.rect(-w / 2 + 16, -h + 70, 12, h - 70).fill(0x6b4a2e); g.rect(w / 2 - 28, -h + 70, 12, h - 70).fill(0x6b4a2e);
      g.roundRect(-w / 2 + 6, -110, w - 12, 110, 10).fill(0xa0703f).stroke(line(0xa0703f));
      for (let i = 0; i < 4; i++) g.circle(-w / 2 + 50 + i * 60, -118, 22).fill([0xe86b8f, 0xf2c14e, 0x8bbf4a, 0xd9782d][i]!);
      const stripes = 6, sw = (w + 20) / stripes;
      for (let i = 0; i < stripes; i++) g.poly([-w / 2 - 10 + i * sw, -h + 70, -w / 2 - 10 + (i + 1) * sw, -h + 70, -w / 2 - 10 + (i + 1) * sw, -h + 120, -w / 2 - 10 + i * sw, -h + 120]).fill(i % 2 ? 0xfff4dc : c);
      g.poly([-w / 2 - 10, -h + 70, w / 2 + 10, -h + 70, w / 2 - 20, -h + 20, -w / 2 + 20, -h + 20]).fill(shade(c, 0.1)).stroke(line(c));
      break;
    }
    case 'prop.barrel': case 'prop.keg':
      g.ellipse(0, -4, w * 0.42, 12).fill({ color: 0, alpha: 0.18 });
      g.roundRect(-w / 2 + 4, -h + 4, w - 8, h - 8, 26).fill(c).stroke(line(c));
      g.rect(-w / 2 + 4, -h * 0.72, w - 8, 8).fill(0x4a4f5a); g.rect(-w / 2 + 4, -h * 0.3, w - 8, 8).fill(0x4a4f5a);
      break;
    case 'prop.crate': case 'prop.crate_stack': {
      const boxes = id === 'prop.crate' ? [[0, 0, w - 8]] : [[-38, 0, 96], [42, 0, 88], [0, -90, 96]];
      for (const [x, y, s] of boxes) {
        g.rect(x! - s! / 2, y! - s!, s!, s!).fill(c).stroke(line(c));
        g.moveTo(x! - s! / 2 + 8, y! - 8).lineTo(x! + s! / 2 - 8, y! - s! + 8).stroke({ color: shade(c, -0.3), width: 6 });
      }
      break;
    }
    case 'prop.lamp_post':
      g.ellipse(0, -2, 26, 8).fill({ color: 0, alpha: 0.2 });
      g.rect(-7, -h + 70, 14, h - 70).fill(c);
      g.roundRect(-26, -h + 20, 52, 64, 8).fill(0xffe9a8).stroke(line(c));
      g.poly([-32, -h + 22, 32, -h + 22, 0, -h]).fill(c);
      break;
    case 'prop.notice_board': case 'prop.dispatch_board': case 'prop.lobby_board': {
      const wall = id === 'prop.lobby_board';
      if (!wall) { g.rect(-w / 2 + 16, -h, 14, h).fill(0x6b4a2e); g.rect(w / 2 - 30, -h, 14, h).fill(0x6b4a2e); }
      g.roundRect(-w / 2 + 4, -h + 20, w - 8, h * 0.6, 10).fill(c).stroke(line(c));
      const papers = id === 'prop.notice_board' ? 3 : 5;
      for (let i = 0; i < papers; i++) g.rect(-w / 2 + 22 + i * ((w - 50) / papers), -h + 40 + (i % 2) * 22, (w - 70) / papers, 62).fill(0xfff4dc).stroke({ color: 0xc9b48a, width: 3 });
      if (id === 'prop.dispatch_board') g.roundRect(-w / 2 + 30, -h - 10, w - 60, 38, 8).fill(0xf2c14e).stroke(line(0xf2c14e));
      break;
    }
    case 'prop.bench':
      g.rect(-w / 2 + 14, -46, 14, 46).fill(0x6b4a2e); g.rect(w / 2 - 28, -46, 14, 46).fill(0x6b4a2e);
      g.roundRect(-w / 2 + 4, -64, w - 8, 22, 6).fill(c).stroke(line(c));
      g.roundRect(-w / 2 + 4, -h + 6, w - 8, 18, 6).fill(c).stroke(line(c));
      break;
    case 'prop.fence.h':
      g.rect(-w / 2, -72, w, 12).fill(c); g.rect(-w / 2, -38, w, 12).fill(c);
      g.roundRect(-w / 2 - 6, -96, 18, 96, 4).fill(shade(c, -0.15)).stroke(line(c));
      break;
    case 'prop.fence.v':
      g.roundRect(-9, -h, 18, h, 4).fill(shade(c, -0.1)).stroke(line(c));
      g.roundRect(-9, -h - 30, 18, 30, 4).fill(shade(c, -0.2));
      break;
    case 'prop.signpost':
      g.rect(-8, -h + 30, 16, h - 30).fill(0x6b4a2e);
      g.poly([-w / 2, -h + 30, w / 2 - 20, -h + 30, w / 2, -h + 60, w / 2 - 20, -h + 90, -w / 2, -h + 90]).fill(c).stroke(line(c));
      break;
    case 'prop.well':
      g.ellipse(0, -40, w / 2 - 4, 40).fill(0x9aa3a8).stroke(line(0x9aa3a8)); g.ellipse(0, -46, w / 2 - 28, 24).fill(0x2a4a6a);
      g.rect(-w / 2 + 16, -h + 40, 12, h - 80).fill(0x6b4a2e); g.rect(w / 2 - 28, -h + 40, 12, h - 80).fill(0x6b4a2e);
      g.poly([-w / 2, -h + 50, w / 2, -h + 50, 0, -h]).fill(0xb5533c).stroke(line(0xb5533c));
      break;
    case 'prop.cart':
      g.roundRect(-w / 2 + 20, -h + 30, w - 40, 80, 8).fill(c).stroke(line(c));
      for (const x of [-w / 2 + 50, w / 2 - 50]) g.circle(x, -44, 40).fill(0x6b4a2e).stroke(line(0x6b4a2e));
      g.rect(w / 2 - 24, -h + 80, 40, 10).fill(0x6b4a2e);
      break;
    case 'prop.haystack':
      g.ellipse(0, -6, w / 2, 16).fill({ color: 0, alpha: 0.15 });
      g.poly([-w / 2 + 6, -4, w / 2 - 6, -4, w / 2 - 30, -h * 0.7, 0, -h, -w / 2 + 30, -h * 0.7]).fill(c).stroke(line(c));
      break;
    case 'prop.horse':
      g.ellipse(0, -6, 90, 16).fill({ color: 0, alpha: 0.18 });
      for (const x of [-60, -36, 40, 62]) g.rect(x - 8, -90, 16, 88).fill(shade(c, -0.15));
      g.ellipse(0, -110, 92, 46).fill(c).stroke(line(c));
      g.poly([60, -130, 104, -190, 124, -176, 92, -110]).fill(c).stroke(line(c));
      g.rect(72, -190, 14, 60).fill(0x2b1a10);
      g.moveTo(-90, -120).lineTo(-112, -70).stroke({ color: 0x2b1a10, width: 12 });
      break;
    case 'prop.sloop': {
      g.poly([-w / 2 + 20, -150, w / 2 - 10, -150, w / 2 - 90, -20, -w / 2 + 70, -20]).fill(c).stroke(line(c));
      g.rect(-w / 2 + 40, -170, w - 70, 24).fill(0xd9a05a);
      g.rect(-8, -h + 10, 16, h - 160).fill(0x4a3220);
      const sail = new Graphics();
      sail.poly([10, -h + 30, 230, -190, 10, -190]).fill(0xfff4dc).stroke(line(0xd9c9a0));
      sail.poly([-14, -h + 80, -200, -200, -14, -200]).fill(0xf5ead0).stroke(line(0xd9c9a0));
      root.addChild(sail);
      parts.wave = sail;
      break;
    }
    case 'prop.rowboat':
      g.poly([-w / 2, -h + 20, w / 2, -h + 20, w / 2 - 30, -10, -w / 2 + 30, -10]).fill(c).stroke(line(c));
      g.rect(-60, -h + 30, 12, 50).fill(shade(c, -0.25)); g.rect(40, -h + 30, 12, 50).fill(shade(c, -0.25));
      break;
    case 'prop.anchor':
      g.circle(0, -h + 18, 14).stroke({ color: c, width: 10 }); g.rect(-7, -h + 30, 14, h - 50).fill(c);
      g.moveTo(-w / 2 + 10, -50).quadraticCurveTo(0, 0, w / 2 - 10, -50).stroke({ color: c, width: 12 });
      break;
    case 'prop.cannon':
      g.roundRect(-w / 2 + 6, -h + 20, w - 30, 56, 26).fill(c).stroke(line(c));
      for (const x of [-40, 40]) g.circle(x, -42, 38).fill(0x6b4a2e).stroke(line(0x6b4a2e));
      break;
    case 'prop.flag': {
      g.rect(-6, -h, 12, h).fill(0x6b4a2e); g.circle(0, -h, 10).fill(0xf2c14e);
      const cloth = new Graphics();
      cloth.poly([6, -h + 14, 100, -h + 30, 6, -h + 120]).fill(c).stroke(line(c));
      root.addChild(cloth);
      parts.wave = cloth;
      break;
    }
    case 'prop.chest':
      g.ellipse(0, -4, w / 2, 12).fill({ color: 0, alpha: 0.2 });
      g.roundRect(-w / 2 + 6, -h + 10, w - 12, h - 14, 12).fill(c).stroke(line(c));
      g.rect(-w / 2 + 6, -h * 0.62, w - 12, 10).fill(0x4a2a12); g.roundRect(-12, -h * 0.66, 24, 26, 4).fill(0xf2c14e);
      break;
    case 'prop.page':
      g.ellipse(0, 46, 26, 8).fill({ color: 0, alpha: 0.15 });
      g.poly([-26, -30, 24, -34, 28, 28, -24, 32]).fill(0xfff4dc).stroke({ color: 0xd9782d, width: 5 });
      for (let i = 0; i < 3; i++) g.rect(-16, -18 + i * 14, 32, 4).fill(0xb5a07a);
      break;
    case 'prop.bush':
      for (const [x, y, r] of [[-30, -40, 40], [28, -40, 40], [0, -62, 44]] as const) g.circle(x, y, r).fill(c).stroke(line(c));
      g.circle(-6, -72, 14).fill({ color: shade(c, 0.3), alpha: 0.7 });
      break;
    case 'prop.rock':
      g.poly([-w / 2 + 6, -10, -w / 2 + 24, -h + 30, -10, -h + 6, w / 2 - 24, -h + 26, w / 2 - 6, -12]).fill(c).stroke(line(c));
      g.poly([-20, -h + 16, 10, -h + 12, 0, -h + 40]).fill({ color: 0xffffff, alpha: 0.3 });
      break;
    case 'prop.stump':
      g.roundRect(-w / 2 + 10, -h + 20, w - 20, h - 24, 10).fill(c).stroke(line(c)); g.ellipse(0, -h + 22, w / 2 - 10, 16).fill(0xd9b07a).stroke(line(c));
      break;
    case 'prop.flowers':
      for (let i = 0; i < 6; i++) { const x = -44 + (i * 37) % 90, y = -18 - ((i * 23) % 40); g.rect(x - 2, y, 4, 16).fill(0x3f8a4a); g.circle(x, y, 10).fill([c, 0xf2c14e, 0xfff4dc][i % 3]!); }
      break;
    case 'prop.tallgrass':
      for (let i = 0; i < 7; i++) { const x = -40 + i * 13; g.poly([x - 6, 0, x + 6, 0, x + ((i % 3) - 1) * 10, -h + (i % 2) * 20]).fill(shade(c, (i % 3) * 0.08)); }
      break;
    case 'prop.crops':
      for (let i = 0; i < 3; i++) { const x = -40 + i * 40; g.poly([x - 12, -6, x + 12, -6, x + 4, -h, x - 4, -h + 10]).fill(c); g.circle(x, -h + 20, 10).fill(0xe8c65a); }
      break;
    case 'prop.telescope':
      for (const x of [-26, 0, 26]) g.moveTo(0, -110).lineTo(x, 0).stroke({ color: 0x6b4a2e, width: 8 });
      g.roundRect(-50, -h + 30, 110, 30, 12).fill(c).stroke(line(c));
      break;
    case 'prop.table':
      g.rect(-w / 2 + 20, -70, 14, 70).fill(shade(c, -0.2)); g.rect(w / 2 - 34, -70, 14, 70).fill(shade(c, -0.2));
      g.roundRect(-w / 2 + 4, -h + 20, w - 8, 90, 14).fill(c).stroke(line(c));
      break;
    case 'prop.chair':
      g.rect(-24, -48, 10, 48).fill(shade(c, -0.2)); g.rect(14, -48, 10, 48).fill(shade(c, -0.2));
      g.roundRect(-30, -62, 60, 18, 4).fill(c).stroke(line(c)); g.roundRect(-30, -h + 4, 60, 56, 6).fill(c).stroke(line(c));
      break;
    case 'prop.bar_counter':
      g.roundRect(-w / 2, -h + 30, w, h - 30, 10).fill(c).stroke(line(c)); g.roundRect(-w / 2 - 8, -h + 20, w + 16, 34, 8).fill(shade(c, 0.15)).stroke(line(c));
      for (let x = -w / 2 + 60; x < w / 2 - 40; x += 120) g.roundRect(x, -h + 70, 70, 90, 6).fill(shade(c, -0.15));
      break;
    case 'prop.fireplace': {
      g.roundRect(-w / 2, -h, w, h, 14).fill(c).stroke(line(c)); g.roundRect(-w / 2 + 50, -h * 0.55, w - 100, h * 0.55, 40).fill(0x2a1a10);
      const fire = new Graphics();
      fire.poly([-50, -10, 0, -130, 50, -10]).fill(0xff9a3a); fire.poly([-26, -10, 0, -90, 26, -10]).fill(0xffe070);
      root.addChild(fire); parts.fire = fire;
      break;
    }
    case 'prop.bookshelf':
      g.rect(-w / 2, -h, w, h).fill(c).stroke(line(c));
      for (let s = 0; s < 3; s++) { const y = -h + 24 + s * 92; g.rect(-w / 2 + 14, y, w - 28, 74).fill(shade(c, -0.35)); for (let b = 0; b < 8; b++) g.rect(-w / 2 + 20 + b * 27, y + 8 + (b % 3) * 4, 22, 66 - (b % 3) * 4).fill([0xb5533c, 0x2f6b4f, 0x6e7fa8, 0xd9782d][b % 4]!); }
      break;
    case 'prop.desk':
      g.roundRect(-w / 2, -h + 20, w, h - 20, 10).fill(c).stroke(line(c)); g.rect(-w / 2 + 30, -h + 26, 80, 50).fill(0xfff4dc); g.rect(w / 2 - 110, -h + 30, 70, 40).fill(0xfff4dc);
      break;
    case 'prop.rug':
      g.roundRect(-w / 2, -h / 2, w, h, 40).fill(c).stroke({ color: 0xf2c14e, width: 10 }); g.roundRect(-w / 2 + 40, -h / 2 + 34, w - 80, h - 68, 24).stroke({ color: shade(c, 0.3), width: 6 });
      break;
    case 'prop.candle': {
      g.roundRect(-10, -50, 20, 50, 4).fill(0xfff4dc);
      const fire = new Graphics(); fire.ellipse(0, -62, 8, 14).fill(0xffd060); root.addChild(fire); parts.fire = fire;
      break;
    }
    case 'prop.staircase':
      for (let i = 0; i < 6; i++) g.rect(-w / 2 + i * 8, -h + i * 50, w - i * 16, 52).fill(shade(c, i * 0.05)).stroke(line(c));
      g.moveTo(-w / 2 + 20, -h + 280).lineTo(w / 2 - 20, -h + 280).stroke({ color: 0xc8323a, width: 10 });
      break;
    default:
      g.roundRect(-w / 2 + 4, -h + 4, w - 8, h - 8, 14).fill(c).stroke(line(c));
  }
  return parts;
}

function building(a: WorldAsset, parts: BlockoutParts, g: Graphics): BlockoutParts {
  const { w, h, id } = a;
  const c = hex(a.color);
  const roofC = id.includes('statehouse') ? 0x6e7fa8 : id.includes('cottage.b') || id.includes('livery') ? 0x8a5a33 : 0xb5533c;
  const glow = new Graphics();
  parts.glow = glow;
  g.rect(-w / 2 + 4, -14, w - 8, 18).fill({ color: 0, alpha: 0.18 });

  if (id === 'bldg.windmill') {
    g.poly([-w / 2 + 20, 0, w / 2 - 20, 0, w / 2 - 60, -h * 0.62, -w / 2 + 60, -h * 0.62]).fill(c).stroke(line(c));
    g.roundRect(-30, -110, 60, 110, 26).fill(0x6b4a2e);
    g.poly([-w / 2 + 40, -h * 0.6, w / 2 - 40, -h * 0.6, 0, -h * 0.78]).fill(0xb5533c).stroke(line(0xb5533c));
    const spin = new Container();
    for (let i = 0; i < 4; i++) {
      const blade = new Graphics();
      blade.rect(-14, -260, 28, 240).fill(0xfff4dc).stroke(line(0xd9c9a0));
      blade.rect(-6, -250, 12, 230).fill(0x8a5a33);
      blade.rotation = (i * Math.PI) / 2;
      spin.addChild(blade);
    }
    spin.addChild(new Graphics().circle(0, 0, 22).fill(0x6b4a2e));
    spin.position.set(0, -h * 0.66);
    parts.root.addChild(spin); parts.spin = spin;
    return parts;
  }
  if (id === 'bldg.lighthouse') {
    g.poly([-w / 2 + 30, 0, w / 2 - 30, 0, w / 2 - 70, -h * 0.82, -w / 2 + 70, -h * 0.82]).fill(c).stroke(line(c));
    for (let i = 1; i < 4; i++) { const y = -h * 0.2 * i, ins = 30 + 40 * (i / 4) * 1.6; g.rect(-w / 2 + ins, y - 50, w - ins * 2, 50).fill(0xc8323a); }
    g.roundRect(-60, -h * 0.94, 120, h * 0.13, 10).fill(0xffe9a8).stroke(line(0x6b6b6b));
    g.poly([-76, -h * 0.94, 76, -h * 0.94, 0, -h]).fill(0xc8323a).stroke(line(0xc8323a));
    g.roundRect(-30, -110, 60, 110, 26).fill(0x6b4a2e);
    return parts;
  }

  const wallTop = -h * (id.includes('statehouse') ? 0.55 : 0.5);
  g.rect(-w / 2 + 8, wallTop, w - 16, -wallTop).fill(c).stroke(line(c));
  // Windows (glow at night) and a door in the middle.
  const nWin = Math.max(2, Math.round(w / 200));
  for (let i = 0; i < nWin; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / nWin;
    if (Math.abs(x) < 70) continue;
    const y = wallTop * 0.72;
    g.roundRect(x - 30, y - 30, 60, 60, 6).fill(0x4a6a8a).stroke(line(0x8a5a33));
    glow.roundRect(x - 26, y - 26, 52, 52, 4).fill(0xffd27a);
  }
  if (id.includes('statehouse')) {
    for (let x = -w / 2 + 70; x < w / 2 - 40; x += 90) g.rect(x - 12, wallTop + 30, 24, -wallTop - 30).fill(0xfff8ec).stroke(line(0xd9cdb5));
    g.poly([-w / 2 + 20, wallTop + 20, w / 2 - 20, wallTop + 20, 0, wallTop - 120]).fill(0xfff8ec).stroke(line(0xd9cdb5));
    g.rect(-w / 2 + 10, wallTop - 4, w - 20, 26).fill(0xd9cdb5);
    g.rect(-60, wallTop - 260, 120, 150).fill(0xfff8ec).stroke(line(0xd9cdb5));
    g.poly([-80, wallTop - 260, 80, wallTop - 260, 0, wallTop - 340]).fill(0x6e7fa8).stroke(line(0x6e7fa8));
  } else {
    const roofTop = -h + 10;
    g.poly([-w / 2 - 6, wallTop + 20, w / 2 + 6, wallTop + 20, w / 2 - 50, roofTop, -w / 2 + 50, roofTop]).fill(roofC).stroke(line(roofC));
    for (let y = wallTop - 20; y > roofTop + 20; y -= 46) g.moveTo(-w / 2 + 40 + (wallTop - y) * 0.4, y).lineTo(w / 2 - 40 - (wallTop - y) * 0.4, y).stroke({ color: shade(roofC, -0.2), width: 4 });
    if (!id.includes('warehouse')) g.rect(w / 4, roofTop - 30, 44, 110).fill(0x8a7a68).stroke(line(0x8a7a68));
  }
  g.roundRect(-40, -130, 80, 130, 30).fill(0x6b4a2e).stroke(line(0x6b4a2e));
  g.circle(22, -64, 6).fill(0xf2c14e);
  glow.visible = false;
  parts.root.addChild(glow);
  return parts;
}
