import raw from './data/qdata.txt?raw';
import { fnv1a } from '@/core/hash';
import { canonicalText, parseQuestions } from './parse';
import type { ContentPack, ContentPart } from './types';

export const PARTS: readonly ContentPart[] = [
  { n: 1, name: 'British Acts and Colonial Protest', short: 'British acts', from: 1, to: 22 },
  { n: 2, name: 'North Carolina Resists', short: 'NC resists', from: 23, to: 42 },
  { n: 3, name: 'The Revolutionary War', short: 'The war', from: 43, to: 70 },
  { n: 4, name: 'Creating a New Government', short: 'New government', from: 71, to: 100 },
];

const questions = Object.freeze(parseQuestions(raw, PARTS).map((q) => Object.freeze({ ...q, options: Object.freeze([...q.options]) as unknown as typeof q.options })));

export const COLONY_TO_STATE: ContentPack = Object.freeze({
  id: 'nc8-colony-to-state',
  title: 'From Colony to State',
  parts: PARTS,
  questions,
  fingerprint: fnv1a(canonicalText(questions)),
});

/** Locked fingerprint of the person's 100 questions and answer key. Changing any character fails tests. */
export const LOCKED_FINGERPRINT = '46bf86fe';

export const questionById = (id: number) => COLONY_TO_STATE.questions.find((q) => q.id === id);
