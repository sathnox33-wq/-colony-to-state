import { buildPortLiberty } from '@/world/maps/portLiberty';
import { buildTavern, buildStatehouse } from '@/world/maps/interiors';
import { findPath, nearestStandable } from '@/world/path';
import { canStand, moveBody, groundHeight, isStairs } from '@/world/collide';
import { CELL, TILE, SECRET_GAP, TI, kindAt, tileAt, type WorldMap } from '@/world/map';
import { nightAt, ambientTint, DayClock } from '@/world/daynight';
import { WORLD_ASSET } from '@/world/catalog';
import { DIALOGUE } from '@/world/dialogue';
import { Hub } from '@/net/hub';
import { SaveStore, MemoryStorage } from '@/save/store';
import { mergeSaves } from '@/save/merge';
import { mulberry32 } from '@/core/rng';

const T = TILE;
const town = buildPortLiberty();
const maps: WorldMap[] = [town, buildTavern(), buildStatehouse()];
const start = (m: WorldMap) => ({ x: m.spawn.x, y: m.spawn.y, level: groundHeight(m, m.spawn.x, m.spawn.y) });

/** Walks a body along a path the way the game does and returns where it ended. */
function walk(m: WorldMap, from: { x: number; y: number; level: number }, path: { x: number; y: number }[]) {
  const b = { ...from };
  for (const wp of path) for (let i = 0; i < 600; i++) {
    const dx = wp.x - b.x, dy = wp.y - b.y, d = Math.hypot(dx, dy);
    if (d < 14) break;
    const s = Math.min(d, 470 / 60);
    if (moveBody(m, b, (dx / d) * s, (dy / d) * s) < 0.05) break;
  }
  return b;
}

describe('world maps', () => {
  it('build with matching sizes, a standable spawn and known assets', () => {
    for (const m of maps) {
      expect(m.terrain.length).toBe(m.w * m.h);
      expect(m.blocked.length).toBe(m.cw * m.ch);
      const s = start(m);
      expect(canStand(m, s.x, s.y, s.level)).toBe(true);
      for (const o of m.objects) expect(WORLD_ASSET.has(o.asset), o.asset).toBe(true);
    }
  });

  it('is built the same way every time', () => {
    const again = buildPortLiberty();
    expect(Array.from(again.terrain)).toEqual(Array.from(town.terrain));
    expect(again.objects.length).toBe(town.objects.length);
  });

  it('can reach every door, board, sign, chest and page from the spawn', () => {
    for (const m of maps) {
      const s = start(m);
      for (const i of m.interactables) {
        if (i.kind === 'landmark') continue;
        const goal = i.kind === 'exit' ? { x: i.x, y: i.y - 40 } : { x: i.x, y: i.y + 30 };
        const path = findPath(m, s.x, s.y, s.level, goal.x, goal.y);
        expect(path, `${m.id}: ${i.id}`).not.toBeNull();
        const end = walk(m, s, path!);
        expect(Math.hypot(end.x - i.x, end.y - i.y), `${m.id}: ${i.id}`).toBeLessThan(i.r + 60);
      }
    }
  });

  it('only lets you into the Hidden Grove through the secret gap in the hedge', () => {
    const chest = town.interactables.find((i) => i.id === 'chest.grove')!;
    const s = start(town);
    expect(findPath(town, s.x, s.y, 0, chest.x, chest.y + 30)).not.toBeNull();
    const gaps: number[] = [];
    for (let i = 0; i < town.terrain.length; i++) if (town.terrain[i]! & SECRET_GAP) gaps.push(i);
    expect(gaps.length).toBeGreaterThan(0);
    // The gap looks like hedge.
    expect(kindAt(town, gaps[0]! % town.w, Math.floor(gaps[0]! / town.w))).toBe('hedge');
    const sealed: WorldMap = { ...town, blocked: town.blocked.slice() };
    for (const g of gaps) {
      const tx = g % town.w, ty = Math.floor(g / town.w);
      for (let cy = ty * 2; cy < ty * 2 + 2; cy++) for (let cx = tx * 2; cx < tx * 2 + 2; cx++) sealed.blocked[cy * sealed.cw + cx] = 1;
    }
    expect(findPath(sealed, s.x, s.y, 0, chest.x, chest.y + 30)).toBeNull();
  });

  it('only reaches Statehouse Hill by the stairs', () => {
    const door = town.interactables.find((i) => i.id === 'door.statehouse' || (i.kind === 'door' && i.to?.map === 'statehouse'))!;
    expect(door).toBeDefined();
    expect(groundHeight(town, door.x, door.y + 30)).toBe(1);
    const s = start(town);
    const path = findPath(town, s.x, s.y, 0, door.x, door.y + 30)!;
    expect(path).not.toBeNull();
    // Somewhere along the walk the character stands on stairs.
    const b = { ...s };
    let usedStairs = false;
    for (const wp of path) for (let i = 0; i < 600; i++) {
      const dx = wp.x - b.x, dy = wp.y - b.y, d = Math.hypot(dx, dy);
      if (d < 14) break;
      moveBody(town, b, (dx / d) * 7, (dy / d) * 7);
      usedStairs ||= isStairs(town, b.x, b.y);
    }
    expect(usedStairs).toBe(true);
    expect(b.level).toBe(1);
    // Turning the stairs into cliff cuts the hill off.
    const noStairs: WorldMap = { ...town, stairs: new Uint8Array(town.stairs.length) };
    expect(findPath(noStairs, s.x, s.y, 0, door.x, door.y + 30)).toBeNull();
  });

  it('blocks water, buildings and cliffs, but not open ground', () => {
    const s = start(town);
    expect(canStand(town, s.x, s.y, 0)).toBe(true);
    const deep = { x: 30 * T, y: 45 * T };
    expect(kindAt(town, 30, 45)).toMatch(/water|sea|deep/);
    expect(canStand(town, deep.x, deep.y, 0)).toBe(false);
    const tavern = town.objects.find((o) => o.asset === 'bldg.tavern')!;
    expect(canStand(town, tavern.x, tavern.y - 120, 0)).toBe(false);
    // A body walking into a building stops at its wall.
    const b = { x: tavern.x, y: tavern.y + 140, level: 0 };
    for (let i = 0; i < 100; i++) moveBody(town, b, 0, -8);
    expect(b.y).toBeGreaterThan(tavern.y - 40);
  });

  it('never lets a character change height off the stairs', () => {
    // Walk every map row in a straight line: the level only changes on or next to stairs.
    for (const ty of [8, 12, 15, 30, 34]) {
      const p = nearestStandable(town, 2 * T, ty * T, 0);
      if (!p) continue;
      const b = { x: p.x, y: p.y, level: groundHeight(town, p.x, p.y) };
      let last = b.level;
      for (let i = 0; i < 1200; i++) {
        moveBody(town, b, 7, 0);
        if (b.level !== last) {
          const near = [-CELL, 0, CELL].some((k) => isStairs(town, b.x + k, b.y) || isStairs(town, b.x, b.y + k));
          expect(near, `row ${ty}`).toBe(true);
          last = b.level;
        }
      }
    }
  });

  it('gives every NPC a standable home, a dialogue and a fiction label', () => {
    for (const m of maps) for (const n of m.npcs) {
      expect(nearestStandable(m, n.x, n.y, undefined, 2), `${m.id}: ${n.id}`).not.toBeNull();
      expect(typeof n.fictional).toBe('boolean');
      expect(DIALOGUE[n.dialogue] ?? DIALOGUE[n.id], n.id).toBeDefined();
    }
  });

  it('keeps every lost page pointing at a real question', () => {
    const pages = town.interactables.filter((i) => i.kind === 'page');
    expect(pages.length).toBe(6);
    for (const p of pages) {
      const q = Number(p.text);
      expect(q).toBeGreaterThanOrEqual(1);
      expect(q).toBeLessThanOrEqual(100);
    }
  });

  it('uses only terrain kinds it knows', () => {
    for (let i = 0; i < town.terrain.length; i++) expect(tileAt(town, i % town.w, Math.floor(i / town.w)) & 0x7f).toBeLessThan(Object.keys(TI).length);
  });
});

describe('day and night', () => {
  it('is day at noon, night at midnight, and in between at dusk', () => {
    expect(nightAt(12)).toBe(0);
    expect(nightAt(0)).toBe(1);
    expect(nightAt(18.75)).toBeCloseTo(0.5);
    expect(nightAt(6)).toBeCloseTo(0.5);
    expect(ambientTint(12)).toBe(0xffffff);
    expect(ambientTint(0)).not.toBe(0xffffff);
  });
  it('runs a full day in the set number of minutes and wraps around', () => {
    const c = new DayClock(16, 8);
    for (let i = 0; i < 16 * 60; i++) c.update(1);
    expect(c.hour).toBeCloseTo(8, 5);
    c.hour = 13.5;
    expect(c.label()).toBe('1:30 PM');
    c.paused = true; c.update(100);
    expect(c.hour).toBe(13.5);
  });
});

describe('server movement check', () => {
  const walkable = (_map: string, x: number, y: number) => canStand(town, x, y, groundHeight(town, x, y)) || kindAt(town, Math.floor(x / T), Math.floor(y / T)) === 'stairs';
  it('snaps a player back when they ask to stand in the sea, and accepts a real walk', () => {
    let now = 0;
    const hub = new Hub({ rng: mulberry32(1), now: () => now, walkable });
    hub.connect('a');
    hub.handle('a', { k: 'create', me: { id: '', name: 'Brave Printer 12', color: '#123456' } });
    const s = start(town);
    const st = (x: number, y: number) => ({ k: 'state' as const, s: { id: '', x, y, dir: 'front' as const, flip: false, anim: 'idle', seq: 1, t: now, map: 'port-liberty' } });
    expect(hub.handle('a', st(s.x, s.y)).some((o) => o.msg.k === 'denied')).toBe(false);
    now += 100;
    const out = hub.handle('a', st(30 * T, 45 * T));
    expect(out.some((o) => o.msg.k === 'denied' && o.msg.reason === 'blocked')).toBe(true);
    const back = out.find((o) => o.msg.k === 'state');
    expect(back && back.msg.k === 'state' && back.msg.s.x).toBe(s.x);
    // Every step of a walk to the Statehouse is accepted.
    const door = town.interactables.find((i) => i.kind === 'door' && i.to?.map === 'statehouse')!;
    const b = { ...s };
    for (const wp of findPath(town, s.x, s.y, 0, door.x, door.y + 30)!) for (let i = 0; i < 600; i++) {
      const dx = wp.x - b.x, dy = wp.y - b.y, d = Math.hypot(dx, dy);
      if (d < 14) break;
      moveBody(town, b, (dx / d) * 7.8, (dy / d) * 7.8);
      now += 1000 / 60;
      expect(walkable('', b.x, b.y), `${(b.x / T).toFixed(2)},${(b.y / T).toFixed(2)}`).toBe(true);
      expect(hub.handle('a', st(b.x, b.y)).some((o) => o.msg.k === 'denied')).toBe(false);
    }
  });
});

describe('one-time rewards', () => {
  it('pays a chest only once, even when two devices both opened it', () => {
    const a = new SaveStore(new MemoryStorage(), undefined, { device: 'a' });
    const b = new SaveStore(new MemoryStorage(), undefined, { device: 'b', save: structuredClone(a.save) });
    for (const s of [a, b]) s.commitMany([
      { t: 'quest', quest: 'chest.grove', stage: 1, done: true },
      { t: 'currency', cur: 'shillings', delta: 25, reason: 'once:chest.grove' },
    ]);
    expect(a.commit({ t: 'currency', cur: 'shillings', delta: 25, reason: 'once:chest.grove' })).toMatch(/already/);
    const merged = mergeSaves(a.save, b.save).save;
    const c = new SaveStore(new MemoryStorage(), undefined, { device: 'c', save: merged });
    expect(c.state.wallet.shillings).toBe(25);
  });
});
