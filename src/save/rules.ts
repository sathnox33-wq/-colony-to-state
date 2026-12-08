import type { Op } from './types';

/**
 * Game rules the save needs to validate operations. Injected so the save module stays
 * independent of RPG content, and so the server can run the exact same checks.
 */
export interface SaveRules {
  /** Equipment slot an item definition fits, or null if it can't be equipped. */
  slotOf(def: string): string | null;
  /** Whether an item definition may be gifted (duplicate cosmetics only). */
  giftable(def: string): boolean;
  /** Valid fact ids (1..100 for this content pack). */
  isFact(id: number): boolean;
}

export const defaultRules: SaveRules = {
  slotOf: (def) => {
    const m = /^equip\.(hat|body|hands|feet|main|off|back|charm)\./.exec(def);
    if (m) return m[1] as string;
    if (def.startsWith('legacy.char.') || def.startsWith('cosmetic.avatar.')) return 'avatar';
    return null;
  },
  giftable: (def) => def.startsWith('cosmetic.') || def.startsWith('legacy.char.'),
  isFact: (id) => Number.isInteger(id) && id >= 1 && id <= 100,
};

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 200;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Structural check: rejects ops that are malformed or from a tampered file. */
export function wellFormed(o: unknown): o is Op {
  if (!o || typeof o !== 'object') return false;
  const op = o as Record<string, unknown>;
  if (!isStr(op.id) || !isStr(op.dev) || !isNum(op.lc) || op.lc < 0 || !isNum(op.at)) return false;
  switch (op.t) {
    case 'review': return isNum(op.fact) && typeof op.ok === 'boolean' && isStr(op.mode);
    case 'currency': return (op.cur === 'xp' || op.cur === 'shillings' || op.cur === 'quills') && isNum(op.delta) && Number.isInteger(op.delta) && Math.abs(op.delta) <= 1_000_000 && isStr(op.reason);
    case 'item.grant': return isStr(op.item) && isStr(op.def) && isStr(op.source);
    case 'item.consume': return isStr(op.item) && isStr(op.reason);
    case 'equip': return isStr(op.slot) && (op.item === null || isStr(op.item));
    case 'quest': return isStr(op.quest) && isNum(op.stage) && op.stage >= 0 && Number.isInteger(op.stage);
    case 'setting': return isStr(op.key);
    case 'flashcard': return isNum(op.fact) && typeof op.known === 'boolean';
    case 'legacy.fact': return isNum(op.fact) && isNum(op.correct) && isNum(op.wrong) && isNum(op.streak) && op.correct >= 0 && op.wrong >= 0 && op.streak >= 0;
    case 'migration': return isStr(op.from) && typeof op.note === 'string';
    default: return false;
  }
}
