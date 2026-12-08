import { buildDefaultManifest } from '@/assets/defaultManifest';
import { validateManifest, validateImage } from '@/assets/validate';
import type { AssetEntry } from '@/assets/types';
import { HUMANOID } from '@/rig/humanoid';
import { solveRig } from '@/rig/solve';
import { CLIPS, Animator, blendPose } from '@/rig/anim';
import { DIRS } from '@/rig/types';
import { apply } from '@/rig/mat';

describe('asset manifest', () => {
  const m = buildDefaultManifest();
  it('is valid', () => {
    expect(validateManifest(m).filter((i) => i.severity === 'error')).toEqual([]);
  });
  it('covers every asset the rig can ask for, in every direction, mood and starter item', () => {
    const ids = new Set(m.entries.map((e) => e.id));
    const equipment = { hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat', hands: 'equip.hands.gloves', feet: 'equip.feet.boots', main: 'equip.main.walking_stick', off: 'equip.off.lantern', back: 'equip.back.satchel' };
    for (const dir of DIRS) for (const clip of CLIPS) for (const t of [0, 0.2, 0.5]) {
      const pose = clip.pose({ t, dir, phase: t, speed: 0 });
      for (const d of solveRig(HUMANOID, { dir, pose, equipment })) expect(ids.has(d.asset), `${d.asset} (${clip.id})`).toBe(true);
    }
  });
  it('catches broken entries', () => {
    const bad: AssetEntry[] = [
      { id: 'Char.Bad Id', kind: 'image', size: { w: 10, h: 10 } },
      { id: 'zzz.thing.x', kind: 'image', size: { w: 10, h: 10 } },
      { id: 'fx.sheet.x', kind: 'sheet', size: { w: 100, h: 10 }, frames: { cols: 3, rows: 1 } },
      { id: 'ui.panel.x', kind: 'nineslice', size: { w: 100, h: 100 }, slice: { l: 60, t: 10, r: 60, b: 10 } },
      { id: 'icon.item.x', kind: 'image', size: { w: 10, h: 10 }, anchor: { x: 2, y: 0 } },
    ];
    const issues = validateManifest({ ...m, entries: bad });
    expect(new Set(issues.map((i) => i.id))).toEqual(new Set(bad.map((b) => b.id)));
  });
  it('checks delivered images', () => {
    const e: AssetEntry = { id: 'char.body.head.front', kind: 'image', size: { w: 192, h: 192 } };
    const ok = { w: 192, h: 192, cornerAlpha: [0, 0, 0, 0], hasAlpha: true, edgeCoverage: 0 };
    expect(validateImage(e, ok)).toEqual([]);
    expect(validateImage(e, { ...ok, w: 384, h: 384 })[0]!.severity).toBe('warn'); // 4x art: same shape
    expect(validateImage(e, { ...ok, w: 300, h: 192 })[0]!.severity).toBe('error'); // would stretch
    expect(validateImage(e, { ...ok, hasAlpha: false })[0]!.message).toMatch(/transparent/);
    expect(validateImage(e, { ...ok, cornerAlpha: [255, 0, 0, 0] })[0]!.severity).toBe('warn');
  });
});

describe('rig', () => {
  it('stands on the ground at about the target height', () => {
    const items = solveRig(HUMANOID, { dir: 'front' });
    let minY = Infinity, maxY = -Infinity;
    for (const d of items) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const p = apply(d.m, (u - d.pivot.x) * d.size.w, (v - d.pivot.y) * d.size.h);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const h = maxY - minY;
    expect(maxY).toBeGreaterThan(-5);
    expect(maxY).toBeLessThan(25);
    expect(h).toBeGreaterThan(HUMANOID.targetHeight * 0.8);
    expect(h).toBeLessThan(HUMANOID.targetHeight * 1.5);
  });
  it('hides the face from behind and mirrors the side view', () => {
    expect(solveRig(HUMANOID, { dir: 'back' }).some((d) => d.part === 'eyes')).toBe(false);
    const r = solveRig(HUMANOID, { dir: 'side' }).find((d) => d.part === 'head')!;
    const l = solveRig(HUMANOID, { dir: 'side', flip: true }).find((d) => d.part === 'head')!;
    expect(l.m[0]).toBeCloseTo(-r.m[0]);
  });
  it('moves hands and feet with the proportion sliders', () => {
    const base = solveRig(HUMANOID, { dir: 'front' }).find((d) => d.part === 'head')!;
    const tall = solveRig({ ...HUMANOID, proportions: { ...HUMANOID.proportions, limbLength: 1.4 } }, { dir: 'front' }).find((d) => d.part === 'head')!;
    expect(tall.m[5]).toBeLessThan(base.m[5]); // head is higher with longer legs
    const big = solveRig({ ...HUMANOID, proportions: { ...HUMANOID.proportions, headScale: 1.3 } }, { dir: 'front', equipment: { hat: 'equip.hat.tricorn' } });
    const small = solveRig(HUMANOID, { dir: 'front', equipment: { hat: 'equip.hat.tricorn' } });
    expect(big.find((d) => d.kind === 'attach')!.m[5]).toBeLessThan(small.find((d) => d.kind === 'attach')!.m[5]); // hat rides the bigger head
  });
  it('draws equipment overlays just above the part they cover', () => {
    const items = solveRig(HUMANOID, { dir: 'front', equipment: { body: 'equip.body.waistcoat' } });
    const torso = items.findIndex((d) => d.key === 'torso'), coat = items.findIndex((d) => d.key === 'body:torso');
    expect(coat).toBeGreaterThan(torso);
  });
  it('crossfades and returns from one-shot clips', () => {
    const a = new Animator('side');
    a.play('swing');
    expect(a.busy).toBe(true);
    for (let i = 0; i < 60; i++) a.update(1 / 60);
    expect(a.busy).toBe(false);
    expect(a.current).toBe('idle');
    const mid = blendPose({ parts: { arm_r: { rot: 0 } } }, { parts: { arm_r: { rot: 100 } } }, 0.5);
    expect(mid.parts.arm_r!.rot).toBe(50);
  });
  it('advances the walk cycle by distance so feet do not slide', () => {
    const a = new Animator('side');
    a.setBase('walk');
    a.update(0.5, 75);
    expect(a.phase).toBeCloseTo(0.5);
  });
});
