/**
 * Asset manifest: every image the game draws is looked up by id here.
 * Code never refers to a file path directly, so any asset can be replaced by
 * dropping in a file with the same id. Missing files fall back to placeholders.
 */
export const CATEGORIES = ['char', 'equip', 'npc', 'boss', 'env', 'bldg', 'int', 'prop', 'ui', 'icon', 'fx', 'light', 'tex', 'portrait', 'card', 'relic', 'journal', 'map', 'timeline'] as const;
export type Category = (typeof CATEGORIES)[number];

export type AssetKind = 'image' | 'sheet' | 'nineslice' | 'tile';
export type PlaceholderShape = 'rect' | 'round' | 'ellipse' | 'capsule' | 'diamond' | 'eyes' | 'mouth' | 'tricorn';

export interface AssetEntry {
  id: string;
  kind: AssetKind;
  /** File under assets/, e.g. "char/char.body.head.front.png". Omit while only a placeholder exists. */
  file?: string;
  /** Expected delivery size in px (2x). */
  size: { w: number; h: number };
  /** Pivot / anchor as a fraction of the image (0..1). Default: bottom centre. */
  anchor?: { x: number; y: number };
  /** Sprite sheet layout. */
  frames?: { cols: number; rows: number; count?: number; fps?: number };
  /** 9-slice borders in px. */
  slice?: { l: number; t: number; r: number; b: number };
  /** Extra render scale, adjustable when real art arrives at a different size. */
  scale?: number;
  /** Whether the image is drawn grey and tinted by the game (skin, hair, particles). */
  tintable?: boolean;
  placeholder?: { shape: PlaceholderShape; color: string; label?: string };
  notes?: string;
}

export interface RenderSettings {
  /** World tile size in px at delivery scale. */
  tile: number;
  /** Delivery scale of source art (2 = art is made at 2x). */
  deliveryScale: number;
  /** Texture filtering for scaled art. */
  filter: 'linear' | 'nearest';
  /** Generate mipmaps for smoother downscaling on phones. */
  mipmaps: boolean;
  /** Maximum device pixel ratio the renderer uses (caps GPU cost on phones). */
  maxPixelRatio: number;
}

export interface Manifest {
  version: 1;
  render: RenderSettings;
  entries: AssetEntry[];
}

export type Severity = 'error' | 'warn' | 'info';
export interface AssetIssue { id: string; severity: Severity; message: string }
