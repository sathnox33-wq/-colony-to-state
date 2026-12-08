/**
 * Every world object the game can place, with its delivery size, anchor, collision box and
 * light. One list feeds the asset manifest (so each object has a replaceable art slot) and
 * the world (so collision and depth sorting match the art's footprint).
 *
 * Units: delivery pixels = world units. One tile is 128. Anchor (ax, ay) is where the object
 * stands, as a fraction of its canvas; most objects stand on their bottom centre.
 */
export interface WorldAsset {
  id: string;
  w: number; h: number;
  ax?: number; ay?: number;
  color: string;
  /** Collision box relative to the anchor point: [left, top, right, bottom]. */
  block?: [number, number, number, number];
  /** Fades when a character walks behind it. */
  tall?: boolean;
  /** Glows at night. `dy` is the light's height above the anchor. */
  light?: { r: number; dy: number; dx?: number; color?: number };
  /** Drawn flat on the ground (rugs, crop rows): always below characters. */
  flat?: boolean;
  label?: string;
}

const T = 128;
/** A building: footprint in tiles (fw wide, fd deep), canvas height in units. */
const bldg = (id: string, fw: number, fd: number, h: number, color: string, extra: Partial<WorldAsset> = {}): WorldAsset =>
  ({ id: `bldg.${id}`, w: fw * T, h, color, block: [-fw * T / 2 + 6, -fd * T, fw * T / 2 - 6, 0], tall: true, ...extra });
const prop = (id: string, w: number, h: number, color: string, block?: WorldAsset['block'], extra: Partial<WorldAsset> = {}): WorldAsset =>
  ({ id: `prop.${id}`, w, h, color, block, ...extra });

export const WORLD_ASSETS: WorldAsset[] = [
  // Buildings in Port Liberty
  bldg('tavern', 5, 3, 560, '#B5533C', { light: { r: 300, dy: 150, color: 0xffc070 } }),
  bldg('statehouse', 6, 4, 760, '#E8DCC0', { light: { r: 360, dy: 170, color: 0xffd890 } }),
  bldg('general_store', 4, 3, 480, '#D9782D', { light: { r: 260, dy: 130 } }),
  bldg('print_shop', 4, 3, 480, '#6E7FA8', { light: { r: 260, dy: 130 } }),
  bldg('harbor_house', 5, 3, 500, '#6EC1E4', { light: { r: 280, dy: 140 } }),
  bldg('smithy', 4, 3, 440, '#7A7470', { light: { r: 300, dy: 90, color: 0xff9a50 } }),
  bldg('livery', 5, 3, 460, '#8A5A33', { light: { r: 260, dy: 120 } }),
  bldg('warehouse', 4, 3, 420, '#9C7B5A'),
  bldg('cottage.a', 3, 3, 420, '#E9C98F', { light: { r: 220, dy: 120 } }),
  bldg('cottage.b', 3, 3, 400, '#C9D6A3', { light: { r: 220, dy: 120 } }),
  bldg('cottage.c', 3, 2, 380, '#E3B5A4', { light: { r: 220, dy: 110 } }),
  bldg('windmill', 2, 2, 680, '#E8DCC0'),
  bldg('lighthouse', 2, 2, 960, '#F4F0E6', { light: { r: 520, dy: 860, color: 0xfff0b0 } }),
  // Settlement buildings (used from Stage 6; listed so their art slots exist now)
  bldg('town_hall', 4, 4, 820, '#B5533C'),
  bldg('home', 3, 3, 614, '#8A5A33'),
  bldg('smithy.t1', 3, 2, 410, '#6B6B6B'),
  bldg('smithy.t2', 3, 3, 614, '#6B6B6B'),
  bldg('smithy.t3', 4, 4, 820, '#6B6B6B'),

  // Town props
  prop('fountain', 384, 320, '#9AA3A8', [-160, -100, 160, 0], { label: 'Fountain' }),
  prop('market_stall', 288, 272, '#D9782D', [-120, -70, 120, 0]),
  prop('barrel', 96, 128, '#8A5A33', [-38, -34, 38, 0]),
  prop('crate', 112, 112, '#A0703F', [-46, -38, 46, 0]),
  prop('crate_stack', 176, 208, '#A0703F', [-80, -50, 80, 0]),
  prop('lamp_post', 64, 304, '#2B2233', [-14, -14, 14, 0], { light: { r: 330, dy: 270, color: 0xffc870 } }),
  prop('notice_board', 192, 224, '#8A5A33', [-82, -30, 82, 0]),
  prop('dispatch_board', 256, 272, '#8A5A33', [-110, -34, 110, 0], { light: { r: 220, dy: 200, color: 0xffd890 } }),
  prop('bench', 192, 112, '#8A5A33', [-84, -44, 84, 0]),
  prop('fence.h', 128, 104, '#9C6B3C', [-64, -18, 64, 0]),
  prop('fence.v', 40, 160, '#9C6B3C', [-18, -128, 18, 0]),
  prop('signpost', 112, 208, '#8A5A33', [-16, -14, 16, 0]),
  prop('well', 176, 224, '#9AA3A8', [-74, -56, 74, 0]),
  prop('cart', 240, 176, '#8A5A33', [-104, -48, 104, 0]),
  prop('haystack', 176, 144, '#E8C65A', [-76, -48, 76, 0]),
  prop('horse', 240, 208, '#7A4A2A', [-92, -40, 92, 0]),
  prop('sloop', 704, 640, '#6B4A2E', undefined, { tall: true, label: 'Sloop' }),
  prop('rowboat', 256, 128, '#8A5A33'),
  prop('anchor', 128, 144, '#4A4F5A', [-44, -30, 44, 0]),
  prop('cannon', 208, 144, '#3B3F48', [-88, -46, 88, 0]),
  prop('flag', 112, 352, '#C8323A', [-12, -12, 12, 0]),
  prop('chest', 128, 112, '#B5782F', [-52, -40, 52, 0]),
  prop('page', 72, 72, '#FFF4DC', undefined, { ay: 0.5 }),
  prop('tree.pine.small', 160, 288, '#2F6B4F', [-24, -24, 24, 0], { tall: true }),
  prop('tree.pine.medium', 208, 400, '#2F6B4F', [-28, -26, 28, 0], { tall: true }),
  prop('tree.pine.full', 272, 512, '#1E4636', [-32, -28, 32, 0], { tall: true }),
  prop('tree.round', 288, 368, '#4E9A58', [-30, -26, 30, 0], { tall: true }),
  prop('tree.old_oak', 720, 704, '#3F8A4A', [-80, -60, 80, 0], { tall: true, label: 'The Old Oak' }),
  prop('bush', 144, 104, '#4E9A58', [-56, -34, 56, 0]),
  prop('rock', 144, 104, '#9AA3A8', [-58, -36, 58, 0]),
  prop('stump', 112, 80, '#8A5A33', [-40, -28, 40, 0]),
  prop('flowers', 128, 72, '#E86B8F'),
  prop('tallgrass', 112, 88, '#5FAF5F'),
  prop('crops', 128, 96, '#8BBF4A', undefined, { flat: false }),
  prop('telescope', 112, 208, '#B5782F', [-30, -24, 30, 0]),

  // Interior props
  prop('table', 240, 176, '#8A5A33', [-110, -70, 110, 0]),
  prop('chair', 80, 120, '#7A4A2A', [-30, -24, 30, 0]),
  prop('bar_counter', 768, 208, '#7A4A2A', [-384, -84, 384, 0]),
  prop('fireplace', 288, 304, '#7A7470', [-140, -60, 140, 0], { light: { r: 420, dy: 90, color: 0xff9a50 } }),
  prop('bookshelf', 256, 320, '#6B4A2E', [-128, -56, 128, 0]),
  prop('desk', 288, 176, '#6B4A2E', [-140, -70, 140, 0]),
  prop('rug', 448, 288, '#B5533C', undefined, { ay: 0.5, flat: true }),
  prop('keg', 128, 160, '#8A5A33', [-54, -44, 54, 0]),
  prop('lobby_board', 256, 256, '#8A5A33', [-120, -30, 120, 0]),
  prop('candle', 48, 96, '#FFF4DC', undefined, { light: { r: 200, dy: 80, color: 0xffc070 } }),
  prop('staircase', 256, 320, '#8A5A33', [-128, -120, 128, 0]),
];

export const WORLD_ASSET = new Map(WORLD_ASSETS.map((a) => [a.id, a]));

/** Ground kinds with their own tile art slot (two variants each). */
export const GROUND_KINDS = ['grass', 'meadow', 'path', 'cobblestone', 'sand', 'water', 'deep', 'field', 'dock', 'bridge', 'stairs', 'cliff', 'stones', 'forest', 'hedge', 'floor', 'wall'] as const;
export type GroundKind = (typeof GROUND_KINDS)[number];

/** Townsfolk with portrait slots. */
export const NPC_IDS = ['hattie', 'quill', 'odell', 'penn', 'nell', 'amos', 'tobias', 'mae', 'townsperson'] as const;
