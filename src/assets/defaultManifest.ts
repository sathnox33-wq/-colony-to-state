import type { AssetEntry, Manifest } from './types';
import { HUMANOID } from '@/rig/humanoid';
import { DIRS, type Dir } from '@/rig/types';

export const MOODS = ['neutral', 'happy', 'think', 'oops', 'cheer', 'blink', 'hurt'] as const;
export const HAIRSTYLES = ['short', 'ponytail', 'curly'] as const;
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mastery'] as const;

const PAL = { pine: '#2F6B4F', deep: '#1E4636', tobacco: '#D9782D', gold: '#F2C14E', sky: '#6EC1E4', cream: '#FFF4DC', ink: '#2B2233', clay: '#B5533C', wood: '#8A5A33', stone: '#9AA3A8' };

const E = (e: AssetEntry) => e;
const dirs = (fn: (d: Dir) => AssetEntry) => DIRS.map(fn);

function bodyEntries(): AssetEntry[] {
  const out: AssetEntry[] = [];
  for (const p of HUMANOID.parts) {
    if (!p.asset || p.id.startsWith('hair') || p.id === 'eyes' || p.id === 'mouth') continue;
    for (const d of DIRS) if (p.z[d] !== undefined) out.push({ id: `${p.asset}.${d}`, kind: 'image', size: p.size, anchor: p.pivot, tintable: !!p.tint, placeholder: { shape: p.placeholder.shape, color: p.placeholder.color } });
  }
  for (const style of HAIRSTYLES) for (const layer of ['back', 'front'] as const) {
    const part = HUMANOID.parts.find((p) => p.id === `hair_${layer}`)!;
    for (const d of DIRS) out.push({ id: `char.hair.${style}.${layer}.${d}`, kind: 'image', size: part.size, anchor: part.pivot, tintable: true, placeholder: { shape: style === 'curly' ? 'round' : part.placeholder.shape, color: layer === 'back' ? '#6b3f1e' : '#8a5430' } });
  }
  for (const feat of ['eyes', 'mouth'] as const) {
    const part = HUMANOID.parts.find((p) => p.id === feat)!;
    for (const m of MOODS) for (const d of ['front', 'side'] as const) out.push({ id: `char.face.${feat}.${m}.${d}`, kind: 'image', size: part.size, anchor: part.pivot, tintable: feat === 'eyes', placeholder: { shape: part.placeholder.shape, color: part.placeholder.color, label: m } });
  }
  return out;
}

/** Starter gear from the vertical-slice list, plus two rares to test how rarity reads. */
export const STARTER_GEAR = [
  { def: 'equip.hat.tricorn', slot: 'hat', name: 'Tricorn', color: PAL.ink },
  { def: 'equip.hat.plumed', slot: 'hat', name: 'Plumed Hat (rare)', color: '#7a3fb0' },
  { def: 'equip.body.waistcoat', slot: 'body', name: 'Waistcoat', color: PAL.tobacco },
  { def: 'equip.body.longcoat', slot: 'body', name: 'Continental Longcoat (rare)', color: '#2448d8' },
  { def: 'equip.hands.gloves', slot: 'hands', name: 'Work Gloves', color: PAL.wood },
  { def: 'equip.feet.boots', slot: 'feet', name: 'Riding Boots', color: '#3a2208' },
  { def: 'equip.main.walking_stick', slot: 'main', name: 'Walking Stick', color: PAL.wood },
  { def: 'equip.off.lantern', slot: 'off', name: 'Lantern', color: PAL.gold },
  { def: 'equip.back.satchel', slot: 'back', name: 'Satchel', color: PAL.clay },
] as const;

function gearEntries(): AssetEntry[] {
  const out: AssetEntry[] = [];
  for (const g of STARTER_GEAR) {
    const slot = HUMANOID.slots.find((s) => s.slot === g.slot)!;
    out.push({ id: `icon.item.${g.def.split('.').slice(2).join('_')}`, kind: 'image', size: { w: 256, h: 256 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'round', color: g.color, label: g.name } });
    if (slot.overlays) {
      for (const partId of slot.overlays) {
        const part = HUMANOID.parts.find((p) => p.id === partId)!;
        for (const d of DIRS) if (part.z[d] !== undefined) out.push({ id: `${g.def}.${partId}.${d}`, kind: 'image', size: part.size, anchor: part.pivot, placeholder: { shape: part.placeholder.shape, color: g.color } });
      }
    } else if (slot.directional) {
      for (const d of DIRS) out.push({ id: `${g.def}.${d}`, kind: 'image', size: slot.size, anchor: slot.pivot, placeholder: { shape: g.slot === 'hat' ? 'diamond' : 'rect', color: g.color } });
    } else {
      out.push({ id: g.def, kind: 'image', size: slot.size, anchor: slot.pivot, placeholder: { shape: g.slot === 'main' ? 'capsule' : 'rect', color: g.color } });
    }
  }
  return out;
}

function uiEntries(): AssetEntry[] {
  const out: AssetEntry[] = [];
  for (const [style, color] of [['parchment', PAL.cream], ['wood', PAL.wood], ['pine', PAL.pine], ['night', '#13262a']] as const)
    out.push({ id: `ui.panel.${style}`, kind: 'nineslice', size: { w: 384, h: 384 }, slice: { l: 96, t: 96, r: 96, b: 96 }, anchor: { x: 0, y: 0 }, placeholder: { shape: 'round', color } });
  for (const [style, color] of [['primary', PAL.gold], ['secondary', '#4FB548'], ['danger', PAL.clay]] as const)
    for (const state of ['idle', 'pressed', 'disabled'])
      out.push({ id: `ui.button.${style}.${state}`, kind: 'nineslice', size: { w: 384, h: 144 }, slice: { l: 48, t: 48, r: 48, b: 48 }, anchor: { x: 0, y: 0 }, placeholder: { shape: 'round', color: state === 'disabled' ? '#9a9a9a' : color } });
  for (const s of ['active', 'idle']) out.push({ id: `ui.tab.${s}`, kind: 'nineslice', size: { w: 256, h: 112 }, slice: { l: 40, t: 40, r: 40, b: 30 }, anchor: { x: 0, y: 0 }, placeholder: { shape: 'round', color: s === 'active' ? PAL.cream : '#d9c9a0' } });
  const rarCol = ['#8a8f99', '#4FB548', '#2f7bf0', '#9b4dea', '#f0a215', '#c8323a'];
  RARITIES.forEach((r, i) => out.push({ id: `ui.frame.${r}`, kind: 'image', size: { w: 192, h: 192 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'round', color: rarCol[i]!, label: r } }));
  for (const s of ['parchment', 'gold']) out.push({ id: `ui.ribbon.${s}`, kind: 'nineslice', size: { w: 768, h: 160 }, slice: { l: 160, t: 0, r: 160, b: 0 }, anchor: { x: 0, y: 0 }, placeholder: { shape: 'rect', color: s === 'gold' ? PAL.gold : PAL.cream } });
  out.push({ id: 'ui.badge.real_history', kind: 'image', size: { w: 128, h: 128 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'round', color: PAL.clay, label: 'Real history' } });
  out.push({ id: 'ui.badge.legend', kind: 'image', size: { w: 128, h: 128 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'diamond', color: '#7a3fb0', label: 'Legend' } });
  for (const c of ['shillings', 'quills']) out.push({ id: `ui.coin.${c}`, kind: 'image', size: { w: 96, h: 96 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'ellipse', color: c === 'shillings' ? PAL.gold : PAL.sky } });
  return out;
}

function iconEntries(): AssetEntry[] {
  const out: AssetEntry[] = [];
  for (const s of ['lantern_flash', 'trailblaze', 'keen_eye', 'pathfinder']) out.push({ id: `icon.skill.scout.${s}`, kind: 'image', size: { w: 256, h: 256 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'round', color: PAL.pine, label: s.replace('_', ' ') } });
  for (const s of ['inspired', 'inked', 'rallied', 'taxed', 'stamped', 'shaken']) out.push({ id: `icon.status.${s}`, kind: 'image', size: { w: 128, h: 128 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'round', color: ['inspired', 'rallied'].includes(s) ? PAL.gold : '#7a3fb0', label: s } });
  for (const m of ['timber', 'iron', 'linen', 'ink']) out.push({ id: `icon.material.${m}`, kind: 'image', size: { w: 256, h: 256 }, anchor: { x: 0.5, y: 0.5 }, placeholder: { shape: 'diamond', color: PAL.wood, label: m } });
  return out;
}

function fxEntries(): AssetEntry[] {
  const parts = ['soft_dot', 'sparkle', 'spark_streak', 'smoke_puff', 'dust', 'leaf', 'pine_needle', 'paper_scrap', 'ink_drop', 'ember', 'droplet', 'bubble', 'coin_glint', 'heart', 'note', 'exclaim', 'question'];
  const out: AssetEntry[] = parts.map((p) => ({ id: `fx.particle.${p}`, kind: 'image', size: { w: 64, h: 64 }, anchor: { x: 0.5, y: 0.5 }, tintable: true, placeholder: { shape: p.includes('leaf') || p.includes('scrap') ? 'diamond' : 'ellipse', color: '#ffffff' } }));
  for (const [id, frames] of [['fx.hit.spark', 6], ['fx.loot.pop', 8], ['fx.level.column', 10]] as const)
    out.push({ id, kind: 'sheet', size: { w: 256 * frames, h: 256 }, anchor: { x: 0.5, y: 0.5 }, frames: { cols: frames, rows: 1, fps: 24 }, placeholder: { shape: 'ellipse', color: PAL.gold } });
  for (const g of ['radial', 'cone']) out.push({ id: `light.glow.${g}`, kind: 'image', size: { w: 512, h: 512 }, anchor: { x: 0.5, y: 0.5 }, tintable: true, placeholder: { shape: 'ellipse', color: '#fff1c4' } });
  return out;
}

function worldEntries(): AssetEntry[] {
  const out: AssetEntry[] = [];
  const ground: Record<string, string> = { grass: '#7cc47f', path: '#c9a46a', cobblestone: '#a8a29a', sand: '#ecd9a0', water: PAL.sky };
  for (const [g, c] of Object.entries(ground)) for (const v of ['a', 'b']) out.push(E({ id: `env.portliberty.ground.${g}.${v}`, kind: 'tile', size: { w: 512, h: 512 }, anchor: { x: 0, y: 0 }, placeholder: { shape: 'rect', color: c } }));
  const bldgs: [string, number, number, string][] = [['town_hall', 4, 4, PAL.clay], ['general_store', 3, 3, PAL.tobacco], ['smithy.t1', 3, 2, '#6b6b6b'], ['smithy.t2', 3, 3, '#6b6b6b'], ['smithy.t3', 4, 4, '#6b6b6b'], ['harbor_house', 4, 3, PAL.sky], ['home', 3, 3, PAL.wood]];
  for (const [b, w, h, c] of bldgs) {
    out.push({ id: `bldg.${b}`, kind: 'image', size: { w: w * 128, h: Math.round(h * 128 * 1.6) }, anchor: { x: 0.5, y: 1 }, placeholder: { shape: 'rect', color: c, label: b } });
    out.push({ id: `bldg.${b}.roof`, kind: 'image', size: { w: w * 128, h: Math.round(h * 128 * 1.6) }, anchor: { x: 0.5, y: 1 }, placeholder: { shape: 'diamond', color: PAL.clay } });
  }
  const props: [string, number, number, string][] = [['fountain', 384, 320, PAL.stone], ['market_stall', 256, 256, PAL.tobacco], ['barrel', 128, 160, PAL.wood], ['crate', 128, 128, PAL.wood], ['lamp_post', 96, 320, PAL.ink], ['notice_board', 192, 224, PAL.wood], ['bench', 192, 128, PAL.wood], ['fence.post', 64, 128, PAL.wood], ['fence.segment', 128, 128, PAL.wood], ['tree.pine.small', 128, 256, PAL.pine], ['tree.pine.medium', 192, 384, PAL.pine], ['tree.pine.full', 256, 512, PAL.deep], ['flowers', 128, 96, '#e86b8f']];
  for (const [p, w, h, c] of props) out.push({ id: `prop.${p}`, kind: 'image', size: { w, h }, anchor: { x: 0.5, y: 1 }, placeholder: { shape: p.startsWith('tree') ? 'diamond' : 'rect', color: c, label: p } });
  for (const who of ['hattie', 'harbormaster', 'townsperson']) for (const m of ['neutral', 'happy', 'think'])
    out.push({ id: `portrait.${who}.${m}`, kind: 'image', size: { w: 768, h: 768 }, anchor: { x: 0.5, y: 1 }, placeholder: { shape: 'ellipse', color: who === 'hattie' ? '#ef93a8' : who === 'harbormaster' ? PAL.sky : PAL.tobacco, label: `${who} ${m}` } });
  return out;
}

export function buildDefaultManifest(): Manifest {
  return {
    version: 1,
    render: { tile: 128, deliveryScale: 2, filter: 'linear', mipmaps: true, maxPixelRatio: 2 },
    entries: [...bodyEntries(), ...gearEntries(), ...uiEntries(), ...iconEntries(), ...fxEntries(), ...worldEntries()],
  };
}
