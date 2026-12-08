import { Hub } from '@/net/hub';
import { LocalServer } from '@/net/local';
import { NetClient } from '@/net/client';
import { Interpolator } from '@/net/interp';
import { makeCode, isValidCode, normalizeCode } from '@/net/lobbyCode';
import { makeName, isGeneratedName } from '@/net/names';
import { mulberry32 } from '@/core/rng';
import { Bot } from '@/net/bots';
import type { PlayerInfo } from '@/net/protocol';

const me = (name: string): PlayerInfo => ({ id: '', name, color: '#123456' });

function setup() {
  let now = 0;
  const hub = new Hub({ rng: mulberry32(3), now: () => now });
  const server = new LocalServer(hub);
  server.conditions = { latency: 0, jitter: 0, loss: 0 };
  const a = new NetClient(server.connect(), () => now);
  const b = new NetClient(server.connect(), () => now);
  return { hub, server, a, b, advance: (ms: number) => (now += ms) };
}

describe('lobbies', () => {
  it('creates a code that a friend can join, and both see each other', () => {
    const { a, b } = setup();
    a.create(me('Brave Printer 12'));
    expect(isValidCode(a.lobby!.code)).toBe(true);
    b.join(a.lobby!.code.toLowerCase().replace(/(...)/, '$1-'), me('Clever Scout 40'));
    expect(b.lobby?.players.length).toBe(2);
    expect(a.lobby?.players.map((p) => p.name)).toEqual(['Brave Printer 12', 'Clever Scout 40']);
  });
  it('refuses wrong codes and full lobbies', () => {
    const { hub, a } = setup();
    const denied: string[] = [];
    a.on('denied', (d) => denied.push(d.reason));
    a.join('ZZZZZZ', me('Brave Printer 12'));
    expect(denied[0]).toMatch(/No lobby/);
    const server = new LocalServer(hub); server.conditions = { latency: 0, jitter: 0, loss: 0 };
    const host = new NetClient(server.connect());
    host.create(me('Brave Printer 12'));
    for (let i = 0; i < 3; i++) new NetClient(server.connect()).join(host.lobby!.code, me('Swift Scout 11'));
    const fifth = new NetClient(server.connect());
    const r: string[] = []; fifth.on('denied', (d) => r.push(d.reason));
    fifth.join(host.lobby!.code, me('Swift Scout 11'));
    expect(r[0]).toMatch(/full/);
  });
  it('replaces typed names with a safe default', () => {
    const { a } = setup();
    a.create(me('my real name is Sam'));
    expect(a.lobby!.players[0]!.name).toBe('Traveler');
  });
  it('hands the host role on when the host leaves', () => {
    const { a, b } = setup();
    a.create(me('Brave Printer 12'));
    b.join(a.lobby!.code, me('Clever Scout 40'));
    a.leave();
    expect(b.lobby!.players.length).toBe(1);
  });
});

describe('movement, chat and shared world state', () => {
  it('relays movement and corrects impossible jumps', () => {
    const { a, b, advance } = setup();
    a.create(me('Brave Printer 12'));
    b.join(a.lobby!.code, me('Clever Scout 40'));
    a.tick({ x: 10, y: 10, dir: 'front', flip: false, anim: 'idle' }, true);
    advance(100);
    a.tick({ x: 40, y: 10, dir: 'side', flip: false, anim: 'walk' }, true);
    expect(b.remotes.size).toBe(1);
    const corrections: number[] = [];
    a.on('corrected', (s) => corrections.push(s.x));
    advance(100);
    a.tick({ x: 5000, y: 10, dir: 'side', flip: false, anim: 'walk' }, true);
    expect(corrections).toEqual([40]);
  });
  it('allows only preset phrases, with a cooldown', () => {
    const { a, b, advance } = setup();
    a.create(me('Brave Printer 12'));
    b.join(a.lobby!.code, me('Clever Scout 40'));
    const got: string[] = [], denied: string[] = [];
    b.on('chat', (c) => got.push(c.phrase));
    a.on('denied', (d) => denied.push(d.reason));
    a.chat('hi');
    a.chat('follow');
    advance(1000);
    a.chat('meet me at my house at 5');
    expect(got).toEqual(['hi']);
    expect(denied).toEqual(['Slow down', 'Only preset phrases can be sent']);
  });
  it('lets only the first player claim a shared chest', () => {
    const { a, b } = setup();
    a.create(me('Brave Printer 12'));
    b.join(a.lobby!.code, me('Clever Scout 40'));
    const denied: string[] = [];
    b.on('denied', (d) => denied.push(d.what));
    a.setWorld('chest.wharf.1', 'opened', 0);
    b.setWorld('chest.wharf.1', 'opened', 0);
    expect(a.lobby!.world['chest.wharf.1']!.by).toBe(a.me);
    expect(denied).toEqual(['world']);
  });
  it('bots join and move through the same protocol', () => {
    const { a, server } = setup();
    a.create(me('Brave Printer 12'));
    const bot = new Bot(new NetClient(server.connect()), 9);
    bot.net.join(a.lobby!.code, bot.info);
    for (let i = 0; i < 30; i++) bot.update(1 / 30);
    expect(a.lobby!.players.length).toBe(2);
    expect(isGeneratedName(bot.info.name)).toBe(true);
  });
});

describe('helpers', () => {
  it('makes readable codes and names', () => {
    const r = mulberry32(5);
    for (let i = 0; i < 50; i++) { const c = makeCode(r); expect(isValidCode(c)).toBe(true); expect(c).not.toMatch(/[01OIL]/); }
    expect(normalizeCode(' ab-cd ef ')).toBe('ABCDEF');
    expect(isGeneratedName(makeName(r))).toBe(true);
  });
  it('interpolates between snapshots and ignores stale ones', () => {
    const ip = new Interpolator(100);
    const s = (seq: number, x: number) => ({ id: 'p', x, y: 0, dir: 'side' as const, flip: false, anim: 'walk', seq, t: 0 });
    ip.push(s(1, 0), 1000);
    ip.push(s(2, 100), 1100);
    ip.push(s(1, 999), 1150);
    expect(ip.sample(1150)!.x).toBeCloseTo(50);
    expect(ip.sample(1250)!.x).toBeCloseTo(150); // extrapolates briefly
  });
});
