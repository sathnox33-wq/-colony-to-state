import { MapBuilder, TILE as T, type WorldMap } from '../map';

/** A room: back wall two tiles tall, side walls, a door gap at the bottom. */
function room(id: string, name: string, w: number, h: number, doorX: number) {
  const b = new MapBuilder(id, name, w, h, 'floor', w * 31 + h);
  b.rect(0, 0, w - 1, 1, 'wall');
  b.rect(0, 0, 0, h - 1, 'wall'); b.rect(w - 1, 0, w - 1, h - 1, 'wall');
  b.rect(0, h - 1, w - 1, h - 1, 'wall');
  b.rect(doorX, h - 1, doorX + 1, h - 1, 'floor');
  b.zone({ id, name, x0: 0, y0: 0, x1: w - 1, y1: h - 1, mood: 'indoor' });
  return b;
}

export function buildTavern(): WorldMap {
  const b = room('tavern', 'The Salt & Pine Tavern', 14, 10, 6);
  b.obj('prop.rug', 7 * T, 6.4 * T);
  b.obj('prop.bar_counter', 7 * T, 4 * T, { id: 'bar' });
  b.obj('prop.keg', 2 * T, 3.4 * T); b.obj('prop.keg', 3 * T, 3.4 * T);
  b.obj('prop.fireplace', 11.5 * T, 2.4 * T, { id: 'fire', anim: 'flicker' });
  b.obj('prop.lobby_board', 2.6 * T, 2.1 * T, { id: 'lobby_board' });
  for (const [x, y] of [[3, 7.2], [10.6, 7.2]] as const) {
    b.obj('prop.table', x * T, y * T);
    b.obj('prop.chair', (x - 1.1) * T, (y - 0.2) * T); b.obj('prop.chair', (x + 1.1) * T, (y - 0.2) * T, { flip: true });
    b.obj('prop.candle', x * T, (y - 0.7) * T, { anim: 'flicker', block: null });
  }
  b.obj('prop.candle', 5 * T, 3.3 * T, { anim: 'flicker', block: null });
  b.obj('prop.candle', 9.6 * T, 3.3 * T, { anim: 'flicker', block: null });
  b.interact({ id: 'lobby', kind: 'lobby', x: 2.6 * T, y: 2.7 * T, r: 150, verb: 'Party', title: 'Party Board', text: 'Post a code here to play with friends.' });
  b.interact({ id: 'exit.tavern', kind: 'exit', x: 7 * T, y: 9.7 * T, r: 80, verb: 'Leave', title: 'Back to the square', to: { map: 'port-liberty', x: 26.5 * T, y: 26.9 * T, face: 'front' }, auto: true });
  b.npc({ id: 'hattie', name: 'Hattie Bell', role: 'Keeps the tavern', x: 7 * T, y: 2.8 * T, wander: 220, look: { skin: 0xf2c9a0, hair: 0xa0522d, hairStyle: 'ponytail', body: 'equip.body.waistcoat' }, dialogue: 'hattie', fictional: true });
  b.npc({ id: 'patron', name: 'Sailor Abe', role: 'Regular', x: 10.6 * T, y: 8.2 * T, wander: 0, look: { skin: 0xa86b45, hair: 0x1a1a1a, hat: 'equip.hat.tricorn', body: 'equip.body.longcoat' }, dialogue: 'patron', fictional: true });
  return b.build({ x: 7 * T, y: 8.4 * T }, { indoor: true, backdrop: 0x2a1a10 });
}

export function buildStatehouse(): WorldMap {
  const b = room('statehouse', 'The Statehouse', 16, 11, 7);
  b.obj('prop.rug', 8 * T, 6.6 * T);
  for (const x of [2, 4, 11.5]) b.obj('prop.bookshelf', x * T, 2.2 * T);
  b.obj('prop.staircase', 14 * T, 3 * T, { id: 'stairs_up' });
  b.obj('prop.desk', 8 * T, 4.6 * T, { id: 'study_desk' });
  b.obj('prop.candle', 7 * T, 4 * T, { anim: 'flicker', block: null });
  b.obj('prop.candle', 9.2 * T, 4 * T, { anim: 'flicker', block: null });
  b.obj('prop.fireplace', 7.6 * T, 2.4 * T, { anim: 'flicker' });
  for (const [x, y] of [[3, 7.6], [13, 7.6]] as const) { b.obj('prop.bench', x * T, y * T); b.obj('prop.candle', x * T, (y - 1.4) * T, { anim: 'flicker', block: null }); }
  b.interact({ id: 'desk', kind: 'desk', x: 8 * T, y: 5.3 * T, r: 170, verb: 'Study', title: 'Study Desk', text: 'All 100 questions, filed by Part.' });
  b.interact({ id: 'stairs_up', kind: 'locked', x: 14 * T, y: 3.4 * T, r: 150, verb: 'Climb', title: 'Library stairs', text: 'A rope blocks the stairs: "Library closed for cataloguing." Founders\' Table, the deck-building game, opens upstairs in Stage 9.' });
  b.interact({ id: 'exit.statehouse', kind: 'exit', x: 8 * T, y: 10.7 * T, r: 80, verb: 'Leave', title: 'Back outside', to: { map: 'port-liberty', x: 49 * T, y: 10.9 * T, face: 'front' }, auto: true });
  b.npc({ id: 'penn', name: 'Archivist Penn', role: 'Keeps the archive', x: 8 * T, y: 3.4 * T, wander: 120, look: { skin: 0xd9a47a, hair: 0x8a8a8a, body: 'equip.body.longcoat' }, dialogue: 'penn', fictional: true });
  return b.build({ x: 8 * T, y: 9.4 * T }, { indoor: true, backdrop: 0x2a1a10 });
}
