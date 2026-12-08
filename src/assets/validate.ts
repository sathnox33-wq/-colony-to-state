import { CATEGORIES, type AssetEntry, type AssetIssue, type Manifest } from './types';

export const ID_PATTERN = /^[a-z]+(\.[a-z0-9_]+){1,6}$/;

/** Checks the manifest itself: ids, sizes, anchors, sheet layouts and slices. */
export function validateManifest(m: Manifest): AssetIssue[] {
  const issues: AssetIssue[] = [];
  const seen = new Set<string>();
  for (const e of m.entries) {
    const add = (severity: AssetIssue['severity'], message: string) => issues.push({ id: e.id, severity, message });
    if (!ID_PATTERN.test(e.id)) add('error', 'Id must look like category.subject.variant (lowercase, dots, underscores)');
    const cat = e.id.split('.')[0];
    if (!(CATEGORIES as readonly string[]).includes(cat ?? '')) add('error', `Unknown category "${cat}"`);
    if (seen.has(e.id)) add('error', 'Duplicate id');
    seen.add(e.id);
    if (!(e.size.w > 0 && e.size.h > 0)) add('error', 'Size must be positive');
    if (e.anchor && (e.anchor.x < 0 || e.anchor.x > 1 || e.anchor.y < 0 || e.anchor.y > 1)) add('error', 'Anchor must be between 0 and 1');
    if (e.frames) {
      if (e.size.w % e.frames.cols || e.size.h % e.frames.rows) add('error', 'Sheet size must divide evenly into frames');
      if (e.frames.count && e.frames.count > e.frames.cols * e.frames.rows) add('error', 'More frames than grid cells');
    }
    if (e.kind === 'sheet' && !e.frames) add('error', 'Sheets need a frame layout');
    if (e.slice) {
      const s = e.slice;
      if (s.l + s.r >= e.size.w || s.t + s.b >= e.size.h) add('error', '9-slice borders leave no centre');
    }
    if (e.kind === 'nineslice' && !e.slice) add('error', '9-slice assets need slice borders');
    if (e.file && !e.file.toLowerCase().endsWith('.png') && !e.file.toLowerCase().endsWith('.webp')) add('warn', 'Use PNG (or WebP) with transparency');
    if (e.scale !== undefined && !(e.scale > 0 && e.scale <= 8)) add('error', 'Scale must be between 0 and 8');
  }
  return issues;
}

export interface ImageFacts {
  w: number;
  h: number;
  /** Alpha of the four corner pixels, 0..255. */
  cornerAlpha: number[];
  /** True when any pixel is partly transparent. */
  hasAlpha: boolean;
  /** Fraction of the outermost 2px border that is non-transparent (halo / bleed check). */
  edgeCoverage: number;
}

/**
 * Checks a delivered image against its manifest entry. Sizes that are an exact
 * multiple (1x or 4x art of the right shape) are allowed with a note, since the
 * entry's scale can absorb them; a different shape is an error.
 */
export function validateImage(e: AssetEntry, img: ImageFacts): AssetIssue[] {
  const out: AssetIssue[] = [];
  const add = (severity: AssetIssue['severity'], message: string) => out.push({ id: e.id, severity, message });
  const rw = img.w / e.size.w, rh = img.h / e.size.h;
  if (img.w !== e.size.w || img.h !== e.size.h) {
    if (Math.abs(rw - rh) < 0.01) add('warn', `Image is ${img.w}x${img.h}, expected ${e.size.w}x${e.size.h}. Same shape, so it will be scaled by ${(1 / rw).toFixed(2)}.`);
    else add('error', `Image is ${img.w}x${img.h}, expected ${e.size.w}x${e.size.h} (different shape; it would stretch)`);
  }
  const needsAlpha = e.kind !== 'tile' && !e.id.startsWith('tex.') && !e.id.startsWith('journal.') && !e.id.startsWith('map.') && !e.id.startsWith('portrait.boss.') && !e.id.startsWith('card.') && !e.id.startsWith('int.');
  if (needsAlpha && !img.hasAlpha) add('error', 'No transparency: the background must be transparent');
  else if (needsAlpha && img.cornerAlpha.some((a) => a > 16)) add('warn', 'Corners are not transparent; check for a leftover background');
  if (needsAlpha && img.edgeCoverage > 0.25 && e.kind !== 'nineslice') add('warn', 'Art touches the edges of the canvas; leave a little padding so outlines are not cut off');
  if (e.frames && (img.w % e.frames.cols || img.h % e.frames.rows)) add('error', 'Sheet does not divide into the frame grid');
  return out;
}

export function summarize(issues: AssetIssue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warn').length,
  };
}
