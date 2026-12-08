import { fnv1a } from '@/core/hash';
import type { Op, OpBody } from './types';

/** The original single-file app's save (localStorage key "colony2state.v1"). */
export const LEGACY_KEY = 'colony2state.v1';

interface LegacyV1 {
  v: 1;
  xp?: number;
  coins?: number;
  m?: Record<string, { c?: number; w?: number; s?: number }>;
  cards?: Record<string, unknown>;
  owned?: Record<string, number>;
  avatar?: string;
  sound?: boolean;
  streak?: number;
  best?: Record<string, number>;
  boss?: Record<string, unknown>;
  ach?: Record<string, unknown>;
  st?: Record<string, number>;
  upd?: number;
}

export interface MigrationResult {
  ops: Op[];
  summary: { facts: number; answered: number; xp: number; shillings: number; characters: number; flashcards: number; badges: number };
}

const nonNeg = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/**
 * Converts an old save into v2 ops. Op ids are derived from the legacy text, so importing
 * the same old save twice (or on two devices) produces the same ops and merges cleanly.
 */
export function migrateV1(raw: string): MigrationResult | null {
  let j: LegacyV1;
  try { j = JSON.parse(raw); } catch { return null; }
  if (!j || j.v !== 1) return null;
  const tag = fnv1a(raw);
  const at = nonNeg(j.upd) || Date.now();
  const bodies: OpBody[] = [];
  const summary = { facts: 0, answered: 0, xp: 0, shillings: 0, characters: 0, flashcards: 0, badges: 0 };

  bodies.push({ t: 'migration', from: LEGACY_KEY, note: 'Imported progress from the original Colony to State app' });

  for (const [k, m] of Object.entries(j.m ?? {})) {
    const fact = Number(k.replace(/^q/, ''));
    if (!Number.isInteger(fact) || fact < 1 || fact > 100 || !m) continue;
    const correct = nonNeg(m.c), wrong = nonNeg(m.w);
    if (!correct && !wrong) continue;
    bodies.push({ t: 'legacy.fact', fact, correct, wrong, streak: nonNeg(m.s) });
    summary.facts++;
    summary.answered += correct + wrong;
  }
  const xp = nonNeg(j.xp), coins = nonNeg(j.coins);
  if (xp) { bodies.push({ t: 'currency', cur: 'xp', delta: xp, reason: 'migration' }); summary.xp = xp; }
  if (coins) { bodies.push({ t: 'currency', cur: 'shillings', delta: coins, reason: 'migration' }); summary.shillings = coins; }

  for (const [id, n] of Object.entries(j.owned ?? {})) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(id)) continue;
    const copies = Math.max(1, Math.min(nonNeg(n), 50));
    for (let c = 0; c < copies; c++) bodies.push({ t: 'item.grant', item: `legacy_${tag}_${id}_${c}`, def: `legacy.char.${id}`, source: 'migration' });
    summary.characters++;
  }
  if (j.avatar && j.owned?.[j.avatar]) bodies.push({ t: 'equip', slot: 'avatar', item: `legacy_${tag}_${j.avatar}_0` });

  for (const k of Object.keys(j.cards ?? {})) {
    const fact = Number(k.replace(/^q/, ''));
    if (Number.isInteger(fact) && fact >= 1 && fact <= 100) { bodies.push({ t: 'flashcard', fact, known: true }); summary.flashcards++; }
  }
  for (const id of Object.keys(j.ach ?? {})) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(id)) continue;
    bodies.push({ t: 'item.grant', item: `legacy_${tag}_badge_${id}`, def: `legacy.badge.${id}`, source: 'migration' });
    summary.badges++;
  }
  if (typeof j.sound === 'boolean') bodies.push({ t: 'setting', key: 'audio.enabled', value: j.sound });
  bodies.push({ t: 'setting', key: 'legacy.stats', value: { streak: nonNeg(j.streak), best: j.best ?? {}, bosses: Object.keys(j.boss ?? {}), totals: j.st ?? {} } });

  const ops = bodies.map((b, i) => ({ ...b, id: `mig_${tag}_${i}`, dev: 'legacy', lc: 0, at }) as Op);
  return { ops, summary };
}
