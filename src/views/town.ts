import '@/ui/town.css';
import { h, toast, seg } from '@/ui/dom';
import { ICON } from '@/ui/icons';
import { mountPixi } from '@/app/pixi';
import { assets, content, prefs, saves, storage } from '@/app/services';
import { loadUserRig } from '@/rig/userRig';
import { WorldGame, type RemotePlayer } from '@/world/game';
import { buildPortLiberty } from '@/world/maps/portLiberty';
import { buildStatehouse, buildTavern } from '@/world/maps/interiors';
import { TILE as T, kindAt, type Interactable, type WorldMap } from '@/world/map';
import { DIALOGUE, NPC_FALLBACK, type DAction, type DChoice, type DLine, type Mood } from '@/world/dialogue';
import { NPC_IDS } from '@/world/catalog';
import { TownBot } from '@/world/townBot';
import { canStand, groundHeight } from '@/world/collide';
import { present, isCorrect, type PresentedQuestion } from '@/content/present';
import type { CanonicalQuestion } from '@/content/types';
import { mulberry32 } from '@/core/rng';
import { LocalServer } from '@/net/local';
import { Hub } from '@/net/hub';
import { TabsTransport } from '@/net/tabs';
import { NetClient } from '@/net/client';
import { makeName } from '@/net/names';
import { PHRASES, EMOTES, phraseText } from '@/net/quickchat';

const POS_KEY = 'c2s.town.pos';
const L = 'ABCD';

/** Every map, built on demand. The server uses the same data to check movement. */
const BUILDERS: Record<string, () => WorldMap> = { 'port-liberty': buildPortLiberty, tavern: buildTavern, statehouse: buildStatehouse };
const cache = new Map<string, WorldMap>();
const getMap = (id: string) => { let m = cache.get(id); if (!m) cache.set(id, (m = BUILDERS[id]!())); return m; };
const MAPS = Object.fromEntries(Object.keys(BUILDERS).map((id) => [id, () => getMap(id)]));

/** The server's movement check: the same collision the client uses. */
function walkable(mapId: string, x: number, y: number) {
  const m = mapId ? cache.get(mapId) ?? (BUILDERS[mapId] ? getMap(mapId) : undefined) : undefined;
  if (!m) return true;
  return canStand(m, x, y, groundHeight(m, x, y)) || kindAt(m, Math.floor(x / T), Math.floor(y / T)) === 'stairs';
}

export async function townView(el: HTMLElement) {
  document.body.classList.add('immersive');
  const topbar = document.querySelector<HTMLElement>('.topbar');
  const root = h('div', { class: 'town' });
  root.style.setProperty('--town-top', `${topbar?.offsetHeight ?? 64}px`);
  const stage = h('div', { class: 'town-stage' });
  const hud = h('div', { class: 'hud' });
  root.append(stage, hud);
  el.append(root);

  const { app, dispose } = await mountPixi(stage, 0x3a8cc4);
  const flags = { has: (f: string) => !!saves.state.quests[f]?.done };
  const look = { skin: 0xf2c9a0, hair: 0x6b3f1e, hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat', back: 'equip.back.satchel' };
  const game = new WorldGame(app, assets, MAPS, loadUserRig(), flags, look);
  game.reducedMotion = prefs.reducedMotion;
  let saved: { map: string; x: number; y: number } | null = null;
  try { saved = JSON.parse(storage.read(POS_KEY) ?? 'null'); } catch { saved = null; }
  game.load(saved && BUILDERS[saved.map] ? saved.map : 'port-liberty', saved ?? undefined);
  const rng = mulberry32((Date.now() ^ 0x7a11) >>> 0);
  if (import.meta.env.DEV) (window as unknown as { __town: WorldGame }).__town = game;

  // ---------------------------------------------------------------- HUD
  const zoneName = h('div', { class: 'zone' }, 'Port Liberty');
  const clockIcon = h('span', { html: ICON.sun, style: 'width:16px;height:16px;display:inline-grid' });
  const clockText = h('span', {}, '');
  const partyChip = h('span', { class: 'hide' }, '');
  const shill = h('span', {}, '0'), xp = h('span', {}, '0');
  const actBtn = h('button', { class: 'act', hidden: true, 'aria-label': 'Use', onclick: () => game.interact() }, 'Talk');
  const banner = h('div', { class: 'banner', 'aria-live': 'polite' }, h('div', { class: 'small' }, ''), h('div', { class: 'big' }, ''));
  const hbtn = (icon: string, label: string, onclick: () => void) => h('button', { class: 'hbtn', 'aria-label': label, title: label, html: icon, onclick });
  hud.append(
    h('div', { class: 'hud-tl' }, h('div', { class: 'plate' }, zoneName, h('div', { class: 'sub' }, clockIcon, clockText, partyChip))),
    h('div', { class: 'hud-tr' },
      h('div', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' },
        h('span', { class: 'pill', title: 'Shillings' }, h('i', { style: 'background:var(--gold)' }), shill),
        h('span', { class: 'pill', title: 'Experience' }, h('i', { style: 'background:var(--sky)' }), xp, ' XP')),
      h('div', { class: 'btns' },
      hbtn(ICON.map, 'Field Journal and map', () => openJournal()),
      hbtn(ICON.people, 'Party', () => openParty()),
      hbtn(ICON.chat, 'Emotes and quick chat', () => openEmotes()),
      hbtn(ICON.gear, 'Settings', () => openSettings()),
      hbtn(ICON.exit, 'Leave the world', () => { location.hash = '#home'; }))),
    banner,
    h('div', { class: 'hud-br' }, actBtn),
    h('div', { class: 'hud-bl' }, h('div', { class: 'keys' }, h('kbd', {}, 'WASD'), ' move  ', h('kbd', {}, 'Shift'), ' run  ', h('kbd', {}, 'E'), ' use  · click to walk · scroll to zoom')),
  );
  const refreshWallet = () => { shill.textContent = String(saves.state.wallet.shillings); xp.textContent = String(saves.state.wallet.xp); };
  refreshWallet();
  const offSave = saves.on('change', refreshWallet);

  let bannerT = 0;
  const showBanner = (small: string, big: string, secs = 2.6) => {
    (banner.children[0] as HTMLElement).textContent = small;
    (banner.children[1] as HTMLElement).textContent = big;
    banner.classList.add('on');
    bannerT = secs;
  };
  game.on('zone', (z) => {
    zoneName.textContent = z.name;
    if (z.id === 'town' && !game.map.indoor) { banner.classList.remove('on'); bannerT = 0; }
    else showBanner(z.mood === 'secret' ? 'Secret found' : game.map.indoor ? 'Inside' : game.map.name, z.name);
  });
  game.on('prompt', (p) => { actBtn.hidden = !p; if (p) actBtn.textContent = p.verb; });
  game.on('map', () => { closeSheet(); persistPos(true); });

  // ---------------------------------------------------------------- dialogue
  let dlg: HTMLElement | null = null;
  const portrait = (npc: string, mood: Mood) => {
    const id = `portrait.${(NPC_IDS as readonly string[]).includes(npc) ? npc : 'townsperson'}.${mood}`;
    const c = h('canvas', { width: 216, height: 216 }) as HTMLCanvasElement;
    const draw = () => { const img = assets.info(id)?.img; const x = c.getContext('2d'); if (img && x) { x.clearRect(0, 0, 216, 216); x.drawImage(img, 0, 0, 216, 216); } };
    assets.texture(id); draw();
    const off = assets.on('change', (k) => { if (k === id) draw(); });
    setTimeout(off, 10000);
    return c;
  };

  interface Talk { name: string; role?: string; npc?: string; fictional?: boolean; lines: DLine[]; choices?: DChoice[]; onAction?: (a: DAction) => void; onClose?: () => void; nodes?: Record<string, { lines: DLine[]; choices?: DChoice[] }> }
  function talk(t: Talk) {
    closeDialogue();
    closeSheet();
    game.frozen = true;
    game.keys.clear();
    let lines = t.lines, choices = t.choices, i = 0, typing: number | null = null;
    const pic = t.npc ? portrait(t.npc, lines[0]?.mood ?? 'neutral') : h('canvas', { width: 216, height: 216 }) as HTMLCanvasElement;
    if (!t.npc) { const x = pic.getContext('2d'); if (x) { x.fillStyle = '#c9a46a'; x.fillRect(0, 0, 216, 216); x.fillStyle = '#fff4dc'; x.fillRect(48, 40, 120, 140); x.fillStyle = '#b5a07a'; for (let r = 0; r < 5; r++) x.fillRect(64, 62 + r * 22, 88, 8); } }
    const say = h('p', { class: 'say' });
    const row = h('div', { class: 'choices' });
    const next = h('div', { class: 'next' }, 'Tap to continue');
    const box = h('div', { class: 'panel dlg', role: 'dialog', 'aria-label': t.name },
      pic,
      h('div', {},
        h('div', { class: 'who' }, h('b', {}, t.name), t.role ? h('span', { class: 'chip light' }, t.role) : null, t.fictional ? h('span', { class: 'badge', title: 'Made up for the game, not a real historical person' }, 'Fictional') : null),
        say, row),
      next);
    const finishTyping = () => { if (typing !== null) { clearInterval(typing); typing = null; say.textContent = lines[i]!.text; } };
    const show = () => {
      const line = lines[i]!;
      if (t.npc && line.mood) { const np = portrait(t.npc, line.mood); pic.getContext('2d')?.drawImage(np, 0, 0); setTimeout(() => pic.getContext('2d')?.drawImage(np, 0, 0), 60); }
      row.replaceChildren();
      const last = i === lines.length - 1;
      next.classList.toggle('hide', last);
      if (prefs.reducedMotion) say.textContent = line.text;
      else {
        let n = 0; say.textContent = '';
        typing = window.setInterval(() => { n += 2; say.textContent = line.text.slice(0, n); if (n >= line.text.length) finishTyping(); }, 16);
      }
      if (last) {
        const cs = choices?.length ? choices : [{ label: 'Close', action: 'close' as const }];
        row.replaceChildren(...cs.map((c, k) => h('button', { class: `btn small ${k === 0 ? '' : 'plain'}`, onclick: (e: Event) => { e.stopPropagation(); pickChoice(c); } }, c.label)));
      }
    };
    const pickChoice = (c: DChoice) => {
      if (c.next && t.nodes?.[c.next]) { const n = t.nodes[c.next]!; lines = n.lines; choices = n.choices; i = 0; show(); return; }
      closeDialogue();
      if (c.action && c.action !== 'close') t.onAction?.(c.action);
      t.onClose?.();
    };
    const advance = () => {
      if (typing !== null) { finishTyping(); return; }
      if (i < lines.length - 1) { i++; show(); }
    };
    box.addEventListener('click', advance);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { closeDialogue(); t.onClose?.(); return; }
      if (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (i === lines.length - 1 && typing === null) (row.querySelector('button') as HTMLButtonElement | null)?.click(); else advance();
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && i === lines.length - 1) (row.querySelectorAll('button')[n - 1] as HTMLButtonElement | undefined)?.click();
    };
    setTimeout(() => window.addEventListener('keydown', onKey), 0);
    box.dataset.close = '';
    (box as HTMLElement & { _off?: () => void })._off = () => { window.removeEventListener('keydown', onKey); if (typing !== null) clearInterval(typing); };
    hud.append(box);
    dlg = box;
    show();
  }
  function closeDialogue() {
    if (!dlg) return;
    (dlg as HTMLElement & { _off?: () => void })._off?.();
    dlg.remove(); dlg = null;
    game.frozen = false;
    game.endTalk();
  }

  const doAction = (a: DAction) => {
    if (a === 'review') openReview();
    if (a === 'party') openParty();
    if (a === 'journal') openJournal();
    if (a === 'study') { location.hash = '#study'; }
    if (a === 'fact') {
      const q = content.questions[Math.floor(rng() * content.questions.length)]!;
      talk({ name: 'Archivist Penn', role: 'From the archive', npc: 'penn', fictional: true, lines: [{ text: `From the file on question ${q.id}: "${q.prompt}"`, mood: 'think' }, { text: `The answer on file: ${q.options[q.answer]}. ${q.explanation}`, mood: 'happy' }], choices: [{ label: 'Another one', action: 'fact' }, { label: 'Thanks', action: 'close' }], onAction: doAction });
    }
  };

  game.on('talk', ({ npc }) => {
    const script = DIALOGUE[npc.dialogue] ?? NPC_FALLBACK;
    const night = game.clock.night > 0.5;
    const lines = npc.id === 'nell' && !night ? [{ text: 'Too early for lamps. I\'ll start my rounds at dusk.' }, ...script.start.lines.slice(1)] : script.start.lines;
    talk({ name: npc.name, role: npc.role, npc: npc.id, fictional: npc.fictional, lines, choices: script.start.choices, nodes: script, onAction: doAction });
  });

  game.on('interact', (i) => useThing(i));
  game.on('discover', (i) => {
    saves.commitMany([{ t: 'quest', quest: `discover.${i.id}`, stage: 1, done: true }, { t: 'currency', cur: 'xp', delta: 10, reason: `once:discover.${i.id}` }]);
    showBanner('Discovered', i.title, 2.8);
    toast(`Added to your Field Journal: ${i.title} (+10 XP)`, 'good');
  });

  function useThing(i: Interactable) {
    switch (i.kind) {
      case 'sign': case 'locked':
        talk({ name: i.title, lines: [{ text: i.text ?? '' }] });
        break;
      case 'board': openReview(); break;
      case 'lobby': openParty(); break;
      case 'desk':
        talk({ name: i.title, lines: [{ text: 'All 100 questions are filed here by Part. Study at the desk (Test Prep), or take a quick review right here.' }], choices: [{ label: 'Open Test Prep', action: 'study' }, { label: 'Quick review', action: 'review' }, { label: 'Not now', action: 'close' }], onAction: doAction });
        break;
      case 'chest': {
        const flag = i.onceFlag!;
        const res = saves.commitMany([{ t: 'quest', quest: flag, stage: 1, done: true }, { t: 'currency', cur: 'shillings', delta: 25, reason: `once:${flag}` }, { t: 'currency', cur: 'xp', delta: 20, reason: `once:${flag}` }]);
        if (res.some((r) => r)) toast('This chest is empty', 'bad');
        else { showBanner('Treasure', '+25 shillings', 2.2); toast('You found 25 shillings and 20 XP!', 'good'); game.player.anim.play('cheer'); }
        break;
      }
      case 'page': {
        const q = content.questions.find((x) => x.id === Number(i.text)) as CanonicalQuestion;
        const flag = i.onceFlag!;
        saves.commitMany([{ t: 'quest', quest: flag, stage: 1, done: true }, { t: 'currency', cur: 'shillings', delta: 5, reason: `once:${flag}` }]);
        const found = Object.keys(saves.state.quests).filter((k) => k.startsWith('page.') && saves.state.quests[k]!.done).length;
        talk({ name: i.title, role: `${found} of 6 found`, lines: [{ text: `A torn page from the archive, question ${q.id}: "${q.prompt}"` }, { text: `Scribbled underneath: ${q.hint}` }, { text: `And in the margin: ${q.explanation} (+5 shillings)` }] });
        break;
      }
      default: break;
    }
  }

  // ---------------------------------------------------------------- sheets
  let sheet: HTMLElement | null = null;
  let sheetTick: (() => void) | null = null;
  function openSheet(title: string, ...body: (Node | null)[]) {
    closeSheet();
    closeDialogue();
    const s = h('div', { class: 'sheet' }, h('div', { class: 'panel', role: 'dialog', 'aria-label': title },
      h('div', { class: 'head' }, h('h2', {}, title), h('button', { class: 'hbtn', 'aria-label': 'Close', html: ICON.close, onclick: closeSheet })), ...body));
    hud.append(s);
    sheet = s;
    game.frozen = true;
    game.keys.clear();
    return s;
  }
  function closeSheet() { sheet?.remove(); sheet = null; sheetTick = null; if (!dlg) game.frozen = false; reviewKeys && window.removeEventListener('keydown', reviewKeys); reviewKeys = null; }
  const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && sheet) closeSheet(); };
  window.addEventListener('keydown', onEsc);

  // Review: three questions from the 100, answers shuffled.
  let reviewKeys: ((e: KeyboardEvent) => void) | null = null;
  function pick(): CanonicalQuestion {
    const qs = content.questions;
    const w = qs.map((q) => { const f = saves.state.facts[q.id]; return f ? 1 + Math.max(0, 3 - f.streak) + Math.min(f.wrong, 4) : 4; });
    let t = w.reduce((a, b) => a + b, 0) * rng();
    for (let k = 0; k < qs.length; k++) { t -= w[k]!; if (t <= 0) return qs[k]!; }
    return qs[qs.length - 1]!;
  }
  function openReview() {
    const qs: PresentedQuestion[] = [];
    while (qs.length < 3) { const q = pick(); if (!qs.some((p) => p.q.id === q.id)) qs.push(present(q, rng)); }
    let k = 0, answered = -1, right = 0;
    const body = h('div', { class: 'stack' });
    openSheet('Dispatch Board', h('p', { class: 'muted', style: 'margin:0' }, 'Three questions from your 100, exactly as written. +5 XP and +3 shillings for each right answer.'), body);
    const render = () => {
      if (k >= qs.length) {
        body.replaceChildren(h('div', { class: 'panel pine' }, h('h3', {}, `${right} of 3 right`), h('p', { style: 'margin:0' }, `You earned ${right * 3} shillings and ${right * 5 + (3 - right)} XP.`)),
          h('div', { class: 'row' }, h('button', { class: 'btn', onclick: openReview }, 'Three more'), h('button', { class: 'btn plain', onclick: closeSheet }, 'Back to town')));
        return;
      }
      const p = qs[k]!;
      const choose = (slot: number) => {
        if (answered >= 0) return;
        answered = slot;
        const ok = isCorrect(p, slot);
        if (ok) right++;
        saves.commitMany([
          { t: 'review', fact: p.q.id, ok, mode: 'world.dispatch', format: 'canonical' },
          { t: 'currency', cur: 'xp', delta: ok ? 5 : 1, reason: 'study' },
          ...(ok ? [{ t: 'currency' as const, cur: 'shillings' as const, delta: 3, reason: 'study' }] : []),
        ]);
        if (ok) game.player.anim.play('cheer');
        render();
      };
      body.replaceChildren(
        h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'badge info' }, `Question ${p.q.id} · Part ${p.q.part}`), h('span', { class: 'muted' }, `${k + 1} of 3`)),
        h('h3', { style: 'font-family:var(--font-body);font-weight:900;font-size:19px;line-height:1.3;margin:0' }, p.q.prompt),
        ...p.options.map((o, slot) => {
          const st = answered < 0 ? 'plain' : slot === p.correctSlot ? 'green' : slot === answered ? 'red' : 'plain';
          return h('button', { class: `btn ${st}`, style: 'justify-content:flex-start;text-align:left;font-family:var(--font-body);font-weight:800;font-size:16px;text-shadow:none;min-height:52px;width:100%;white-space:normal', onclick: () => choose(slot), disabled: answered >= 0 && st === 'plain' }, h('span', { class: 'chip', style: 'flex:none' }, String(slot + 1)), o);
        }),
        answered < 0 ? h('details', { class: 'muted' }, h('summary', {}, 'Need a hint?'), h('p', {}, p.q.hint)) :
          h('div', { class: `panel ${isCorrect(p, answered) ? 'pine' : ''}` }, h('b', {}, isCorrect(p, answered) ? 'Correct! ' : `The answer is ${L[p.q.answer]}: ${p.q.options[p.q.answer]}. `), p.q.explanation,
            h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:10px' }, h('button', { class: 'btn small', onclick: () => { k++; answered = -1; render(); } }, k < 2 ? 'Next question' : 'Finish'))),
      );
    };
    reviewKeys = (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 4) (body.querySelectorAll('.btn')[n - 1] as HTMLButtonElement | undefined)?.click();
      if (e.key === 'Enter' && answered >= 0) (body.querySelector('.panel .btn') as HTMLButtonElement | null)?.click();
    };
    window.addEventListener('keydown', reviewKeys);
    render();
  }

  // Field Journal: map, places, pages, secrets.
  function openJournal() {
    const town = getMap('port-liberty');
    const S = 6;
    const cv = h('canvas', { class: 'minimap', width: town.w * S, height: town.h * S, 'aria-label': 'Map of Port Liberty. Tap a spot to walk there.' }) as HTMLCanvasElement;
    const COLORS: Record<string, string> = { grass: '#7cc47f', meadow: '#94d18a', path: '#d2ad72', cobblestone: '#b4ada3', sand: '#ecd9a0', water: '#5bb6de', deep: '#3a8cc4', field: '#9a7a4a', dock: '#b07f4c', bridge: '#b07f4c', stairs: '#bfb2a0', cliff: '#8f7c66', stones: '#5bb6de', forest: '#2f6b4f', hedge: '#2f6b4f', floor: '#c0925f', wall: '#e8dcc0' };
    const landmarks = town.interactables.filter((i) => i.kind === 'landmark');
    const draw = () => {
      const x = cv.getContext('2d')!;
      for (let ty = 0; ty < town.h; ty++) for (let tx = 0; tx < town.w; tx++) { x.fillStyle = COLORS[kindAt(town, tx, ty)!] ?? '#000'; x.fillRect(tx * S, ty * S, S, S); }
      x.fillStyle = 'rgba(0,0,0,.08)';
      for (let ty = 0; ty < town.h; ty++) for (let tx = 0; tx < town.w; tx++) if (town.height[ty * town.w + tx]) x.fillRect(tx * S, ty * S, S, S);
      for (const o of town.objects) if (o.asset.startsWith('bldg.')) { x.fillStyle = '#8a5a33'; x.fillRect(o.x / T * S - 12, o.y / T * S - 16, 24, 14); }
      for (const l of landmarks) { const known = flags.has(`discover.${l.id}`); x.fillStyle = known ? '#f2c14e' : 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(l.x / T * S, l.y / T * S, known ? 6 : 3, 0, 7); x.fill(); x.strokeStyle = '#2a1608'; x.lineWidth = 2; if (known) x.stroke(); }
      if (game.map.id === 'port-liberty') { x.fillStyle = '#c8323a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(game.player.x / T * S, game.player.y / T * S, 7, 0, 7); x.fill(); x.stroke(); }
    };
    cv.addEventListener('pointerdown', (e) => {
      if (game.map.id !== 'port-liberty') { toast('Step outside to travel by map'); return; }
      const r = cv.getBoundingClientRect();
      const wx = ((e.clientX - r.left) / r.width) * town.w * T, wy = ((e.clientY - r.top) / r.height) * town.h * T;
      closeSheet();
      const sx = (wx * game.world.scale.x) + game.world.x, sy = (wy * game.world.scale.y) + game.world.y;
      const cr = app.canvas.getBoundingClientRect();
      game.tapAt(cr.left + sx, cr.top + sy);
    });
    const pages = [1, 2, 3, 4, 5, 6].map((n) => flags.has(`page.${n}`));
    const secrets = [['chest.grove', 'The Hidden Grove chest'], ['chest.nook', "The Smugglers' Nook cache"]] as const;
    openSheet('Field Journal',
      cv,
      h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, 'Gold dots are places you have discovered. Tap the map to walk there.'),
      h('h3', { style: 'margin:0' }, `Places (${landmarks.filter((l) => flags.has(`discover.${l.id}`)).length} of ${landmarks.length})`),
      h('ul', { class: 'jlist' }, ...landmarks.map((l) => { const k = flags.has(`discover.${l.id}`); return h('li', { class: k ? '' : 'locked' }, h('b', {}, k ? l.title : '???'), k ? h('span', { class: 'muted', style: 'font-size:14px' }, l.text ?? '') : null); })),
      h('h3', { style: 'margin:0' }, `Lost pages (${pages.filter(Boolean).length} of 6)`),
      h('p', { style: 'margin:0' }, pages.map((p) => (p ? '■' : '□')).join(' ')),
      h('h3', { style: 'margin:0' }, 'Secrets'),
      h('ul', { class: 'jlist' }, ...secrets.map(([f, name]) => h('li', { class: flags.has(f) ? '' : 'locked' }, flags.has(f) ? `✓ ${name}` : 'Still hidden somewhere in town'))),
    );
    draw();
    let t = 0;
    sheetTick = () => { if ((t += 1) % 20 === 0) draw(); };
  }

  function openEmotes() {
    const send = (e: string) => { game.player.anim.play(e); net?.emote(e); closeSheet(); };
    const chat = (id: string) => { const text = phraseText(id) ?? ''; game.player.say(text); net?.chat(id); closeSheet(); };
    openSheet('Emotes and quick chat',
      h('div', { class: 'emotes' }, ...EMOTES.map((e) => h('button', { class: 'btn small plain', onclick: () => send(e) }, e))),
      h('h3', { style: 'margin:0' }, 'Quick chat'),
      h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, 'Preset phrases only, so chat is always safe.'),
      h('div', { class: 'emotes', style: 'grid-template-columns:repeat(2,1fr)' }, ...PHRASES.map((p) => h('button', { class: 'btn small plain', onclick: () => chat(p.id) }, p.text))));
  }

  function openSettings() {
    const hourOut = h('output', {}, game.clock.label());
    const slider = h('input', { type: 'range', min: 0, max: 23.9, step: 0.1, value: game.clock.hour, 'aria-label': 'Time of day' }) as HTMLInputElement;
    slider.addEventListener('input', () => { game.clock.hour = Number(slider.value); hourOut.textContent = game.clock.label(); });
    const check = (label: string, on: boolean, set: (v: boolean) => void) => { const c = h('input', { type: 'checkbox' }) as HTMLInputElement; c.checked = on; c.addEventListener('change', () => set(c.checked)); return h('label', { class: 'row' }, c, label); };
    openSheet('Settings',
      h('h3', { style: 'margin:0' }, 'Time of day'),
      h('label', { class: 'range' }, h('span', {}, 'Time'), slider, hourOut),
      h('div', { class: 'row' },
        h('button', { class: 'btn small plain', onclick: () => { game.clock.hour = 9; slider.value = '9'; hourOut.textContent = game.clock.label(); } }, 'Morning'),
        h('button', { class: 'btn small plain', onclick: () => { game.clock.hour = 18.4; slider.value = '18.4'; hourOut.textContent = game.clock.label(); } }, 'Dusk'),
        h('button', { class: 'btn small plain', onclick: () => { game.clock.hour = 22; slider.value = '22'; hourOut.textContent = game.clock.label(); } }, 'Night')),
      check('Pause the clock', game.clock.paused, (v) => (game.clock.paused = v)),
      h('div', {}, h('span', { class: 'muted', style: 'font-size:14px' }, 'Length of a day'), seg([{ value: '8', label: '8 min' }, { value: '16', label: '16 min' }, { value: '32', label: '32 min' }], String(game.clock.dayMinutes) as '8' | '16' | '32', (v) => (game.clock.dayMinutes = Number(v)))),
      h('h3', { style: 'margin:0' }, 'View'),
      h('div', { class: 'row' }, h('button', { class: 'hbtn', html: ICON.minus, 'aria-label': 'Zoom out', onclick: () => (game.userZoom = Math.max(0.7, game.userZoom * 0.85)) }), h('button', { class: 'hbtn', html: ICON.plus, 'aria-label': 'Zoom in', onclick: () => (game.userZoom = Math.min(1.6, game.userZoom * 1.15)) }), h('span', { class: 'muted' }, 'Pinch or scroll also zooms')),
      check('Reduce motion', prefs.reducedMotion, (v) => { prefs.reducedMotion = v; game.reducedMotion = v; }),
      check('Show collision and triggers (for testing)', game.showCollision, (v) => (game.showCollision = v)),
      h('button', { class: 'btn small plain', onclick: () => { game.load('port-liberty'); closeSheet(); } }, 'Stuck? Return to the square'),
      h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, 'Character pivots and proportions tuned in the Rig Lab are used here too.'));
  }

  // ---------------------------------------------------------------- party
  let server: LocalServer | null = null;
  let net: NetClient | null = null;
  let mode: 'local' | 'tabs' = 'local';
  const bots: TownBot[] = [];
  const myInfo = { id: '', name: makeName(rng), color: '#F2C14E' };
  const setPartyChip = () => { const n = net?.lobby?.players.length ?? 0; partyChip.classList.toggle('hide', !n); partyChip.textContent = n ? `· Party ${net!.lobby!.code} (${n})` : ''; };
  function connect() {
    net?.dispose(); bots.splice(0).forEach((b) => b.net.dispose());
    if (mode === 'local') { server = new LocalServer(new Hub({ walkable })); net = new NetClient(server.connect()); }
    else { if (!TabsTransport.supported()) { toast('This browser cannot link tabs', 'bad'); return null; } net = new NetClient(new TabsTransport()); }
    const n = net;
    n.on('joined', (L) => { toast(`Party ${L.code} is ready`, 'good'); setPartyChip(); if (sheet?.dataset.party) openParty(); });
    n.on('peerJoin', (p) => { toast(`${p.name} joined the party`); setPartyChip(); });
    n.on('peerLeave', () => setPartyChip());
    n.on('chat', (c) => { const text = phraseText(c.phrase) ?? ''; if (c.from === n.me) return; game.remote(c.from)?.say(text); });
    n.on('emote', (e) => { if (e.from !== n.me) game.remote(e.from)?.anim.play(e.emote); });
    n.on('corrected', (s) => { if (s.map && s.map !== game.map.id) return; game.player.x = s.x; game.player.y = s.y; game.player.path = []; });
    n.on('denied', (d) => { if (d.what !== 'move') toast(d.reason, 'bad'); else if (import.meta.env.DEV) console.warn('move denied:', d.reason); });
    return n;
  }
  function openParty() {
    const L = net?.lobby;
    const codeIn = h('input', { class: 'input', placeholder: 'Party code', 'aria-label': 'Party code', maxlength: 9, autocapitalize: 'characters', style: 'max-width:11em;text-transform:uppercase' }) as HTMLInputElement;
    const s = openSheet('Party',
      h('p', { class: 'muted', style: 'margin:0' }, 'Play with up to three friends. Real online play arrives in Stage 5; today a party runs with bots on this device, or between two tabs of this page.'),
      seg([{ value: 'local', label: 'Bots on this device' }, { value: 'tabs', label: 'Another tab' }], mode, (v) => { mode = v; net?.dispose(); net = null; setPartyChip(); openParty(); }),
      L ? h('div', { class: 'panel wood' }, h('div', {}, 'Party code'), h('div', { class: 'display', style: 'font-size:34px;letter-spacing:.12em' }, L.code),
        h('ul', { style: 'margin:6px 0 0;padding-left:20px' }, ...L.players.map((p) => h('li', {}, p.name, p.id === net?.me ? ' (you)' : '', p.id === L.host ? ' · host' : ''))))
        : h('div', { class: 'row' }, h('button', { class: 'btn green', onclick: () => { const n = connect(); n?.create(myInfo); } }, 'Start a party'), codeIn, h('button', { class: 'btn sky', onclick: () => { const n = connect(); n?.join(codeIn.value, myInfo); setTimeout(() => { if (net === n && !n?.lobby) toast(mode === 'tabs' ? 'No answer. Start the party in the other tab first.' : 'No party with that code on this device.', 'bad'); }, 2500); } }, 'Join')),
      L && mode === 'local' ? h('div', { class: 'row' },
        h('button', { class: 'btn small', onclick: () => { addBot(); } }, 'Add a bot friend'),
        h('button', { class: 'btn small plain', onclick: () => { const b = bots.pop(); b?.net.dispose(); setTimeout(openParty, 200); } }, 'Remove a bot')) : null,
      L ? h('button', { class: 'btn small red', onclick: () => { net?.leave(); net?.dispose(); net = null; bots.splice(0).forEach((b) => b.net.dispose()); setPartyChip(); openParty(); } }, 'Leave the party') : null,
      h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, 'Bots walk the same streets with the same collision, follow you around, and use quick chat and emotes. The server checks every step.'));
    s.dataset.party = '1';
  }
  function addBot() {
    if (!net?.lobby || !server) return;
    if (net.lobby.players.length >= net.lobby.max) { toast('A party holds 4 players', 'bad'); return; }
    const b = new TownBot(new NetClient(server.connect()), getMap('port-liberty'), Math.floor(rng() * 1e9));
    b.follow = () => (game.map.id === 'port-liberty' ? { x: game.player.x, y: game.player.y } : null);
    b.net.join(net.lobby.code, b.info);
    bots.push(b);
    setTimeout(openParty, 300);
  }

  // ---------------------------------------------------------------- loop
  let lastPos = 0;
  function persistPos(force = false) {
    const now = performance.now();
    if (!force && now - lastPos < 3000) return;
    lastPos = now;
    storage.write(POS_KEY, JSON.stringify({ map: game.map.id, x: Math.round(game.player.x), y: Math.round(game.player.y) }));
  }
  const tick = (t: { deltaMS: number }) => {
    const dt = Math.min(0.05, t.deltaMS / 1000);
    game.update(dt);
    clockText.textContent = game.clock.label();
    clockIcon.innerHTML = game.clock.night > 0.5 ? ICON.moon : ICON.sun;
    if (bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove('on');
    sheetTick?.();
    for (const b of bots) b.update(dt);
    const n = net;
    if (n?.lobby) {
      const p = game.player;
      n.tick({ x: p.x, y: p.y, dir: p.dir, flip: p.flip, anim: Math.hypot(p.vx, p.vy) > 20 ? 'walk' : 'idle', map: game.map.id });
      const list: RemotePlayer[] = [];
      for (const pl of n.lobby.players) {
        if (pl.id === n.me) continue;
        const s = n.sample(pl.id);
        if (s) list.push({ id: pl.id, name: pl.name, color: pl.color, x: s.x, y: s.y, dir: s.dir, flip: s.flip, anim: s.anim, map: s.map });
      }
      game.syncRemotes(list, dt);
    } else game.syncRemotes([], dt);
    persistPos();
  };
  app.ticker.add(tick);
  const onResize = () => root.style.setProperty('--town-top', `${topbar?.offsetHeight ?? 64}px`);
  window.addEventListener('resize', onResize);
  // Welcome the first time.
  if (!storage.read('c2s.town.welcomed')) {
    storage.write('c2s.town.welcomed', '1');
    setTimeout(() => talk({ name: 'Welcome to Port Liberty', lines: [
      { text: 'This is the town at the heart of Colony to State. Walk around, talk to people, and find what is hidden.' },
      { text: 'On a phone: drag anywhere to move, tap a spot or a person to walk there, and press the big button to use things.' },
      { text: 'The Dispatch Board in the square pays shillings for answering questions. The Statehouse on the hill has all 100 questions.' },
    ] }), 600);
  }

  return () => {
    persistPos(true);
    app.ticker.remove(tick);
    window.removeEventListener('keydown', onEsc);
    window.removeEventListener('resize', onResize);
    closeDialogue(); closeSheet();
    offSave();
    bots.forEach((b) => b.net.dispose()); net?.dispose();
    game.dispose();
    dispose();
    document.body.classList.remove('immersive');
  };
}
