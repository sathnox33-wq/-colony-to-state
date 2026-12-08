import { SaveStore, MemoryStorage, SAVE_KEY } from '@/save/store';
import { reduce } from '@/save/reduce';
import { mergeSaves } from '@/save/merge';
import { migrateV1 } from '@/save/migrateV1';
import type { SaveFile } from '@/save/types';

const mk = (device: string, save?: SaveFile) => new SaveStore(new MemoryStorage(), undefined, { device, save: save ? structuredClone(save) : undefined });

describe('transactions', () => {
  it('rejects spending more than you have, and keeps nothing from a failed transaction', () => {
    const s = mk('a');
    expect(s.commit({ t: 'currency', cur: 'shillings', delta: 50, reason: 'quest' })).toBeNull();
    const r = s.commitMany([
      { t: 'item.grant', item: 'i1', def: 'equip.hat.tricorn', source: 'shop' },
      { t: 'currency', cur: 'shillings', delta: -80, reason: 'shop' },
    ]);
    expect(r[1]).toMatch(/not enough/);
    expect(s.state.wallet.shillings).toBe(50);
    expect(s.state.items.i1).toBeUndefined();
    expect(s.save.ops.length).toBe(1);
  });
  it('only equips owned items into the right slot', () => {
    const s = mk('a');
    expect(s.commit({ t: 'equip', slot: 'hat', item: 'nope' })).toMatch(/not owned/);
    s.commit({ t: 'item.grant', item: 'h1', def: 'equip.hat.tricorn', source: 'quest' });
    expect(s.commit({ t: 'equip', slot: 'main', item: 'h1' })).toMatch(/slot/);
    expect(s.commit({ t: 'equip', slot: 'hat', item: 'h1' })).toBeNull();
    expect(s.state.equipped.hat).toBe('h1');
  });
  it('never lets xp go down', () => {
    const s = mk('a');
    s.commit({ t: 'currency', cur: 'xp', delta: 10, reason: 'study' });
    expect(s.commit({ t: 'currency', cur: 'xp', delta: -5, reason: 'x' })).toMatch(/xp/);
  });
});

describe('merging two devices that changed progress while apart', () => {
  it('keeps both sides\' learning history, items and quest progress', () => {
    const base = mk('a');
    base.commit({ t: 'currency', cur: 'shillings', delta: 100, reason: 'start' });
    const phone = mk('phone', base.save);
    const laptop = mk('laptop', base.save);

    phone.commit({ t: 'review', fact: 3, ok: true, mode: 'flashcards' });
    phone.commit({ t: 'item.grant', item: 'p-hat', def: 'equip.hat.tricorn', source: 'boss' });
    phone.commit({ t: 'quest', quest: 'courier', stage: 2 });

    laptop.commit({ t: 'review', fact: 3, ok: false, mode: 'test-prep' });
    laptop.commit({ t: 'review', fact: 9, ok: true, mode: 'test-prep' });
    laptop.commit({ t: 'quest', quest: 'courier', stage: 1 });
    laptop.commit({ t: 'currency', cur: 'shillings', delta: -30, reason: 'shop' });

    const a = mergeSaves(phone.save, laptop.save).save;
    const b = mergeSaves(laptop.save, phone.save).save;
    const sa = reduce(a), sb = reduce(b);
    expect(sa).toEqual(sb); // same result whichever side merges
    expect(sa.facts[3]!.attempts).toBe(2);
    expect(sa.facts[9]!.correct).toBe(1);
    expect(sa.items['p-hat']).toBeDefined();
    expect(sa.quests.courier!.stage).toBe(2); // quests only move forward
    expect(sa.wallet.shillings).toBe(70);
  });
  it('replays spends deterministically so both devices agree when money runs short', () => {
    const base = mk('a');
    base.commit({ t: 'currency', cur: 'shillings', delta: 50, reason: 'start' });
    const x = mk('x', base.save), y = mk('y', base.save);
    x.commit({ t: 'currency', cur: 'shillings', delta: -40, reason: 'buy sail' });
    y.commit({ t: 'currency', cur: 'shillings', delta: -40, reason: 'buy hat' });
    const s1 = reduce(mergeSaves(x.save, y.save).save), s2 = reduce(mergeSaves(y.save, x.save).save);
    expect(s1.wallet.shillings).toBe(10);
    expect(s1.rejected.length).toBe(1);
    expect(s1).toEqual(s2);
  });
  it('drops malformed or tampered ops from a remote file', () => {
    const a = mk('a');
    const bad = structuredClone(a.save);
    bad.ops.push({ id: 'evil', dev: 'z', lc: 5, at: 0, t: 'currency', cur: 'shillings', delta: 1e9, reason: 'hack' } as never);
    bad.ops.push({ id: 'junk' } as never);
    const { report } = mergeSaves(a.save, bad);
    expect(report.malformed).toBe(2);
  });
  it('refuses to merge different profiles', () => {
    expect(() => mergeSaves(mk('a').save, mk('b').save)).toThrow();
  });
});

describe('storage and backups', () => {
  it('falls back to a backup if the main save is corrupted', () => {
    const storage = new MemoryStorage();
    const s = new SaveStore(storage, undefined, { device: 'd' });
    s.commit({ t: 'currency', cur: 'xp', delta: 5, reason: 'a' });
    s.commit({ t: 'currency', cur: 'xp', delta: 5, reason: 'b' });
    storage.write(SAVE_KEY, '{not json');
    const again = new SaveStore(storage, undefined, { device: 'd' });
    expect(again.state.wallet.xp).toBe(5);
  });
});

describe('migration from the original app', () => {
  const legacy = JSON.stringify({
    v: 1, xp: 420, coins: 310, m: { q1: { c: 4, w: 1, s: 3 }, q22: { c: 0, w: 2, s: 0 }, q999: { c: 1 } },
    cards: { q5: 1, q6: 1 }, owned: { tea: 1, minute: 2 }, avatar: 'minute', sound: false, streak: 4,
    best: { raid: 900, light: 1200 }, boss: { b1: 1 }, ach: { first: 1, quiz: 1 }, st: { ans: 7 }, upd: 1765000000000,
  });
  it('converts learning history, currency, collectibles and settings', () => {
    const r = migrateV1(legacy)!;
    expect(r.summary).toMatchObject({ facts: 2, answered: 7, xp: 420, shillings: 310, characters: 2, flashcards: 2, badges: 2 });
    const s = mk('d');
    s.importOps(r.ops, { key: 'colony2state.v1', raw: legacy, importedAt: 1 });
    expect(s.state.facts[1]).toMatchObject({ attempts: 5, correct: 4, wrong: 1, streak: 3 });
    expect(s.state.wallet).toMatchObject({ xp: 420, shillings: 310 });
    expect(Object.values(s.state.items).filter((i) => i.def === 'legacy.char.minute').length).toBe(2);
    expect(s.state.equipped.avatar).toBeDefined();
    expect(s.state.settings['audio.enabled']).toBe(false);
    expect(s.state.flashcards[5]).toBe(true);
    expect(s.save.legacy?.raw).toBe(legacy);
    expect(s.state.rejected).toEqual([]);
  });
  it('is idempotent: importing twice (or on two devices) does not double anything', () => {
    const s = mk('d');
    s.importOps(migrateV1(legacy)!.ops);
    s.importOps(migrateV1(legacy)!.ops);
    expect(s.state.wallet.xp).toBe(420);
    const other = mk('e', s.save);
    other.importOps(migrateV1(legacy)!.ops);
    expect(reduce(mergeSaves(s.save, other.save).save).wallet.shillings).toBe(310);
  });
  it('ignores saves that are not the old format', () => {
    expect(migrateV1('nope')).toBeNull();
    expect(migrateV1(JSON.stringify({ v: 7 }))).toBeNull();
  });
});
