import { MapBuilder, TILE as T, type WorldMap } from '../map';
import type { GroundKind } from '../catalog';

const NOT_WATER: GroundKind[] = ['grass', 'meadow', 'path', 'cobblestone', 'sand', 'field', 'forest', 'hedge', 'cliff'];

/**
 * Port Liberty, the home hub: a fictional harbor town inspired by colonial Wilmington.
 * 64 x 48 tiles. North is up; the harbor and the sea are south.
 *
 * Districts: Market Square (centre), the Harbor (south), Westbank with the livery and the
 * homestead plot (across the river), Miller's Fields and the Windmill Meadow (north),
 * Statehouse Hill (raised, north-east), East Lane, and Lighthouse Point (raised, south-east).
 * Secrets: the Hidden Grove (behind a hedge with a gap), Smugglers' Nook (stepping stones),
 * and six lost pages.
 */
export function buildPortLiberty(): WorldMap {
  const b = new MapBuilder('port-liberty', 'Port Liberty', 64, 48, 'grass', 1776);
  const r = b.rng;

  // ---------- Land, sea and forest ----------
  b.rect(0, 0, 63, 1, 'forest'); b.rect(0, 0, 1, 35, 'forest'); b.rect(62, 0, 63, 27, 'forest');
  for (let x = 0; x < 64; x++) if (r() < 0.55) b.set(x, 2, 'forest');
  for (let y = 2; y < 34; y++) { if (r() < 0.5) b.set(2, y, 'forest'); if (r() < 0.5 && y < 27) b.set(61, y, 'forest'); }
  b.rect(0, 36, 63, 38, 'sand');
  b.rect(0, 39, 63, 47, 'water');
  b.rect(0, 43, 63, 47, 'deep');
  for (let x = 0; x < 64; x++) { if (r() < 0.35) b.set(x, 39, 'sand'); if (r() < 0.3) b.set(x, 42, 'deep'); }
  // The bay cuts into town; the stone quay runs along its north edge.
  b.rect(18, 31, 46, 32, 'cobblestone');
  b.rect(19, 33, 45, 38, 'water');
  b.disc(32, 41, 5, 'deep', ['water']);

  // ---------- River, from the northern woods to the bay ----------
  const river: [number, number][] = [[14, -1], [14.5, 4], [13, 10], [14.5, 16], [16.5, 23], [18, 28], [20, 33]];
  b.line(river, 2.6, 'water');

  // ---------- Statehouse Hill (height 1) with a cliff face and stairs ----------
  b.heightRect(40, 3, 58, 13, 1);
  b.rect(40, 3, 58, 13, 'grass', ['forest']);
  b.rect(40, 14, 58, 14, 'cliff');
  for (const x of [40, 58]) if (r() < 0.6) b.set(x, 3, 'forest');
  b.rect(44, 14, 45, 14, 'stairs');

  // ---------- Lighthouse Point (height 1) ----------
  b.heightRect(51, 29, 61, 36, 1);
  b.rect(51, 29, 61, 36, 'grass', ['sand', 'forest']);
  b.rect(51, 37, 61, 37, 'cliff');
  b.rect(62, 28, 63, 37, 'forest');
  b.rect(52, 29, 53, 29, 'stairs');

  // ---------- Hidden Grove and Smugglers' Nook (north-west woods) ----------
  b.rect(2, 2, 12, 6, 'forest');
  b.rect(3, 3, 7, 4, 'meadow');
  b.rect(2, 5, 8, 5, 'hedge');
  b.set(4, 5, 'hedge', true); // looks like hedge, but you can push through
  b.rect(3, 6, 8, 6, 'grass');
  b.rect(10, 2, 12, 4, 'meadow');
  b.line(river, 2.6, 'water', ['forest', 'meadow', 'grass']);
  for (let x = 12; x <= 16; x++) if (b.kind(x, 3) === 'water') b.set(x, 3, 'stones');

  // ---------- Fields, meadow, greens ----------
  b.rect(4, 8, 10, 12, 'field');
  b.disc(25, 6, 6.5, 'meadow', ['grass']);
  b.disc(22, 14, 3.2, 'meadow', ['grass']);

  // ---------- Roads ----------
  const road = (pts: [number, number][], w: number, k: GroundKind) => { b.line(pts, w, k, NOT_WATER.filter((x) => x !== 'cliff')); b.line(pts, w, 'bridge', ['water', 'stones']); };
  road([[0, 22], [19, 22]], 2, 'path');
  road([[19, 22], [64, 22]], 2, 'cobblestone');
  b.rect(30, 16, 41, 26, 'cobblestone');
  for (const [x, y] of [[30, 16], [41, 16], [30, 26], [41, 26]] as const) b.set(x, y, 'grass');
  road([[36, 26], [36, 31]], 2, 'cobblestone');
  road([[23, 27], [47, 27]], 2, 'cobblestone');
  road([[36, 16], [44, 16]], 2, 'path');
  road([[33, 16], [31, 12], [27, 8]], 2, 'path');
  road([[30, 17], [26.5, 15.2], [24, 15]], 1.4, 'path');
  road([[6.5, 19], [6.5, 21]], 1.4, 'path');
  road([[20, 31.5], [8, 31.5], [6.5, 30]], 1.4, 'path');
  road([[45, 13], [45, 11], [49, 11]], 2, 'cobblestone');
  road([[52.5, 30], [55, 32], [57, 33.5]], 1.4, 'path');
  road([[36, 22], [36, 16]], 2, 'cobblestone');
  b.rect(44, 14, 45, 14, 'stairs');
  b.rect(52, 29, 53, 29, 'stairs');
  // Gates through the forest edge.
  b.rect(0, 21, 2, 22, 'path'); b.rect(61, 21, 63, 22, 'cobblestone');

  // Piers
  b.rect(30, 33, 31, 40, 'dock');
  b.rect(40, 33, 41, 37, 'dock');

  // ---------- Buildings (x, y = bottom centre in world units) ----------
  const B = (asset: string, cx: number, by: number, o: Parameters<typeof b.obj>[3] = {}) => b.obj(asset, cx * T, by * T, o);
  B('bldg.tavern', 26.5, 26, { id: 'tavern', anim: 'smoke' });
  B('bldg.smithy', 26, 20, { id: 'smithy', anim: 'smoke' });
  B('bldg.print_shop', 45, 20, { id: 'print_shop' });
  B('bldg.general_store', 45, 26, { id: 'general_store' });
  B('bldg.warehouse', 27, 31, { id: 'warehouse' });
  B('bldg.harbor_house', 39.5, 31, { id: 'harbor_house' });
  B('bldg.statehouse', 49, 10, { id: 'statehouse' });
  B('bldg.livery', 6.5, 19, { id: 'livery' });
  B('bldg.cottage.a', 49.5, 20, { id: 'cottage1', anim: 'smoke' });
  B('bldg.cottage.b', 54.5, 20, { id: 'cottage2', anim: 'smoke' });
  B('bldg.cottage.c', 50.5, 27, { id: 'cottage3' });
  B('bldg.cottage.a', 55.5, 27, { id: 'cottage4', flip: true, anim: 'smoke' });
  B('bldg.cottage.b', 20.5, 20, { id: 'cottage5', flip: true });
  B('bldg.windmill', 25, 7, { id: 'windmill', anim: 'windmill' });
  B('bldg.lighthouse', 57, 33, { id: 'lighthouse', anim: 'beam' });

  // ---------- Market Square ----------
  b.obj('prop.fountain', 36 * T, 19.2 * T, { id: 'fountain', anim: 'spray' });
  b.obj('prop.dispatch_board', 33.5 * T, 24.2 * T, { id: 'dispatch' });
  b.obj('prop.notice_board', 38.6 * T, 24.2 * T, { id: 'notice' });
  b.obj('prop.market_stall', 32 * T, 18 * T, { id: 'stall1' });
  b.obj('prop.market_stall', 40 * T, 18 * T, { id: 'stall2', flip: true });
  b.obj('prop.market_stall', 40.2 * T, 25.6 * T, { id: 'stall3' });
  b.obj('prop.bench', 33 * T, 20.3 * T); b.obj('prop.bench', 39 * T, 20.3 * T);
  for (const [x, y] of [[31.2, 17.4], [40.8, 17.4], [31.1, 25.9], [41.4, 24.6], [30.9, 21.6]] as const) b.obj(r() < 0.5 ? 'prop.barrel' : 'prop.crate', x * T, y * T);
  b.obj('prop.flowers', 34.2 * T, 19.6 * T); b.obj('prop.flowers', 37.8 * T, 19.6 * T);

  // ---------- Harbor ----------
  b.obj('prop.sloop', 35.2 * T, 39.6 * T, { id: 'sloop', anim: 'bob', block: null });
  b.obj('prop.rowboat', 28.4 * T, 35.6 * T, { anim: 'bob' });
  b.obj('prop.rowboat', 43 * T, 35.2 * T, { anim: 'bob', flip: true });
  b.obj('prop.crate_stack', 22 * T, 32.4 * T); b.obj('prop.barrel', 23.3 * T, 32.6 * T); b.obj('prop.barrel', 44.4 * T, 32.6 * T);
  b.obj('prop.anchor', 34 * T, 32.7 * T); b.obj('prop.cannon', 46 * T, 32.6 * T);
  b.obj('prop.flag', 30 * T, 32.4 * T, { anim: 'flag' }); b.obj('prop.flag', 42 * T, 32.4 * T, { anim: 'flag' });
  b.obj('prop.crate', 41 * T, 34 * T); b.obj('prop.barrel', 31.4 * T, 37 * T);

  // ---------- Lamps along the roads (the lamplighter visits them at dusk) ----------
  const lamps: [number, number][] = [[29.6, 20.9], [42.4, 20.9], [34.6, 26.6], [37.6, 26.6], [34.6, 30.8], [24.4, 26.6], [47.6, 26.6], [47.6, 20.8], [56.5, 20.8], [21.5, 20.8], [17.8, 23.6], [12, 20.8], [42.9, 15.4], [47, 11.6], [27, 32.6], [44, 32.6], [54.3, 31.6]];
  lamps.forEach(([x, y], i) => b.obj('prop.lamp_post', x * T, y * T, { id: `lamp${i}`, anim: 'flicker' }));

  // ---------- Statehouse Hill ----------
  b.obj('prop.flag', 52.6 * T, 10.4 * T, { anim: 'flag' });
  b.obj('prop.cannon', 42.5 * T, 12.6 * T); b.obj('prop.bench', 51 * T, 12.8 * T);
  b.obj('prop.telescope', 56.5 * T, 12.4 * T, { id: 'hill_telescope' });
  for (const [x, y] of [[41, 5], [43, 7], [55, 5], [57, 8], [56.5, 11], [41.5, 9.5], [53.5, 4.5]] as const) b.obj(r() < 0.5 ? 'prop.tree.round' : 'prop.tree.pine.medium', x * T, y * T);
  b.obj('prop.flowers', 47 * T, 12.6 * T); b.obj('prop.flowers', 50.5 * T, 11.8 * T);

  // ---------- Lighthouse Point ----------
  b.obj('prop.telescope', 59.6 * T, 35.4 * T, { id: 'lookout' });
  b.obj('prop.cannon', 54 * T, 35.2 * T); b.obj('prop.bench', 56.4 * T, 35.6 * T);
  b.obj('prop.rock', 60.5 * T, 31 * T); b.obj('prop.bush', 52.2 * T, 33.6 * T);

  // ---------- Westbank: livery, paddock, homestead plot ----------
  b.fenceH(2, 10, 24, [6]); b.fenceH(2, 10, 29); b.fenceV(2, 24, 29); b.fenceV(11, 24, 29);
  b.obj('prop.horse', 5 * T, 27 * T, { id: 'horse1', anim: 'bob' }); b.obj('prop.horse', 8.6 * T, 26.4 * T, { id: 'horse2', flip: true, anim: 'bob' });
  b.obj('prop.haystack', 9.6 * T, 28.6 * T); b.obj('prop.cart', 10.5 * T, 19.6 * T); b.obj('prop.barrel', 3.6 * T, 19.5 * T);
  b.fenceH(3, 10, 31, [6, 7]); b.fenceH(3, 10, 35); b.fenceV(3, 31, 35); b.fenceV(11, 31, 35);
  b.obj('prop.stump', 5 * T, 33.6 * T); b.obj('prop.rock', 9 * T, 34.2 * T);

  // ---------- Miller's Fields and Windmill Meadow ----------
  b.fenceH(3, 11, 7, [7]); b.fenceH(3, 11, 13, [11]); b.fenceV(3, 8, 13); b.fenceV(12, 8, 13, [10]);
  for (let y = 8; y <= 12; y++) for (let x = 4; x <= 10; x += 1) b.at('prop.crops', x, y, { anim: 'sway', block: null });
  b.obj('prop.haystack', 22 * T, 9 * T); b.obj('prop.cart', 28.6 * T, 9.4 * T); b.obj('prop.well', 19.6 * T, 6.4 * T);
  b.obj('prop.tree.old_oak', 22.5 * T, 15 * T, { id: 'old_oak', anim: 'sway' });
  b.obj('prop.bench', 20 * T, 16.4 * T); b.obj('prop.bench', 25 * T, 16.4 * T, { flip: true });

  // ---------- Hidden places ----------
  b.obj('prop.chest', 5 * T, 3.7 * T, { id: 'grove_chest', hiddenIf: 'chest.grove' });
  b.obj('prop.flowers', 3.6 * T, 4.4 * T); b.obj('prop.flowers', 6.6 * T, 3.5 * T); b.obj('prop.stump', 6.7 * T, 4.6 * T);
  b.obj('prop.chest', 11 * T, 3.6 * T, { id: 'nook_chest', hiddenIf: 'chest.nook' });
  b.obj('prop.crate', 10.2 * T, 2.9 * T); b.obj('prop.barrel', 12.2 * T, 2.9 * T);

  // ---------- Scatter: trees, bushes, flowers, grass (never on roads or in front of doors) ----------
  const free = (tx: number, ty: number) => {
    if (b.kind(tx, ty) !== 'grass' && b.kind(tx, ty) !== 'meadow') return false;
    const cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
    return !b.objects.some((o) => Math.abs(o.x - cx) < T * 1.6 && cy > o.y - T * 3.2 && cy < o.y + T * 1.2);
  };
  for (let ty = 2; ty < 37; ty++) for (let tx = 2; tx < 62; tx++) {
    if (!free(tx, ty)) continue;
    const nearForest = [[0, -1], [-1, 0], [1, 0], [0, 1]].some(([dx, dy]) => b.kind(tx + dx!, ty + dy!) === 'forest');
    // Keep roads, stairs, bridges and docks clear of anything that blocks.
    const nearWay = [[0, -1], [-1, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => ['stairs', 'bridge', 'dock', 'cobblestone', 'path', 'stones'].includes(b.kind(tx + dx!, ty + dy!) ?? ''));
    const v = r();
    const jx = (r() - 0.5) * 60, jy = (r() - 0.5) * 50;
    if (nearForest && v < 0.45) b.obj(r() < 0.6 ? 'prop.tree.pine.full' : 'prop.tree.pine.medium', (tx + 0.5) * T + jx, (ty + 1) * T + jy * 0.4);
    else if (nearWay && v < 0.075) continue;
    else if (v < 0.035) b.obj('prop.tree.round', (tx + 0.5) * T + jx, (ty + 1) * T);
    else if (v < 0.06) b.obj('prop.bush', (tx + 0.5) * T + jx, (ty + 0.8) * T);
    else if (v < 0.075) b.obj('prop.rock', (tx + 0.5) * T + jx, (ty + 0.8) * T);
    else if (v < 0.15) b.obj('prop.flowers', (tx + 0.5) * T + jx, (ty + 0.7) * T + jy);
    else if (v < 0.3) b.obj('prop.tallgrass', (tx + 0.5) * T + jx, (ty + 0.7) * T + jy, { anim: 'sway' });
  }

  // ---------- Zones (first match wins, so small and secret ones come first) ----------
  b.zone({ id: 'grove', name: 'The Hidden Grove', x0: 2, y0: 2, x1: 8, y1: 4, mood: 'secret' });
  b.zone({ id: 'nook', name: "Smugglers' Nook", x0: 9, y0: 1, x1: 12, y1: 4, mood: 'secret' });
  b.zone({ id: 'oak', name: 'The Old Oak', x0: 18, y0: 11, x1: 26, y1: 17, mood: 'meadow' });
  b.zone({ id: 'square', name: 'Market Square', x0: 28, y0: 15, x1: 43, y1: 27, mood: 'town' });
  b.zone({ id: 'harbor', name: 'The Harbor', x0: 17, y0: 28, x1: 49, y1: 47, mood: 'harbor' });
  b.zone({ id: 'heights', name: 'Statehouse Hill', x0: 39, y0: 0, x1: 61, y1: 14, mood: 'hill' });
  b.zone({ id: 'point', name: 'Lighthouse Point', x0: 50, y0: 28, x1: 63, y1: 40, mood: 'harbor' });
  b.zone({ id: 'homestead', name: 'Your Homestead Plot', x0: 2, y0: 30, x1: 12, y1: 36, mood: 'farm' });
  b.zone({ id: 'fields', name: "Miller's Fields", x0: 2, y0: 6, x1: 12, y1: 13, mood: 'farm' });
  b.zone({ id: 'meadow', name: 'Windmill Meadow', x0: 13, y0: 0, x1: 35, y1: 12, mood: 'meadow' });
  b.zone({ id: 'west', name: 'Westbank', x0: 0, y0: 13, x1: 17, y1: 30, mood: 'farm' });
  b.zone({ id: 'east', name: 'East Lane', x0: 43, y0: 15, x1: 63, y1: 28, mood: 'town' });
  b.zone({ id: 'beach', name: 'Cape Fear Shore', x0: 0, y0: 33, x1: 63, y1: 47, mood: 'harbor' });
  b.zone({ id: 'town', name: 'Port Liberty', x0: 0, y0: 0, x1: 63, y1: 47, mood: 'town' });

  addInteractions(b);
  addTownsfolk(b);
  return b.build({ x: 35.5 * T, y: 23.6 * T });
}

function addInteractions(b: MapBuilder) {
  const I = b.interact.bind(b);
  const door = (id: string, x: number, y: number, title: string, to: { map: string; x: number; y: number }) =>
    I({ id, kind: 'door', x: x * T, y: y * T, r: 110, verb: 'Enter', title, to: { ...to, face: 'back' } });
  const locked = (id: string, x: number, y: number, title: string, text: string) => I({ id, kind: 'locked', x: x * T, y: y * T, r: 110, verb: 'Knock', title, text });
  const sign = (id: string, x: number, y: number, title: string, text: string) => {
    b.obj('prop.signpost', x * T, y * T, { id: `signpost.${id}` });
    I({ id, kind: 'sign', x: x * T, y: y * T + 40, r: 120, verb: 'Read', title, text });
  };

  door('door.tavern', 26.5, 26.3, 'The Salt & Pine Tavern', { map: 'tavern', x: 7 * T, y: 8.4 * T });
  door('door.statehouse', 49, 10.3, 'The Statehouse', { map: 'statehouse', x: 8 * T, y: 9.4 * T });
  locked('door.general_store', 45, 26.3, 'General Store', 'A note on the door: "Restocking! The shop opens when gear and trading arrive in Stage 6."');
  locked('door.print_shop', 45, 20.3, 'Print Shop', 'The presses are thumping inside. Through the window you spot a trapdoor with a heavy lock. Whatever is down there, it isn\'t open yet.');
  locked('door.harbor_house', 39.5, 31.3, 'Harbor House', 'Harbormaster Quill keeps the ledgers here. The Smugglers game launches from the docks in Stage 7.');
  locked('door.smithy', 26, 20.3, 'Smithy', 'The forge is warm but the smith is out. Crafting and upgrades come with gear in Stage 6.');
  locked('door.livery', 6.5, 19.3, 'Livery Stables', 'The horses stamp and snort. Stablemaster Odell is training riders for the Midnight Ride, which opens in Stage 8.');
  locked('door.warehouse', 27, 31.3, 'Warehouse', 'Crates stamped with tax marks are stacked to the rafters. Locked tight.');
  locked('door.lighthouse', 57, 33.3, 'Lighthouse', 'The keeper sleeps by day and keeps the lamp burning all night. Come back after dark to see the beam.');
  for (const [id, x, y] of [['cottage1', 49.5, 20.3], ['cottage2', 54.5, 20.3], ['cottage3', 50.5, 27.3], ['cottage4', 55.5, 27.3], ['cottage5', 20.5, 20.3]] as const)
    locked(`door.${id}`, x, y, 'Cottage', 'Nobody answers. Someone is baking bread inside, though.');

  I({ id: 'dispatch', kind: 'board', x: 33.5 * T, y: 24.6 * T, r: 140, verb: 'Review', title: 'Dispatch Board', text: 'Questions posted by the town. Answer three to earn shillings.' });
  I({ id: 'notice', kind: 'sign', x: 38.6 * T, y: 24.6 * T, r: 130, verb: 'Read', title: 'Town Notices', text: 'WELCOME TO PORT LIBERTY. The Dispatch Board pays shillings for every question answered. The Statehouse desk holds all 100 questions for serious study. Lost pages from the archive have blown all over town: six in all. Some say the old hedge by Miller\'s Fields isn\'t as thick as it looks.' });

  sign('sign.west', 1.6, 20.4, 'West Road', 'West: the Cape Fear Coast, the first region. The road opens with region travel in Stage 6.');
  sign('sign.east', 61.4, 20.4, 'East Road', 'East: the Backcountry. Learn Part 1 and finish its story quest to travel here (Stage 6).');
  sign('sign.homestead', 5.5, 30.6, 'Homestead Plot', 'This plot is yours. Build a cabin, plant paths and fences, and grow it into a settlement when settlements arrive in Stage 6.');
  sign('sign.hill', 46.6, 16.4, 'Statehouse Hill', 'Up the stairs: the Statehouse. Study desk inside.');
  sign('sign.pier', 32.4, 33.4, 'Smugglers\' Launch', 'Cape Fear Smugglers sails from this pier in Stage 7.');
  sign('sign.grove', 6.4, 4.6, 'Carved Stone', 'Someone carved a message here long ago: "For those who look twice." You found the Hidden Grove!');

  I({ id: 'chest.grove', kind: 'chest', x: 5 * T, y: 3.9 * T, r: 120, verb: 'Open', title: 'Old Chest', onceFlag: 'chest.grove' });
  I({ id: 'chest.nook', kind: 'chest', x: 11 * T, y: 3.8 * T, r: 120, verb: 'Open', title: "Smugglers' Cache", onceFlag: 'chest.nook' });

  // Lost pages: each holds one hint from the study guide, word for word.
  const pages: [number, number, number][] = [[20.4, 9.6, 3], [60.2, 30.4, 27], [8.6, 14.4, 45], [8.2, 37.4, 61], [56, 5.2, 74], [17.6, 12.6, 88]];
  pages.forEach(([x, y, q], i) => {
    b.obj('prop.page', x * T, y * T, { id: `page${i + 1}`, hiddenIf: `page.${i + 1}`, anim: 'bob' });
    I({ id: `page.${i + 1}`, kind: 'page', x: x * T, y: y * T, r: 110, verb: 'Pick up', title: `Lost page ${i + 1} of 6`, text: String(q), onceFlag: `page.${i + 1}` });
  });

  const land = (id: string, x: number, y: number, title: string, text: string) => I({ id, kind: 'landmark', x: x * T, y: y * T, r: 380, verb: '', title, text, auto: true });
  land('lm.oak', 22.5, 15, 'The Old Oak', 'The oldest tree in town. People have met under it to argue about the news for as long as anyone remembers.');
  land('lm.windmill', 25, 7.5, 'The Windmill', 'Its sails turn all day, grinding grain for the town bakers.');
  land('lm.statehouse', 49, 11, 'The Statehouse', 'Where the town meets and the archive is kept. All 100 questions are on file at the desk inside.');
  land('lm.lighthouse', 57, 34, 'The Lighthouse', 'It guides ships into Port Liberty at night.');
  land('lm.fountain', 36, 20, 'Market Fountain', 'The heart of Port Liberty. Everyone passes through here.');
  land('lm.grove', 5, 3.6, 'The Hidden Grove', 'A quiet clearing behind the hedge.');
  land('lm.nook', 11, 3.4, "Smugglers' Nook", 'Crates with no tax stamps. Somebody didn\'t want these found.');
}

function addTownsfolk(b: MapBuilder) {
  const skin = [0xf2c9a0, 0xd9a47a, 0xa86b45, 0x7a4a2e, 0xf5d5b8];
  const hair = [0x2b1a10, 0x6b3f1e, 0xc98a3c, 0x8a8a8a, 0x1a1a1a, 0xa0522d];
  b.npc({ id: 'amos', name: 'Amos', role: 'Town crier', x: 34.6 * T, y: 25.4 * T, wander: 220, look: { skin: skin[1]!, hair: hair[3]!, hat: 'equip.hat.tricorn', body: 'equip.body.longcoat' }, dialogue: 'amos', fictional: true });
  b.npc({ id: 'quill', name: 'Harbormaster Quill', role: 'Runs the docks', x: 33 * T, y: 32.4 * T, wander: 280, look: { skin: skin[0]!, hair: hair[3]!, hat: 'equip.hat.plumed', body: 'equip.body.longcoat', main: 'equip.main.walking_stick' }, dialogue: 'quill', fictional: true });
  b.npc({ id: 'mae', name: 'Mae', role: 'Fisher', x: 30.5 * T, y: 39.7 * T, wander: 0, look: { skin: skin[2]!, hair: hair[0]!, hairStyle: 'ponytail', body: 'equip.body.waistcoat' }, dialogue: 'mae', fictional: true });
  b.npc({ id: 'odell', name: 'Stablemaster Odell', role: 'Keeps the livery', x: 9 * T, y: 21 * T, wander: 200, look: { skin: skin[3]!, hair: hair[4]!, body: 'equip.body.waistcoat' }, dialogue: 'odell', fictional: true });
  b.npc({ id: 'tobias', name: 'Tobias', role: "Printer's apprentice", x: 43.6 * T, y: 21 * T, wander: 160, look: { skin: skin[4]!, hair: hair[2]!, hairStyle: 'curly', body: 'equip.body.waistcoat', back: 'equip.back.satchel' }, dialogue: 'tobias', fictional: true });
  b.npc({
    id: 'nell', name: 'Nell', role: 'Lamplighter', x: 30 * T, y: 22.6 * T, wander: 0, look: { skin: skin[1]!, hair: hair[5]!, hairStyle: 'ponytail', hat: 'equip.hat.tricorn', off: 'equip.off.lantern' }, dialogue: 'nell', fictional: true,
    route: b.objects.filter((o) => o.asset === 'prop.lamp_post').map((o) => ({ x: o.x + 60, y: o.y + 40 })),
  });
  b.npc({ id: 'wren', name: 'Wren', role: 'Kid who knows every shortcut', x: 23 * T, y: 17 * T, wander: 600, look: { skin: skin[0]!, hair: hair[1]!, hairStyle: 'curly' }, dialogue: 'wren', fictional: true, hours: [7, 20] });
  b.npc({ id: 'baker', name: 'Mrs. Hale', role: 'Baker', x: 52 * T, y: 23.6 * T, wander: 300, look: { skin: skin[4]!, hair: hair[3]!, hairStyle: 'ponytail', body: 'equip.body.waistcoat' }, dialogue: 'baker', fictional: true, hours: [6, 19] });
  b.npc({ id: 'farmer', name: 'Miller Jonas', role: 'Farmer', x: 13 * T, y: 9.5 * T, wander: 260, look: { skin: skin[2]!, hair: hair[0]!, hat: 'equip.hat.tricorn', main: 'equip.main.walking_stick' }, dialogue: 'farmer', fictional: true, hours: [6, 20] });
}
