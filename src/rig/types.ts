/**
 * Cut-out character rigs. A rig is data: parts in a hierarchy, each with a pivot,
 * a joint position in its parent's space and a draw order per facing direction.
 * Animations rotate and offset parts; equipment draws on top of parts or hangs
 * from attachment points. Everything here is adjustable when real art arrives.
 */
export type Dir = 'front' | 'back' | 'side';
export const DIRS: readonly Dir[] = ['front', 'back', 'side'];

export interface XY { x: number; y: number }

export interface RigPart {
  id: string;
  parent: string | null;
  /** Base asset id; the direction is appended (char.body.head -> char.body.head.front). Null for invisible joints. */
  asset: string | null;
  /** Canvas size of the part's art (delivery px). */
  size: { w: number; h: number };
  /** Pivot inside the part's art, as a fraction (0..1). */
  pivot: XY;
  /** Where this part's pivot sits in the parent's space (art px, y down). */
  joint: XY;
  jointByDir?: Partial<Record<Dir, XY>>;
  /** Draw order per direction. Omit a direction to hide the part there. */
  z: Partial<Record<Dir, number>>;
  scale?: number;
  /** Which proportion sliders affect this part. */
  role?: 'head' | 'limb' | 'body' | 'face' | 'hair';
  /** Grey art tinted by the game (skin, hair). */
  tint?: 'skin' | 'hair' | 'eyes';
  placeholder: { shape: 'rect' | 'round' | 'ellipse' | 'capsule' | 'diamond' | 'eyes' | 'mouth' | 'tricorn'; color: string };
}

export interface AttachmentPoint {
  id: string;
  part: string;
  offset: XY;
  offsetByDir?: Partial<Record<Dir, XY>>;
  /** Base rotation in degrees. */
  rotation?: number;
  /** Draw order per direction (absolute). */
  z: Partial<Record<Dir, number>>;
}

/** An equipment slot either overlays body parts or hangs from an attachment point. */
export interface SlotDef {
  slot: string;
  overlays?: string[];
  attach?: string;
  /** Whether attachment art has a version per direction. */
  directional?: boolean;
  size: { w: number; h: number };
  pivot: XY;
}

export interface Proportions {
  /** Overall scale from art px to world units. */
  scale: number;
  headScale: number;
  limbLength: number;
  bodyWidth: number;
}

export interface RigDef {
  id: string;
  version: number;
  /** Target on-screen height in world units (delivery px), used by the lab's height guide. */
  targetHeight: number;
  proportions: Proportions;
  parts: RigPart[];
  attachments: AttachmentPoint[];
  slots: SlotDef[];
}

/** Per-part animation channels. Rotation in degrees, offsets in art px. */
export interface PartPose { rot?: number; x?: number; y?: number; sx?: number; sy?: number }
export interface Pose {
  root?: { x?: number; y?: number; rot?: number; sx?: number; sy?: number };
  parts: Record<string, PartPose>;
  /** Face moods. */
  eyes?: string;
  mouth?: string;
}
