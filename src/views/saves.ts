import { h, copyText, toast, dialog } from '@/ui/dom';
import { saves, storage } from '@/app/services';
import { SaveStore } from '@/save/store';
import { LEGACY_KEY, migrateV1 } from '@/save/migrateV1';

export function savesView(el: HTMLElement) {
  const body = h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))' });
  el.append(
    h('h1', {}, 'Saves'),
    h('p', { class: 'muted', style: 'max-width:62em' }, 'Progress is saved as a list of checked changes. If two devices change progress while apart, both lists are combined and replayed with the same rules, so nothing legitimate is lost. Three backups are kept in this browser. Cloud saving arrives with online play in Stage 5.'),
    body);

  const render = () => {
    const s = saves.state;
    const facts = Object.values(s.facts);
    const legacyRaw = storage.read(LEGACY_KEY);
    const imported = !!saves.save.legacy;
    const paste = h('textarea', { class: 'input', rows: 4, placeholder: 'Paste a save code here', 'aria-label': 'Save code' }) as HTMLTextAreaElement;

    const importLegacy = (raw: string) => {
      const r = migrateV1(raw);
      if (!r) return toast('That is not a save from the original app', 'bad');
      const rep = saves.importOps(r.ops, { key: LEGACY_KEY, raw, importedAt: Date.now() });
      dialog('Progress imported', `${r.summary.facts} facts (${r.summary.answered} answers), ${r.summary.xp} XP, ${r.summary.shillings} shillings, ${r.summary.characters} characters and ${r.summary.badges} badges came across. ${rep.added ? '' : 'It was already imported, so nothing was doubled.'}`);
      render();
    };
    const mergeCode = () => {
      const raw = paste.value.trim();
      if (!raw) return;
      const legacy = migrateV1(raw);
      if (legacy) return importLegacy(raw);
      const other = SaveStore.parse(raw);
      if (!other) return toast('That save code could not be read', 'bad');
      if (other.profileId !== saves.save.profileId) {
        return dialog('Different player', 'This code belongs to another profile. Merging two different players is not allowed.');
      }
      const rep = saves.merge(other);
      toast(`Merged: ${rep.added} new changes${rep.conflicts.length ? `, ${rep.conflicts.length} conflicts kept as yours` : ''}`, 'good');
      render();
    };

    body.replaceChildren(
      h('div', { class: 'panel' }, h('h3', {}, 'Your progress'),
        h('dl', { style: 'display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0' },
          h('dt', {}, 'Facts practiced'), h('dd', { style: 'margin:0' }, `${facts.length} of 100`),
          h('dt', {}, 'Answers'), h('dd', { style: 'margin:0' }, `${facts.reduce((a, f) => a + f.correct, 0)} right, ${facts.reduce((a, f) => a + f.wrong, 0)} wrong`),
          h('dt', {}, 'XP'), h('dd', { style: 'margin:0' }, String(s.wallet.xp)),
          h('dt', {}, 'Shillings'), h('dd', { style: 'margin:0' }, String(s.wallet.shillings)),
          h('dt', {}, 'Items'), h('dd', { style: 'margin:0' }, String(Object.keys(s.items).length)),
          h('dt', {}, 'Saved changes'), h('dd', { style: 'margin:0' }, `${saves.save.ops.length}${s.rejected.length ? ` (${s.rejected.length} refused by the rules)` : ''}`),
          h('dt', {}, 'Profile'), h('dd', { style: 'margin:0;word-break:break-all' }, saves.save.profileId),
          h('dt', {}, 'This device'), h('dd', { style: 'margin:0' }, saves.device))),
      h('div', { class: 'panel pine' }, h('h3', {}, 'Progress from the original app'),
        imported ? h('p', {}, 'Imported. The old save is kept as a backup inside this save.') :
          legacyRaw ? h('div', {}, h('p', {}, 'Found progress from the original Colony to State app in this browser.'), h('button', { class: 'btn', onclick: () => importLegacy(legacyRaw) }, 'Import it')) :
            h('p', { style: 'margin:0' }, 'No old progress was found in this browser. The original app is a separate page, so its progress may not be visible here. Its cloud copy will be brought over when accounts arrive, or you can paste a save code below.')),
      h('div', { class: 'panel' }, h('h3', {}, 'Move or merge a save'),
        h('p', { style: 'font-size:14px' }, 'Copy your save code on one device and paste it on another to combine progress.'),
        h('div', { class: 'row', style: 'margin-bottom:8px' }, h('button', { class: 'btn small sky', onclick: () => copyText(saves.exportCode()) }, 'Copy my save code')),
        paste, h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn small green', onclick: mergeCode }, 'Merge pasted code'))),
    );
  };
  render();
  const off = saves.on('change', render);
  return () => off();
}
