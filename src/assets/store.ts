import { Texture } from 'pixi.js';
import { Emitter } from '@/core/events';
import { buildDefaultManifest } from './defaultManifest';
import { drawPlaceholder, imageFacts } from './placeholder';
import { validateImage, validateManifest } from './validate';
import type { AssetEntry, AssetIssue, Manifest } from './types';

const DB = 'c2s-asset-overrides', STORE = 'files';

function idb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  return img;
}

export type Source = 'placeholder' | 'file' | 'preview';
interface Loaded { tex: Texture; source: Source; issues: AssetIssue[]; img?: CanvasImageSource }

/**
 * Resolves asset ids to textures: a previewed file (dropped in the Asset Lab, kept in
 * this browser) wins, then a real file listed in the manifest, then a placeholder.
 */
export class AssetStore extends Emitter<{ change: string }> {
  manifest: Manifest;
  private byId = new Map<string, AssetEntry>();
  private cache = new Map<string, Loaded>();
  private pending = new Map<string, Promise<void>>();
  private previews = new Map<string, Blob>();
  manifestIssues: AssetIssue[] = [];

  constructor(manifest: Manifest = buildDefaultManifest(), private base = './assets/') {
    super();
    this.manifest = manifest;
    this.index();
  }

  private index() {
    this.byId = new Map(this.manifest.entries.map((e) => [e.id, e]));
    this.manifestIssues = validateManifest(this.manifest);
  }

  /** Loads an optional assets/manifest.json shipped next to the app and merges it over the defaults. */
  async init() {
    try {
      const r = await fetch(this.base + 'manifest.json', { cache: 'no-cache' });
      if (r.ok) {
        const extra = (await r.json()) as Partial<Manifest>;
        if (extra.render) this.manifest.render = { ...this.manifest.render, ...extra.render };
        for (const e of extra.entries ?? []) {
          const i = this.manifest.entries.findIndex((x) => x.id === e.id);
          if (i >= 0) this.manifest.entries[i] = { ...this.manifest.entries[i]!, ...e };
          else this.manifest.entries.push(e);
        }
        this.index();
      }
    } catch { /* no manifest file: defaults only */ }
    const db = await idb();
    if (db) {
      await new Promise<void>((res) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).openCursor();
        req.onsuccess = () => { const cur = req.result; if (cur) { this.previews.set(String(cur.key), cur.value as Blob); cur.continue(); } else res(); };
        req.onerror = () => res();
      });
    }
  }

  entry(id: string) { return this.byId.get(id); }
  entries() { return this.manifest.entries; }
  info(id: string) { return this.cache.get(id); }
  hasPreview(id: string) { return this.previews.has(id); }
  /** True when real art (a preview or a shipped file) exists for this id, rather than a placeholder. */
  hasArt(id: string) { return this.previews.has(id) || !!this.byId.get(id)?.file; }
  /** True once real art has finished loading. */
  artReady(id: string) { const s = this.cache.get(id)?.source; return s === 'file' || s === 'preview'; }
  previewIds() { return [...this.previews.keys()]; }

  /** Synchronous texture for rendering. Starts loading real art in the background. */
  texture(id: string): Texture {
    const hit = this.cache.get(id);
    if (hit) return hit.tex;
    const e = this.byId.get(id) ?? { id, kind: 'image' as const, size: { w: 64, h: 64 }, placeholder: { shape: 'diamond' as const, color: '#ff00aa', label: 'missing' } };
    // World pieces get no text label: they are seen in the game, not in the lab.
    const canvas = drawPlaceholder(e, { label: !/^(prop|bldg|env|equip|char)\./.test(id) });
    const tex = Texture.from(canvas);
    const loaded: Loaded = { tex, source: 'placeholder', issues: this.byId.has(id) ? [] : [{ id, severity: 'error', message: 'Not in the manifest' }], img: canvas };
    this.cache.set(id, loaded);
    if (this.previews.has(id) || e.file) this.load(id);
    return tex;
  }

  private load(id: string) {
    if (this.pending.has(id)) return;
    const p = (async () => {
      const e = this.byId.get(id);
      if (!e) return;
      const blob = this.previews.get(id);
      const url = blob ? URL.createObjectURL(blob) : e.file ? this.base + e.file : null;
      if (!url) return;
      try {
        const img = await loadImage(url);
        const issues = validateImage(e, imageFacts(img));
        const tex = Texture.from(img);
        // Scale real art to the manifest size so a 1x or 4x delivery still lines up.
        const old = this.cache.get(id);
        this.cache.set(id, { tex, source: blob ? 'preview' : 'file', issues, img });
        old?.tex.destroy(true);
        this.emit('change', id);
      } catch {
        const cur = this.cache.get(id);
        if (cur) cur.issues = [{ id, severity: 'error', message: blob ? 'Could not read that image' : `File not found: ${e.file}` }];
        this.emit('change', id);
      } finally {
        this.pending.delete(id);
      }
    })();
    this.pending.set(id, p);
  }

  /** Previews a file in this browser only (nothing is uploaded). */
  async setPreview(id: string, file: Blob) {
    this.previews.set(id, file);
    const db = await idb();
    if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).put(file, id);
    this.cache.delete(id);
    this.texture(id);
    await this.pending.get(id);
  }

  async clearPreview(id: string) {
    this.previews.delete(id);
    const db = await idb();
    if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id);
    const old = this.cache.get(id);
    this.cache.delete(id);
    old?.tex.destroy(true);
    this.emit('change', id);
  }

  /** Size ratio between the delivered image and the manifest size (1 when they match). */
  sizeRatio(id: string) {
    const e = this.byId.get(id), t = this.cache.get(id)?.tex;
    if (!e || !t) return 1;
    return e.size.w / t.width;
  }
}
