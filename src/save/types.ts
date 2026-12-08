/**
 * Save format v2: an append-only log of validated operations (event sourcing).
 *
 * Why: two devices (or a device and the cloud) can both change progress while apart.
 * Instead of keeping "whichever save has more progress", we keep every operation from
 * both sides (union by id), put them in one deterministic order, and replay them through
 * the same validation rules. Nothing legitimate is lost, and every device ends up with the
 * same result. The same reducer will run on the server to validate progression.
 */
export type Currency = 'xp' | 'shillings' | 'quills';

interface OpBase {
  /** Globally unique op id. Deterministic for migration ops so re-running is a no-op. */
  id: string;
  /** Device that created the op. */
  dev: string;
  /** Lamport clock: max(lc seen) + 1 at creation. Primary sort key. */
  lc: number;
  /** Wall-clock ms when created (informational; never trusted for ordering). */
  at: number;
}

export type OpBody =
  | { t: 'review'; fact: number; ok: boolean; mode: string; ms?: number; format?: string }
  | { t: 'currency'; cur: Currency; delta: number; reason: string }
  | { t: 'item.grant'; item: string; def: string; source: string }
  | { t: 'item.consume'; item: string; reason: string }
  | { t: 'equip'; slot: string; item: string | null }
  | { t: 'quest'; quest: string; stage: number; done?: boolean }
  | { t: 'setting'; key: string; value: unknown }
  | { t: 'flashcard'; fact: number; known: boolean }
  | { t: 'legacy.fact'; fact: number; correct: number; wrong: number; streak: number }
  | { t: 'migration'; from: string; note: string };

export type Op = OpBase & OpBody;
export type OpType = OpBody['t'];

export interface SaveFile {
  schema: 2;
  profileId: string;
  createdAt: number;
  ops: Op[];
  /** Raw legacy save kept as a backup, never deleted automatically. */
  legacy?: { key: string; raw: string; importedAt: number };
}

export interface FactStats {
  attempts: number;
  correct: number;
  wrong: number;
  /** Current run of correct answers. */
  streak: number;
  lastAt: number;
  /** Reviews from the old app, folded in once. */
  legacy?: { correct: number; wrong: number; streak: number };
}

export interface ItemInstance { id: string; def: string; source: string; grantedLc: number }

export interface QuestState { stage: number; done: boolean }

export interface Rejection { op: string; t: OpType; reason: string }

export interface DerivedState {
  facts: Record<number, FactStats>;
  wallet: Record<Currency, number>;
  items: Record<string, ItemInstance>;
  equipped: Record<string, string>;
  quests: Record<string, QuestState>;
  settings: Record<string, unknown>;
  flashcards: Record<number, boolean>;
  /** One-time rewards already paid out, by currency and reason. */
  claims: Record<string, number>;
  rejected: Rejection[];
  opCount: number;
  /** Highest lamport clock per device: a version vector for sync. */
  heads: Record<string, number>;
}
