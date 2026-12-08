import { HUMANOID } from './humanoid';
import type { RigDef } from './types';

export const RIG_STORE_KEY = 'c2s.rig.humanoid.v1';

/** The humanoid rig with any pivots, joints and proportions tuned in the Rig Lab on this device. */
export function loadUserRig(): RigDef {
  let rig: RigDef = structuredClone(HUMANOID);
  try { const saved = localStorage.getItem(RIG_STORE_KEY); if (saved) rig = { ...rig, ...JSON.parse(saved) }; } catch { /* ignore */ }
  return rig;
}
