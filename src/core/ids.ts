import { mulberry32, type Rng } from './rng';

const ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';

let fallback: Rng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);

function randomByte(): number {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint8Array(1))[0] as number;
  return Math.floor(fallback() * 256);
}

/** Random id, e.g. for transactions and item instances. */
export function newId(prefix = '', len = 12): string {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[randomByte() % ALPHA.length];
  return prefix ? `${prefix}_${s}` : s;
}

/** For tests: make ids deterministic. */
export function _seedIds(seed: number) {
  fallback = mulberry32(seed);
}
