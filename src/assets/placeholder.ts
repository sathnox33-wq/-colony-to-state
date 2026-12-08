import type { AssetEntry } from './types';

function shade(hex: string, p: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (x: number) => Math.round(p < 0 ? x * (1 + p) : x + (255 - x) * p);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
}
const grey = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const l = Math.round(0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255));
  const g = Math.min(255, 150 + Math.round(l * 0.4)).toString(16).padStart(2, '0');
  return `#${g}${g}${g}`;
};

function path(ctx: CanvasRenderingContext2D, shape: string, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  if (shape === 'ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (shape === 'diamond') { ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + h / 2); ctx.lineTo(x + w / 2, y + h); ctx.lineTo(x, y + h / 2); ctx.closePath(); }
  else if (shape === 'tricorn') { ctx.moveTo(x, y + h * 0.62); ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.05, x + w, y + h * 0.62); ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.32, x, y + h * 0.62); ctx.closePath(); ctx.moveTo(x + w * 0.22, y + h * 0.5); ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.05, x + w * 0.78, y + h * 0.5); ctx.lineTo(x + w * 0.62, y + h * 0.95); ctx.lineTo(x + w * 0.38, y + h * 0.95); ctx.closePath(); }
  else { const r = shape === 'capsule' ? Math.min(w, h) / 2 : shape === 'round' ? Math.min(w, h) * 0.22 : Math.min(w, h) * 0.06; ctx.roundRect(x, y, w, h, r); }
}

/**
 * Draws a clean placeholder for any manifest entry: the right size, shape and anchor,
 * soft Sunpine shading and a coloured outline, so layouts and rigs can be tuned before
 * real art exists. Tintable entries are drawn in grey so the game's tint shows through.
 */
export function drawPlaceholder(e: AssetEntry, opts: { label?: boolean } = {}): HTMLCanvasElement {
  const { w, h } = e.size;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const base = e.placeholder?.color ?? '#9aa3a8';
  const col = e.tintable ? grey(base) : base;
  const shape = e.placeholder?.shape ?? 'round';

  if (e.kind === 'sheet' && e.frames) {
    const fw = w / e.frames.cols, fh = h / e.frames.rows;
    for (let i = 0; i < e.frames.cols * e.frames.rows; i++) {
      const fx = (i % e.frames.cols) * fw, fy = Math.floor(i / e.frames.cols) * fh, k = 0.35 + 0.65 * Math.sin(((i + 1) / (e.frames.cols * e.frames.rows + 1)) * Math.PI);
      ctx.globalAlpha = k; ctx.fillStyle = col; path(ctx, 'ellipse', fx + fw * (0.5 - k * 0.4), fy + fh * (0.5 - k * 0.4), fw * k * 0.8, fh * k * 0.8); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return c;
  }
  if (e.kind === 'tile') {
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = shade(col, -0.08);
    for (let i = 0; i < 40; i++) { const x = (i * 97) % w, y = (i * 61) % h; ctx.beginPath(); ctx.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); ctx.fill(); }
    return c;
  }
  if (shape === 'eyes' || shape === 'mouth') { drawFace(ctx, shape, e.placeholder?.label ?? 'neutral', w, h, e.tintable ? '#d8d8d8' : base, e.id.endsWith('.side')); return c; }
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.08));
  const lw = Math.max(2, Math.round(Math.min(w, h) * 0.035));
  const x = pad, y = pad, iw = w - pad * 2, ih = h - pad * 2;
  const g = ctx.createLinearGradient(x, y, x + iw * 0.6, y + ih);
  g.addColorStop(0, shade(col, 0.28)); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.22));
  path(ctx, shape, x, y, iw, ih); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = shade(col, -0.45); ctx.stroke();
  // soft highlight (light from the upper left)
  ctx.save(); path(ctx, shape, x, y, iw, ih); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(x + iw * 0.3, y + ih * 0.22, iw * 0.22, ih * 0.1, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (e.slice) {
    ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    const s = e.slice; ctx.strokeRect(s.l, s.t, w - s.l - s.r, h - s.t - s.b); ctx.setLineDash([]);
  }
  if (opts.label !== false && Math.min(w, h) >= 90 && e.placeholder?.label) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `800 ${Math.max(11, Math.round(Math.min(w, h) * 0.09))}px Nunito, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    const t = e.placeholder.label.slice(0, 22);
    ctx.strokeText(t, w / 2, h / 2); ctx.fillText(t, w / 2, h / 2);
  }
  return c;
}

/** Facts about a delivered image, for validation. */
export function imageFacts(img: CanvasImageSource & { width: number; height: number }) {
  const w = img.width, h = img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3] ?? 0;
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 16) if ((data[i] ?? 255) < 250) { hasAlpha = true; break; }
  let edge = 0, edgeN = 0;
  for (let x = 0; x < w; x += 2) { edgeN += 2; if (a(x, 0) > 16) edge++; if (a(x, h - 1) > 16) edge++; }
  for (let y = 0; y < h; y += 2) { edgeN += 2; if (a(0, y) > 16) edge++; if (a(w - 1, y) > 16) edge++; }
  return { w, h, hasAlpha, cornerAlpha: [a(0, 0), a(w - 1, 0), a(0, h - 1), a(w - 1, h - 1)], edgeCoverage: edge / Math.max(1, edgeN) };
}

/** Mood-aware face placeholders, so expressions read before real art exists. */
function drawFace(ctx: CanvasRenderingContext2D, kind: 'eyes' | 'mouth', mood: string, w: number, h: number, col: string, side: boolean) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(3, h * 0.12);
  if (kind === 'eyes') {
    const xs = side ? [w * 0.62] : [w * 0.28, w * 0.72], cy = h * 0.5, rx = w * 0.1, ry = h * 0.3;
    for (const x of xs) {
      ctx.beginPath();
      if (mood === 'blink') { ctx.moveTo(x - rx, cy); ctx.lineTo(x + rx, cy); ctx.stroke(); }
      else if (mood === 'happy' || mood === 'cheer') { ctx.moveTo(x - rx, cy + ry * 0.3); ctx.quadraticCurveTo(x, cy - ry * 1.1, x + rx, cy + ry * 0.3); ctx.stroke(); }
      else if (mood === 'hurt') { ctx.moveTo(x - rx * 0.8, cy - ry * 0.7); ctx.lineTo(x + rx * 0.8, cy + ry * 0.7); ctx.moveTo(x + rx * 0.8, cy - ry * 0.7); ctx.lineTo(x - rx * 0.8, cy + ry * 0.7); ctx.stroke(); }
      else {
        const k = mood === 'oops' ? 0.7 : 1;
        ctx.ellipse(x, cy, rx * k, ry * k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x + rx * 0.35, cy - ry * 0.4, rx * 0.32, ry * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = col;
        if (mood === 'think') { ctx.beginPath(); ctx.moveTo(x - rx * 1.2, cy - ry * 1.3); ctx.lineTo(x + rx * 1.2, cy - ry * 1.0); ctx.stroke(); }
      }
    }
    return;
  }
  const cx = side ? w * 0.6 : w / 2, cy = h * 0.45, mw = w * (side ? 0.22 : 0.32);
  ctx.beginPath();
  if (mood === 'cheer' || mood === 'happy') { ctx.moveTo(cx - mw, cy - h * 0.12); ctx.quadraticCurveTo(cx, cy + h * (mood === 'cheer' ? 0.75 : 0.55), cx + mw, cy - h * 0.12); ctx.closePath(); ctx.fillStyle = '#8a1f25'; ctx.fill(); }
  else if (mood === 'oops') { ctx.ellipse(cx, cy + h * 0.05, mw * 0.32, h * 0.22, 0, 0, Math.PI * 2); ctx.fillStyle = '#8a1f25'; ctx.fill(); }
  else if (mood === 'think') { ctx.moveTo(cx - mw * 0.6, cy + h * 0.1); ctx.lineTo(cx + mw * 0.6, cy); ctx.stroke(); }
  else if (mood === 'hurt') { ctx.moveTo(cx - mw, cy + h * 0.15); for (let i = 1; i <= 4; i++) ctx.lineTo(cx - mw + (i * mw) / 2, cy + (i % 2 ? -1 : 1) * h * 0.15); ctx.stroke(); }
  else { ctx.moveTo(cx - mw * 0.7, cy); ctx.quadraticCurveTo(cx, cy + h * 0.35, cx + mw * 0.7, cy); ctx.stroke(); }
}
