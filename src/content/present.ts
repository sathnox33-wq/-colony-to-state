import { shuffle, type Rng } from '@/core/rng';
import type { CanonicalQuestion, OptionIndex } from './types';

/**
 * A question as shown in play: the canonical text, with the answer positions shuffled.
 * `order[i]` is the canonical option index shown in display slot i.
 */
export interface PresentedQuestion {
  readonly q: CanonicalQuestion;
  readonly order: readonly OptionIndex[];
  readonly options: readonly string[];
  readonly correctSlot: number;
}

export function present(q: CanonicalQuestion, rng: Rng): PresentedQuestion {
  const order = shuffle(rng, [0, 1, 2, 3] as OptionIndex[]);
  return { q, order, options: order.map((i) => q.options[i]), correctSlot: order.indexOf(q.answer) };
}

export const isCorrect = (p: PresentedQuestion, slot: number) => p.order[slot] === p.q.answer;
