import type { Op, SaveFile } from './types';
import { wellFormed } from './rules';
import { compareOps } from './reduce';

export interface MergeReport { added: number; duplicates: number; malformed: number; conflicts: string[] }

/**
 * Merges two saves of the same profile. Operations are unioned by id, so neither side's
 * legitimate progress is discarded. Ops with the same id but different content are a
 * conflict (tampering or a bug): the local copy is kept and the conflict is reported.
 */
export function mergeSaves(local: SaveFile, remote: SaveFile): { save: SaveFile; report: MergeReport } {
  if (local.profileId !== remote.profileId) throw new Error('Cannot merge saves from different profiles');
  const byId = new Map<string, Op>();
  for (const op of local.ops) byId.set(op.id, op);
  const report: MergeReport = { added: 0, duplicates: 0, malformed: 0, conflicts: [] };
  for (const op of remote.ops) {
    if (!wellFormed(op)) { report.malformed++; continue; }
    const mine = byId.get(op.id);
    if (!mine) { byId.set(op.id, op); report.added++; continue; }
    if (JSON.stringify(mine) === JSON.stringify(op)) report.duplicates++;
    else report.conflicts.push(op.id);
  }
  const ops = [...byId.values()].sort(compareOps);
  return {
    save: {
      ...local,
      createdAt: Math.min(local.createdAt, remote.createdAt),
      ops,
      legacy: local.legacy ?? remote.legacy,
    },
    report,
  };
}
