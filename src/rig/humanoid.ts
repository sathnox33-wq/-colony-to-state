import type { RigDef } from './types';

/**
 * Default chibi humanoid used by the player and most NPCs.
 * Art px are the delivery sizes from the asset specification sheet.
 */
export const HUMANOID: RigDef = {
  id: 'humanoid',
  version: 1,
  targetHeight: 190,
  proportions: { scale: 0.55, headScale: 1, limbLength: 1, bodyWidth: 1 },
  parts: [
    { id: 'hips', parent: null, asset: null, size: { w: 1, h: 1 }, pivot: { x: 0.5, y: 0.5 }, joint: { x: 0, y: -62 }, z: { front: 0, back: 0, side: 0 }, placeholder: { shape: 'round', color: '#000' } },
    { id: 'leg_l', parent: 'hips', asset: 'char.body.leg_l', size: { w: 48, h: 64 }, pivot: { x: 0.5, y: 0.1 }, joint: { x: -20, y: 0 }, jointByDir: { side: { x: -5, y: 0 } }, z: { front: 1, back: 1, side: 1 }, role: 'limb', tint: 'skin', placeholder: { shape: 'capsule', color: '#4a5a8a' } },
    { id: 'leg_r', parent: 'hips', asset: 'char.body.leg_r', size: { w: 48, h: 64 }, pivot: { x: 0.5, y: 0.1 }, joint: { x: 20, y: 0 }, jointByDir: { side: { x: 5, y: 0 } }, z: { front: 1, back: 1, side: 3 }, role: 'limb', tint: 'skin', placeholder: { shape: 'capsule', color: '#5a6a9a' } },
    { id: 'foot_l', parent: 'leg_l', asset: 'char.body.foot_l', size: { w: 64, h: 40 }, pivot: { x: 0.45, y: 0.35 }, joint: { x: -2, y: 52 }, jointByDir: { side: { x: 6, y: 52 } }, z: { front: 2, back: 2, side: 2 }, placeholder: { shape: 'round', color: '#6b3f1e' } },
    { id: 'foot_r', parent: 'leg_r', asset: 'char.body.foot_r', size: { w: 64, h: 40 }, pivot: { x: 0.55, y: 0.35 }, joint: { x: 2, y: 52 }, jointByDir: { side: { x: 6, y: 52 } }, z: { front: 2, back: 2, side: 4 }, placeholder: { shape: 'round', color: '#7b4f2e' } },
    { id: 'torso', parent: 'hips', asset: 'char.body.torso', size: { w: 128, h: 128 }, pivot: { x: 0.5, y: 0.92 }, joint: { x: 0, y: 8 }, z: { front: 5, back: 5, side: 5 }, role: 'body', placeholder: { shape: 'round', color: '#2f6b4f' } },
    { id: 'arm_l', parent: 'torso', asset: 'char.body.arm_l', size: { w: 64, h: 96 }, pivot: { x: 0.5, y: 0.12 }, joint: { x: -46, y: -84 }, jointByDir: { side: { x: -6, y: -84 } }, z: { front: 6, back: 3, side: 0.5 }, role: 'limb', placeholder: { shape: 'capsule', color: '#3d7d5f' } },
    { id: 'arm_r', parent: 'torso', asset: 'char.body.arm_r', size: { w: 64, h: 96 }, pivot: { x: 0.5, y: 0.12 }, joint: { x: 46, y: -84 }, jointByDir: { side: { x: 6, y: -84 } }, z: { front: 6, back: 3, side: 9 }, role: 'limb', placeholder: { shape: 'capsule', color: '#3d7d5f' } },
    { id: 'hand_l', parent: 'arm_l', asset: 'char.body.hand_l', size: { w: 48, h: 48 }, pivot: { x: 0.5, y: 0.4 }, joint: { x: 0, y: 70 }, z: { front: 7, back: 2.5, side: 0.6 }, tint: 'skin', placeholder: { shape: 'ellipse', color: '#f2c9a0' } },
    { id: 'hand_r', parent: 'arm_r', asset: 'char.body.hand_r', size: { w: 48, h: 48 }, pivot: { x: 0.5, y: 0.4 }, joint: { x: 0, y: 70 }, z: { front: 7, back: 2.5, side: 9.5 }, tint: 'skin', placeholder: { shape: 'ellipse', color: '#f2c9a0' } },
    { id: 'head', parent: 'torso', asset: 'char.body.head', size: { w: 192, h: 192 }, pivot: { x: 0.5, y: 0.9 }, joint: { x: 0, y: -100 }, z: { front: 10, back: 10, side: 10 }, role: 'head', tint: 'skin', placeholder: { shape: 'ellipse', color: '#f2c9a0' } },
    { id: 'hair_back', parent: 'head', asset: 'char.hair.short.back', size: { w: 224, h: 224 }, pivot: { x: 0.5, y: 0.9 }, joint: { x: 0, y: 0 }, z: { front: 4, back: 12, side: 8 }, role: 'hair', tint: 'hair', placeholder: { shape: 'ellipse', color: '#6b3f1e' } },
    { id: 'eyes', parent: 'head', asset: 'char.face.eyes', size: { w: 96, h: 48 }, pivot: { x: 0.5, y: 0.5 }, joint: { x: 0, y: -66 }, jointByDir: { side: { x: 28, y: -66 } }, z: { front: 11, side: 11 }, role: 'face', tint: 'eyes', placeholder: { shape: 'capsule', color: '#2b2233' } },
    { id: 'mouth', parent: 'head', asset: 'char.face.mouth', size: { w: 64, h: 32 }, pivot: { x: 0.5, y: 0.5 }, joint: { x: 0, y: -36 }, jointByDir: { side: { x: 34, y: -36 } }, z: { front: 11, side: 11 }, role: 'face', placeholder: { shape: 'capsule', color: '#c8323a' } },
    { id: 'hair_front', parent: 'head', asset: 'char.hair.short.front', size: { w: 224, h: 224 }, pivot: { x: 0.5, y: 0.9 }, joint: { x: 0, y: 0 }, z: { front: 12, back: 13, side: 12 }, role: 'hair', tint: 'hair', placeholder: { shape: 'diamond', color: '#8a5430' } },
  ],
  attachments: [
    { id: 'hat', part: 'head', offset: { x: 0, y: -150 }, z: { front: 14, back: 14, side: 14 } },
    { id: 'main_hand', part: 'hand_r', offset: { x: 0, y: 4 }, rotation: 0, z: { front: 8, back: 2, side: 9.7 } },
    { id: 'off_hand', part: 'hand_l', offset: { x: 0, y: 4 }, rotation: 0, z: { front: 8, back: 2, side: 0.4 } },
    { id: 'back', part: 'torso', offset: { x: 0, y: -60 }, offsetByDir: { side: { x: -30, y: -60 } }, z: { front: 3, back: 8, side: 4.5 } },
  ],
  slots: [
    { slot: 'hat', attach: 'hat', directional: true, size: { w: 256, h: 192 }, pivot: { x: 0.5, y: 0.75 } },
    { slot: 'body', overlays: ['torso', 'arm_l', 'arm_r'], size: { w: 0, h: 0 }, pivot: { x: 0, y: 0 } },
    { slot: 'hands', overlays: ['hand_l', 'hand_r'], size: { w: 0, h: 0 }, pivot: { x: 0, y: 0 } },
    { slot: 'feet', overlays: ['foot_l', 'foot_r'], size: { w: 0, h: 0 }, pivot: { x: 0, y: 0 } },
    { slot: 'main', attach: 'main_hand', size: { w: 96, h: 256 }, pivot: { x: 0.5, y: 0.8 } },
    { slot: 'off', attach: 'off_hand', size: { w: 128, h: 160 }, pivot: { x: 0.5, y: 0.3 } },
    { slot: 'back', attach: 'back', directional: true, size: { w: 160, h: 192 }, pivot: { x: 0.5, y: 0.5 } },
  ],
};
