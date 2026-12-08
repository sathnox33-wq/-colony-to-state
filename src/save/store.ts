import { newId } from '@/core/ids';
import { Emitter } from '@/core/events';
import type { DerivedState, Op, OpBody, SaveFile } from './types';
import { apply, reduce } from './reduce';
import { defaultRules, wellFormed, type SaveRules } from './rules';
import { mergeSaves, type MergeReport } from './merge';

/** Where a save file lives. Local storage now; the cloud (Firebase) adapter comes in Stage 5. */
export interface StorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}

export class MemoryStorage implements StorageAdapter {
  map = new Map<string, string>();
  read(k: string) { return this.map.get(k) ?? null; }
  write(k: string, v: string) { this.map.set(k, v); }
  remove(k: string) { this.map.delete(k); }
}

/** localStorage that never throws (it can be missing or full in some browsers). */
export class BrowserStorage implements StorageAdapter {
  ok = true;
  read(k: string) { try { return localStorage.getItem(k); } catch { this.ok = false; return null; } }
  write(k: string, v: string) { try { localStorage.setItem(k, v); } catch { this.ok = false; } }
  remove(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
}

export const SAVE_KEY = 'c2s.save.v2';
const BACKUPS = 3;

type Events = { change: DerivedState; rejected: { op: Op; reason: string } };

/**
 * Owns the player's save: commits validated ops, persists with rotating backups,
 * merges remote copies, and exposes the derived state.
 */
export class SaveStore extends Emitter<Events> {
  save: SaveFile;
  state: DerivedState;
  readonly device: string;
  private lc = 0;

  constructor(private storage: StorageAdapter, private rules: SaveRules = defaultRules, opts: { device?: string; save?: SaveFile } = {}) {
    super();
    this.device = opts.device ?? SaveStore.deviceId(storage);
    this.save = opts.save ?? SaveStore.loadFrom(storage) ?? SaveStore.fresh();
    this.state = reduce(this.save, rules);
    this.lc = this.save.ops.reduce((m, o) => Math.max(m, o.lc), 0);
  }

  static fresh(): SaveFile {
    return { schema: 2, profileId: newId('p', 16), createdAt: Date.now(), ops: [] };
  }

  static deviceId(storage: StorageAdapter): string {
    let id = storage.read('c2s.device');
    if (!id) { id = newId('d', 10); storage.write('c2s.device', id); }
    return id;
  }

  /** Reads the newest save that parses and validates, falling back through backups. */
  static loadFrom(storage: StorageAdapter): SaveFile | null {
    for (const key of [SAVE_KEY, ...Array.from({ length: BACKUPS }, (_, i) => `${SAVE_KEY}.bak${i + 1}`)]) {
      const raw = storage.read(key);
      if (!raw) continue;
      const parsed = SaveStore.parse(raw);
      if (parsed) return parsed;
    }
    return null;
  }

  static parse(raw: string): SaveFile | null {
    try {
      const j = JSON.parse(raw) as SaveFile;
      if (j?.schema !== 2 || typeof j.profileId !== 'string' || !Array.isArray(j.ops)) return null;
      j.ops = j.ops.filter(wellFormed);
      return j;
    } catch { return null; }
  }

  /** Validates and commits one operation. Returns the rejection reason, or null when applied. */
  commit(body: OpBody): string | null {
    return this.commitMany([body])[0] ?? null;
  }

  /**
   * Commits several ops as one transaction: if any is rejected, none are kept.
   * Returns one reason per op (null where it would have applied).
   */
  commitMany(bodies: OpBody[]): (string | null)[] {
    const trial = structuredClone(this.state);
    const ops: Op[] = bodies.map((b) => ({ ...b, id: newId('o'), dev: this.device, lc: ++this.lc, at: Date.now() }) as Op);
    const reasons = ops.map((op) => (wellFormed(op) ? apply(trial, op, this.rules) : 'malformed'));
    if (reasons.some((r) => r)) {
      this.lc -= ops.length;
      ops.forEach((op, i) => reasons[i] && this.emit('rejected', { op, reason: reasons[i] as string }));
      return reasons;
    }
    this.save.ops.push(...ops);
    trial.opCount += ops.length;
    for (const op of ops) trial.heads[op.dev] = op.lc;
    this.state = trial;
    this.persist();
    this.emit('change', this.state);
    return reasons;
  }

  merge(remote: SaveFile): MergeReport {
    const { save, report } = mergeSaves(this.save, remote);
    this.save = save;
    this.state = reduce(save, this.rules);
    this.lc = save.ops.reduce((m, o) => Math.max(m, o.lc), this.lc);
    this.persist();
    this.emit('change', this.state);
    return report;
  }

  /** Adds ops built elsewhere (migration). Ids are kept so re-imports deduplicate. */
  importOps(ops: Op[], legacy?: SaveFile['legacy']): MergeReport {
    return this.merge({ ...this.save, ops, legacy: legacy ?? this.save.legacy });
  }

  persist() {
    const raw = JSON.stringify(this.save);
    // Rotate backups only when the current save is valid, so a bad write never pushes out good copies.
    const current = this.storage.read(SAVE_KEY);
    if (current && SaveStore.parse(current)) {
      for (let i = BACKUPS; i > 1; i--) {
        const prev = this.storage.read(`${SAVE_KEY}.bak${i - 1}`);
        if (prev) this.storage.write(`${SAVE_KEY}.bak${i}`, prev);
      }
      this.storage.write(`${SAVE_KEY}.bak1`, current);
    }
    this.storage.write(SAVE_KEY, raw);
  }

  exportCode(): string { return JSON.stringify(this.save); }
}
