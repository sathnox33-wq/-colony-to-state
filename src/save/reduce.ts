import type { DerivedState, FactStats, Op, SaveFile } from './types';
import { defaultRules, wellFormed, type SaveRules } from './rules';

/** Deterministic total order: lamport clock, then device, then op id. */
export function compareOps(a: Op, b: Op): number {
  return a.lc - b.lc || (a.dev < b.dev ? -1 : a.dev > b.dev ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function emptyState(): DerivedState {
  return {
    facts: {}, wallet: { xp: 0, shillings: 0, quills: 0 }, items: {}, equipped: {}, quests: {},
    settings: {}, flashcards: {}, claims: {}, rejected: [], opCount: 0, heads: {},
  };
}

const fact = (s: DerivedState, id: number): FactStats =>
  (s.facts[id] ??= { attempts: 0, correct: 0, wrong: 0, streak: 0, lastAt: 0 });

/**
 * Applies one op to the state if it passes the rules. Returns a rejection reason, or null.
 * Rules are order-independent where they can be (quests only move forward) and
 * deterministic everywhere else, because every device replays ops in the same order.
 */
export function apply(s: DerivedState, op: Op, rules: SaveRules = defaultRules): string | null {
  switch (op.t) {
    case 'review': {
      if (!rules.isFact(op.fact)) return 'unknown fact';
      const f = fact(s, op.fact);
      f.attempts++;
      if (op.ok) { f.correct++; f.streak++; } else { f.wrong++; f.streak = 0; }
      f.lastAt = Math.max(f.lastAt, op.at);
      return null;
    }
    case 'legacy.fact': {
      if (!rules.isFact(op.fact)) return 'unknown fact';
      const f = fact(s, op.fact);
      if (f.legacy) return 'legacy already imported for this fact';
      f.legacy = { correct: op.correct, wrong: op.wrong, streak: op.streak };
      f.attempts += op.correct + op.wrong;
      f.correct += op.correct;
      f.wrong += op.wrong;
      if (f.attempts === op.correct + op.wrong) f.streak = op.streak;
      return null;
    }
    case 'currency': {
      // One-time rewards (a chest, a lost page) carry a "once:" reason. If two devices both
      // claimed it while apart, only the first claim in the merged order pays out.
      if (op.reason.startsWith('once:')) {
        const key = `${op.cur}:${op.reason}`;
        if (s.claims[key]) return 'reward already claimed';
        s.claims[key] = op.lc;
      }
      const next = s.wallet[op.cur] + op.delta;
      if (next < 0) return `not enough ${op.cur}`;
      if (op.cur === 'xp' && op.delta < 0) return 'xp cannot be spent';
      s.wallet[op.cur] = next;
      return null;
    }
    case 'item.grant': {
      if (s.items[op.item]) return 'item id already exists';
      s.items[op.item] = { id: op.item, def: op.def, source: op.source, grantedLc: op.lc };
      return null;
    }
    case 'item.consume': {
      if (!s.items[op.item]) return 'item not owned';
      delete s.items[op.item];
      for (const [slot, id] of Object.entries(s.equipped)) if (id === op.item) delete s.equipped[slot];
      return null;
    }
    case 'equip': {
      if (op.item === null) { delete s.equipped[op.slot]; return null; }
      const it = s.items[op.item];
      if (!it) return 'item not owned';
      if (rules.slotOf(it.def) !== op.slot) return 'item does not fit that slot';
      s.equipped[op.slot] = op.item;
      return null;
    }
    case 'quest': {
      const q = (s.quests[op.quest] ??= { stage: 0, done: false });
      q.stage = Math.max(q.stage, op.stage);
      q.done = q.done || !!op.done;
      return null;
    }
    case 'setting':
      s.settings[op.key] = op.value;
      return null;
    case 'flashcard':
      if (!rules.isFact(op.fact)) return 'unknown fact';
      s.flashcards[op.fact] = op.known;
      return null;
    case 'migration':
      return null;
  }
}

/** Rebuilds the full state from a save file. Pure and deterministic. */
export function reduce(save: SaveFile, rules: SaveRules = defaultRules): DerivedState {
  const s = emptyState();
  const ops = save.ops.filter(wellFormed).slice().sort(compareOps);
  for (const op of ops) {
    s.heads[op.dev] = Math.max(s.heads[op.dev] ?? 0, op.lc);
    const why = apply(s, op, rules);
    if (why) s.rejected.push({ op: op.id, t: op.t, reason: why });
    else s.opCount++;
  }
  return s;
}
