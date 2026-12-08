import type { Dir, Pose, RigDef, RigPart, XY } from './types';
import { mul, trs, type Mat } from './mat';

export type Equipment = Partial<Record<string, string>>;

export interface DrawItem {
  key: string;
  kind: 'part' | 'overlay' | 'attach';
  part: string;
  asset: string;
  m: Mat;
  z: number;
  size: { w: number; h: number };
  pivot: XY;
  tint?: RigPart['tint'];
}

export interface SolveOptions {
  dir: Dir;
  /** Mirror the side view to face left. */
  flip?: boolean;
  pose?: Pose;
  equipment?: Equipment;
  /** Part ids to hide (e.g. hair under a hat). */
  hide?: string[];
  /** World position of the character's feet. */
  at?: XY;
  /** Swap a part's art (hairstyles, NPC heads): part id -> asset base id. */
  override?: Record<string, string>;
}

const jointOf = (p: RigPart, dir: Dir) => p.jointByDir?.[dir] ?? p.joint;

/**
 * Computes the world matrix and draw order of every visible part, overlay and attachment.
 * Pure: no rendering, so it is unit-tested and shared by every renderer.
 */
export function solveRig(rig: RigDef, o: SolveOptions): DrawItem[] {
  const { dir } = o;
  const pr = rig.proportions;
  const pose = o.pose ?? { parts: {} };
  const byId = new Map(rig.parts.map((p) => [p.id, p]));
  const world = new Map<string, Mat>();
  const out: DrawItem[] = [];
  const hide = new Set(o.hide ?? []);

  const r = pose.root ?? {};
  const flip = dir === 'side' && o.flip ? -1 : 1;
  const root = trs((o.at?.x ?? 0) + (r.x ?? 0) * pr.scale, (o.at?.y ?? 0) + (r.y ?? 0) * pr.scale, r.rot ?? 0, pr.scale * flip * (r.sx ?? 1), pr.scale * (r.sy ?? 1));

  const resolve = (p: RigPart): Mat => {
    const cached = world.get(p.id);
    if (cached) return cached;
    const parent = p.parent ? byId.get(p.parent) : undefined;
    const pm = parent ? resolve(parent) : root;
    const j = jointOf(p, dir);
    let jx = j.x, jy = j.y;
    if (!parent) jy *= pr.limbLength; // hips rise with longer legs
    if (parent?.role === 'limb') jy *= pr.limbLength; // hands and feet move to the end of longer limbs
    if (parent?.role === 'body' && p.role === 'limb') jx *= pr.bodyWidth; // shoulders widen with the body
    const pp = pose.parts[p.id] ?? {};
    let sx = (p.scale ?? 1) * (pp.sx ?? 1), sy = (p.scale ?? 1) * (pp.sy ?? 1);
    if (p.role === 'limb') sy *= pr.limbLength;
    if (p.role === 'body') sx *= pr.bodyWidth;
    // Head scale is inherited (face, hair and hat grow with the head). Limb and body
    // scale only stretch the part's own art; children are moved by the joint maths above.
    const hs = p.role === 'head' ? pr.headScale : 1;
    const m = mul(pm, trs(jx + (pp.x ?? 0), jy + (pp.y ?? 0), pp.rot ?? 0, hs, hs));
    world.set(p.id, m);
    world.set(p.id + '#draw', mul(m, trs(0, 0, 0, sx, sy)));
    return m;
  };

  for (const p of rig.parts) {
    resolve(p);
    const z = p.z[dir];
    if (z === undefined || !p.asset || hide.has(p.id)) continue;
    const baseAsset = o.override?.[p.id] ?? p.asset;
    let asset = `${baseAsset}.${dir}`;
    if (p.id === 'eyes') asset = `${baseAsset}.${pose.eyes ?? 'neutral'}.${dir}`;
    if (p.id === 'mouth') asset = `${baseAsset}.${pose.mouth ?? 'neutral'}.${dir}`;
    const m = world.get(p.id + '#draw') as Mat;
    out.push({ key: p.id, kind: 'part', part: p.id, asset, m, z, size: p.size, pivot: p.pivot, tint: p.tint });
  }

  for (const s of rig.slots) {
    const base = o.equipment?.[s.slot];
    if (!base) continue;
    if (s.overlays) {
      for (const partId of s.overlays) {
        const under = out.find((d) => d.kind === 'part' && d.part === partId);
        if (!under) continue;
        out.push({ ...under, key: `${s.slot}:${partId}`, kind: 'overlay', asset: `${base}.${partId}.${dir}`, z: under.z + 0.3, tint: undefined });
      }
    } else if (s.attach) {
      const a = rig.attachments.find((x) => x.id === s.attach);
      const z = a?.z[dir];
      if (!a || z === undefined) continue;
      const off = a.offsetByDir?.[dir] ?? a.offset;
      const pm = world.get(a.part) as Mat;
      const m = mul(pm, trs(off.x, off.y, a.rotation ?? 0, 1, 1));
      out.push({ key: `${s.slot}:${a.id}`, kind: 'attach', part: a.part, asset: s.directional ? `${base}.${dir}` : base, m, z, size: s.size, pivot: s.pivot });
    }
  }
  return out.sort((a, b) => a.z - b.z);
}
