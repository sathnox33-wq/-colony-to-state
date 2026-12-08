import { h, seg, copyText, toast } from '@/ui/dom';
import { assets } from '@/app/services';
import { drawPlaceholder } from '@/assets/placeholder';
import { CATEGORIES, type AssetEntry } from '@/assets/types';
import { summarize } from '@/assets/validate';

export function assetLabView(el: HTMLElement) {
  let cat = 'all', q = '', selected: AssetEntry | null = null, showPreviewsOnly = false;
  const list = h('div', { style: 'display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(132px,1fr))' });
  const detail = h('div', { class: 'panel', style: 'position:sticky;top:84px' });
  const count = h('p', { class: 'muted', style: 'margin:0' });
  const thumbs = new Map<string, string>();

  const thumb = (e: AssetEntry) => {
    const src = assets.info(e.id)?.img;
    if (src instanceof HTMLImageElement) return src.src;
    let url = thumbs.get(e.id);
    if (!url) { url = drawPlaceholder({ ...e, size: fit(e.size, 160) }, { label: false }).toDataURL(); thumbs.set(e.id, url); }
    return url;
  };
  const fit = (s: { w: number; h: number }, m: number) => { const k = Math.min(1, m / Math.max(s.w, s.h)); return { w: Math.max(8, Math.round(s.w * k)), h: Math.max(8, Math.round(s.h * k)) }; };

  const used = [...new Set(assets.entries().map((e) => e.id.split('.')[0]!))];
  const cats = CATEGORIES.filter((c) => used.includes(c));
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search ids, e.g. hat or head.front', 'aria-label': 'Search assets' }) as HTMLInputElement;
  search.addEventListener('input', () => { q = search.value.toLowerCase(); renderList(); });

  function renderList() {
    const items = assets.entries().filter((e) => (cat === 'all' || e.id.startsWith(cat + '.')) && (!q || e.id.includes(q)) && (!showPreviewsOnly || assets.hasPreview(e.id)));
    count.textContent = `${items.length} slots shown · ${assets.entries().length} in the manifest · ${assets.previewIds().length} previewing your art`;
    list.replaceChildren(...items.slice(0, 400).map((e) => {
      // Only load real art; placeholders are drawn small here to save memory on phones.
      if (assets.hasPreview(e.id) || e.file) assets.texture(e.id);
      const src = assets.info(e.id)?.source ?? 'placeholder';
      return h('button', { type: 'button', class: 'panel', style: `padding:8px;display:grid;gap:6px;text-align:left;cursor:pointer;${selected?.id === e.id ? 'outline:3px solid var(--gold)' : ''}`, onclick: () => { selected = e; renderDetail(); renderList(); } },
        h('div', { style: 'height:84px;display:grid;place-items:center;background:repeating-conic-gradient(#efe3c4 0 25%,#fff8e6 0 50%) 0 0/16px 16px;border-radius:10px' }, h('img', { src: thumb(e), alt: '', style: 'max-width:100%;max-height:80px;image-rendering:auto' })),
        h('span', { style: 'font-size:12px;font-weight:800;word-break:break-all;line-height:1.25' }, e.id),
        h('span', { class: `badge ${src === 'placeholder' ? 'info' : 'ok'}` }, src === 'placeholder' ? 'Placeholder' : src === 'preview' ? 'Your preview' : 'Real art'));
    }));
  }

  function renderDetail() {
    const e = selected;
    if (!e) { detail.replaceChildren(h('h3', {}, 'Pick a slot'), h('p', { style: 'margin:0' }, 'Each slot shows the exact size, anchor and file name your art needs. You can preview a PNG here before it goes into the game. Previews stay in this browser.')); return; }
    if (assets.hasPreview(e.id) || e.file) assets.texture(e.id);
    const info = assets.info(e.id);
    const issues = [...(info?.issues ?? []), ...assets.manifestIssues.filter((i) => i.id === e.id)];
    const file = h('input', { type: 'file', accept: 'image/png,image/webp', 'aria-label': 'Choose a PNG' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; if (!f) return;
      await assets.setPreview(e.id, f); thumbs.delete(e.id);
      const errs = summarize(assets.info(e.id)?.issues ?? []);
      toast(errs.errors ? 'Previewing, but the image has problems' : 'Previewing your art', errs.errors ? 'bad' : 'good');
      renderDetail(); renderList();
    });
    const big = assets.info(e.id)?.img;
    const img = big instanceof HTMLImageElement ? big.src : drawPlaceholder(e).toDataURL();
    const ax = (e.anchor?.x ?? 0.5) * 100, ay = (e.anchor?.y ?? 1) * 100;
    detail.replaceChildren(
      h('h3', { style: 'word-break:break-all' }, e.id),
      h('div', { style: 'position:relative;background:repeating-conic-gradient(#efe3c4 0 25%,#fff8e6 0 50%) 0 0/16px 16px;border-radius:10px;display:grid;place-items:center;padding:8px' },
        h('div', { style: 'position:relative;display:inline-block' },
          h('img', { src: img, alt: e.id, style: 'max-width:100%;max-height:260px;display:block' }),
          h('i', { title: 'Anchor', style: `position:absolute;left:${ax}%;top:${ay}%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#c8323a;border:2px solid #fff;box-shadow:0 0 0 2px #2b2233` }))),
      h('dl', { style: 'display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:12px 0' },
        h('dt', {}, 'Size'), h('dd', { style: 'margin:0' }, `${e.size.w} x ${e.size.h} px (2x)`),
        h('dt', {}, 'Anchor'), h('dd', { style: 'margin:0' }, `${(e.anchor?.x ?? 0.5).toFixed(2)}, ${(e.anchor?.y ?? 1).toFixed(2)} (red dot)`),
        h('dt', {}, 'Type'), h('dd', { style: 'margin:0' }, e.kind + (e.frames ? `, ${e.frames.cols}x${e.frames.rows} frames` : '') + (e.slice ? `, 9-slice border ${e.slice.l}px` : '')),
        h('dt', {}, 'Tinted'), h('dd', { style: 'margin:0' }, e.tintable ? 'Yes: draw it in grey tones' : 'No'),
        h('dt', {}, 'File'), h('dd', { style: 'margin:0;word-break:break-all' }, e.file ?? `assets/${e.id.split('.')[0]}/${e.id}.png`)),
      issues.length ? h('div', { class: 'stack', style: 'margin-bottom:12px' }, ...issues.map((i) => h('div', { class: 'row', style: 'font-size:14px' }, h('span', { class: `badge ${i.severity === 'error' ? '' : 'warn'}` }, i.severity === 'error' ? 'Fix' : 'Check'), i.message))) : info?.source !== 'placeholder' ? h('p', { class: 'row' }, h('span', { class: 'badge ok' }, 'OK'), 'Size, shape and transparency look right.') : '',
      h('label', { class: 'field' }, 'Preview your own PNG', file),
      assets.hasPreview(e.id) ? h('button', { class: 'btn small plain', style: 'margin-top:8px', onclick: async () => { await assets.clearPreview(e.id); thumbs.delete(e.id); renderDetail(); renderList(); } }, 'Remove preview') : '',
    );
  }

  const errs = summarize(assets.manifestIssues);
  el.append(
    h('h1', {}, 'Asset Lab'),
    h('p', { class: 'muted', style: 'max-width:62em' }, 'Every image the game draws has a slot here, looked up by id. Missing art falls back to these placeholders, so nothing breaks. Drop a PNG on any slot to see it in the game right away; the lab checks its size, shape and transparency.'),
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('span', { class: `badge ${errs.errors ? '' : 'ok'}` }, errs.errors ? `${errs.errors} manifest errors` : 'Manifest valid'), h('span', { class: 'badge info' }, `${assets.entries().length} slots`),
      h('button', { class: 'btn small sky', onclick: () => copyText(JSON.stringify(assets.manifest, null, 1)) }, 'Copy manifest'),
      h('label', { class: 'row', style: 'font-weight:800;font-size:14px' }, (() => { const c = h('input', { type: 'checkbox', style: 'width:22px;height:22px' }) as HTMLInputElement; c.addEventListener('change', () => { showPreviewsOnly = c.checked; renderList(); }); return c; })(), 'Only my previews')),
    h('div', { style: 'margin-bottom:10px' }, search),
    h('div', { style: 'margin-bottom:10px;overflow-x:auto' }, seg([{ value: 'all', label: 'All' }, ...cats.map((c) => ({ value: c, label: c }))], 'all', (v) => { cat = v; renderList(); })),
    count,
    h('div', { class: 'lab', style: 'margin-top:12px;grid-template-columns:minmax(0,1.6fr) minmax(280px,1fr)' }, list, detail),
  );
  renderList(); renderDetail();
  const off = assets.on('change', (id) => { thumbs.delete(id); if (selected?.id === id) renderDetail(); });
  return () => off();
}
