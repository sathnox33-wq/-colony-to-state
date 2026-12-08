import { Graphics } from 'pixi.js';
import { h, seg, range, copyText, toast } from '@/ui/dom';
import { mountPixi } from '@/app/pixi';
import { assets } from '@/app/services';
import { RigView } from '@/rig/pixiRig';
import { HUMANOID } from '@/rig/humanoid';
import { solveRig, type Equipment } from '@/rig/solve';
import { Animator, CLIPS } from '@/rig/anim';
import type { Dir, RigDef } from '@/rig/types';
import { HAIRSTYLES, STARTER_GEAR } from '@/assets/defaultManifest';

const STORE_KEY = 'c2s.rig.humanoid.v1';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export async function rigLabView(el: HTMLElement) {
  let rig: RigDef = structuredClone(HUMANOID);
  try { const saved = localStorage.getItem(STORE_KEY); if (saved) rig = { ...rig, ...JSON.parse(saved) }; } catch { /* ignore */ }
  let dir: Dir = 'front', flip = false, moveSpeed = 0, showGuide = true, zoom = 1;
  let hair: string = 'short';
  const equipment: Equipment = { hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat', feet: 'equip.feet.boots' };
  const anim = new Animator(dir);
  let selected = 'head';

  const stage = h('div', { class: 'stage', style: 'background:linear-gradient(#cdeefa,#a7dc8f 72%)' });
  const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ proportions: rig.proportions, parts: rig.parts, attachments: rig.attachments })); } catch { /* ignore */ } };

  // ---------- controls ----------
  const clipButtons = (group: string) => h('div', { class: 'seg' }, ...CLIPS.filter((c) => c.group === group).map((c) => h('button', { type: 'button', onclick: () => { anim.play(c.id); if (c.loop && c.group === 'move') moveSpeed = c.id === 'walk' ? 160 : c.id === 'run' ? 320 : 0; } }, c.label)));
  const prop = (label: string, key: keyof RigDef['proportions'], min: number, max: number) =>
    range(label, min, max, 0.01, rig.proportions[key], (v) => { rig.proportions[key] = v; persist(); }).el;

  const partSel = h('select', { class: 'input', 'aria-label': 'Part' }, ...rig.parts.filter((p) => p.asset).map((p) => h('option', { value: p.id, selected: p.id === selected }, p.id))) as HTMLSelectElement;
  const partBox = h('div', { class: 'stack' });
  const renderPart = () => {
    const p = rig.parts.find((x) => x.id === selected)!;
    const j = p.jointByDir?.[dir] ?? p.joint;
    const setJ = (k: 'x' | 'y', v: number) => { if (p.jointByDir?.[dir]) p.jointByDir[dir]![k] = v; else p.joint[k] = v; persist(); };
    partBox.replaceChildren(
      h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, `Art: ${p.asset}.${dir} · ${p.size.w}x${p.size.h}px`),
      range('Pivot X', 0, 1, 0.01, p.pivot.x, (v) => { p.pivot.x = v; persist(); }).el,
      range('Pivot Y', 0, 1, 0.01, p.pivot.y, (v) => { p.pivot.y = v; persist(); }).el,
      range(`Joint X (${dir})`, -200, 200, 1, j.x, (v) => setJ('x', v)).el,
      range(`Joint Y (${dir})`, -200, 200, 1, j.y, (v) => setJ('y', v)).el,
      range('Part scale', 0.3, 2, 0.01, p.scale ?? 1, (v) => { p.scale = v; persist(); }).el,
      range(`Draw order (${dir})`, -2, 16, 0.1, p.z[dir] ?? 0, (v) => { p.z[dir] = v; persist(); }, (v) => v.toFixed(1)).el,
      h('label', { class: 'field' }, 'Preview your own PNG for this part',
        (() => { const f = h('input', { type: 'file', accept: 'image/png,image/webp' }) as HTMLInputElement; f.addEventListener('change', async () => { const file = f.files?.[0]; if (!file) return; const id = `${p.id === 'eyes' || p.id === 'mouth' ? `${p.asset}.neutral` : p.asset}.${dir}`; await assets.setPreview(id, file); const issues = assets.info(id)?.issues ?? []; toast(issues.length ? `${issues[0]!.message}` : 'Previewing your art', issues.some((i) => i.severity === 'error') ? 'bad' : 'good'); }); return f; })()),
    );
  };
  partSel.addEventListener('change', () => { selected = partSel.value; renderPart(); });

  const gearRows = (['hat', 'body', 'hands', 'feet', 'main', 'off', 'back'] as const).map((slot) => {
    const opts = STARTER_GEAR.filter((g) => g.slot === slot);
    const sel = h('select', { class: 'input', 'aria-label': slot }, h('option', { value: '' }, 'None'), ...opts.map((g) => h('option', { value: g.def, selected: equipment[slot] === g.def }, g.name))) as HTMLSelectElement;
    sel.addEventListener('change', () => { equipment[slot] = sel.value || undefined; });
    return h('label', { class: 'range', style: 'grid-template-columns:5em minmax(0,1fr)' }, h('span', {}, slot), sel);
  });

  const colour = (label: string, key: 'skin' | 'hair' | 'eyes') => {
    const i = h('input', { type: 'color', value: hex(view.tints[key]), 'aria-label': label, style: 'width:48px;height:36px;border:0;background:none' }) as HTMLInputElement;
    i.addEventListener('input', () => (view.tints[key] = parseInt(i.value.slice(1), 16)));
    return h('label', { class: 'row', style: 'font-weight:800;font-size:14px' }, i, label);
  };

  const view = new RigView(assets);
  const controls = h('div', { class: 'panel controls' },
    h('div', {}, h('h3', { style: 'margin-bottom:8px' }, 'Facing'),
      seg([{ value: 'front', label: 'Front' }, { value: 'back', label: 'Back' }, { value: 'side', label: 'Side' }, { value: 'left', label: 'Side (left)' }], 'front', (v) => { dir = v === 'left' ? 'side' : (v as Dir); flip = v === 'left'; anim.dir = dir; renderPart(); })),
    h('div', {}, h('h3', { style: 'margin-bottom:8px' }, 'Move'), clipButtons('move'), h('div', { style: 'margin-top:8px' }, range('Walk speed', 0, 400, 1, 0, (v) => (moveSpeed = v)).el)),
    h('details', { open: true }, h('summary', {}, 'Actions and states'), h('div', { class: 'stack' }, clipButtons('action'), clipButtons('state'))),
    h('details', {}, h('summary', {}, 'Emotes'), clipButtons('emote')),
    h('details', { open: true }, h('summary', {}, 'Equipment'), h('div', { class: 'stack' }, ...gearRows)),
    h('details', {}, h('summary', {}, 'Look'), h('div', { class: 'stack' },
      h('label', { class: 'range', style: 'grid-template-columns:5em minmax(0,1fr)' }, h('span', {}, 'Hair'), (() => { const s = h('select', { class: 'input' }, ...HAIRSTYLES.map((x) => h('option', { value: x }, x))) as HTMLSelectElement; s.addEventListener('change', () => (hair = s.value)); return s; })()),
      h('div', { class: 'row' }, colour('Skin', 'skin'), colour('Hair', 'hair')))),
    h('details', {}, h('summary', {}, 'Proportions'), h('div', { class: 'stack' },
      prop('Overall scale', 'scale', 0.2, 1.2), prop('Head size', 'headScale', 0.6, 1.6), prop('Limb length', 'limbLength', 0.6, 1.6), prop('Body width', 'bodyWidth', 0.6, 1.6))),
    h('details', {}, h('summary', {}, 'Parts and pivots'), h('div', { class: 'stack' }, partSel, partBox,
      h('label', { class: 'row', style: 'font-weight:800' }, (() => { const c = h('input', { type: 'checkbox', style: 'width:22px;height:22px' }) as HTMLInputElement; c.addEventListener('change', () => (view.showPivots = c.checked)); return c; })(), 'Show pivots and attachment points'))),
    h('details', {}, h('summary', {}, 'View'), h('div', { class: 'stack' },
      range('Zoom', 0.5, 3, 0.01, zoom, (v) => (zoom = v)).el,
      h('label', { class: 'row', style: 'font-weight:800' }, (() => { const c = h('input', { type: 'checkbox', checked: true, style: 'width:22px;height:22px' }) as HTMLInputElement; c.addEventListener('change', () => (showGuide = c.checked)); return c; })(), 'Tile grid and height guide'))),
    h('div', { class: 'row' },
      h('button', { class: 'btn small sky', onclick: () => copyText(JSON.stringify({ proportions: rig.proportions, parts: rig.parts, attachments: rig.attachments }, null, 2)) }, 'Copy rig settings'),
      h('button', { class: 'btn small plain', onclick: () => { rig = structuredClone(HUMANOID); try { localStorage.removeItem(STORE_KEY); } catch { /* */ } toast('Rig reset'); renderPart(); } }, 'Reset')),
  );
  renderPart();

  el.append(
    h('h1', {}, 'Rig Lab'),
    h('p', { class: 'muted', style: 'max-width:60em' }, 'The character is built from separate parts that the game animates, so every hat, coat and tool works with every move. Everything here is adjustable for when your custom art arrives: pivots, joints, draw order and proportions. Changes are kept in this browser; "Copy rig settings" gives you the numbers to keep.'),
    h('div', { class: 'lab' }, stage, controls),
  );

  const { app, dispose } = await mountPixi(stage, 0xa7dc8f);
  const guide = new Graphics();
  app.stage.addChild(guide, view.root);
  let travelled = 0;
  app.ticker.add((t) => {
    const dt = t.deltaMS / 1000;
    if (!anim.busy && ['walk', 'run'].includes(anim.base) === false && moveSpeed > 0) anim.setBase(moveSpeed > 240 ? 'run' : 'walk');
    if (!anim.busy && moveSpeed === 0 && ['walk', 'run'].includes(anim.base)) anim.setBase('idle');
    const moved = moveSpeed * dt;
    travelled += moved;
    const pose = anim.update(dt, moved / rig.proportions.scale);
    const W = app.screen.width, H = app.screen.height;
    const k = Math.min(W / 420, H / 380) * zoom;
    const gx = W / 2, gy = H * 0.8;
    guide.clear();
    if (showGuide) {
      const tile = assets.manifest.render.tile * k;
      const off = (travelled * k) % tile;
      for (let x = (gx - off) % tile; x < W; x += tile) guide.moveTo(x, 0).lineTo(x, H);
      for (let y = gy % tile; y < H; y += tile) guide.moveTo(0, y).lineTo(W, y);
      guide.stroke({ color: 0x1e4636, alpha: 0.12, width: 1 });
      guide.moveTo(0, gy).lineTo(W, gy).stroke({ color: 0x1e4636, alpha: 0.35, width: 2 });
      const top = gy - rig.targetHeight * k;
      guide.moveTo(gx - 90 * k, top).lineTo(gx + 90 * k, top).stroke({ color: 0xc8323a, alpha: 0.5, width: 2 });
    }
    view.root.position.set(gx, gy);
    view.root.scale.set(k);
    const override = { hair_front: `char.hair.${hair}.front`, hair_back: `char.hair.${hair}.back` };
    view.render(solveRig(rig, { dir, flip, pose, equipment, override, hide: equipment.hat ? ['hair_front'] : [] }));
  });
  const off = assets.on('change', () => undefined);
  return () => { off(); view.destroy(); dispose(); };
}
