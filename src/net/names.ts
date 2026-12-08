import { pick, randInt, type Rng } from '@/core/rng';

/** Generated display names: no free typing, so nobody can put personal info or rude words in a name. */
export const ADJECTIVES = ['Brave', 'Clever', 'Swift', 'Lucky', 'Jolly', 'Bold', 'Quiet', 'Merry', 'Steady', 'Bright', 'Plucky', 'Keen', 'Hardy', 'Gallant', 'Nimble', 'Sunny', 'Witty', 'Loyal', 'Daring', 'Gentle'] as const;
export const NOUNS = ['Printer', 'Courier', 'Sailor', 'Scout', 'Farmer', 'Drummer', 'Tinker', 'Weaver', 'Cooper', 'Pilot', 'Ranger', 'Scribe', 'Fiddler', 'Miller', 'Mapper', 'Lamplighter', 'Bellringer', 'Shipwright', 'Gardener', 'Falconer'] as const;

export const makeName = (rng: Rng) => `${pick(rng, ADJECTIVES)} ${pick(rng, NOUNS)} ${randInt(rng, 10, 99)}`;

export function isGeneratedName(s: string): boolean {
  const m = /^([A-Z][a-z]+) ([A-Z][a-z]+) (\d{2})$/.exec(s);
  return !!m && (ADJECTIVES as readonly string[]).includes(m[1]!) && (NOUNS as readonly string[]).includes(m[2]!);
}
