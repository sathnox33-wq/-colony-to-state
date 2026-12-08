import { COLONY_TO_STATE, LOCKED_FINGERPRINT, PARTS } from '@/content/colonyToState';
import { present, isCorrect } from '@/content/present';
import { mulberry32 } from '@/core/rng';

describe('canonical questions', () => {
  const qs = COLONY_TO_STATE.questions;
  it('has exactly 100 questions numbered 1..100', () => {
    expect(qs.map((q) => q.id)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  });
  it('matches the locked fingerprint (the study guide text and answer key are unchanged)', () => {
    expect(COLONY_TO_STATE.fingerprint).toBe(LOCKED_FINGERPRINT);
  });
  it('has 4 distinct non-empty options, a hint and an explanation for every question', () => {
    for (const q of qs) {
      expect(new Set(q.options).size).toBe(4);
      expect(q.options.every((o) => o.length > 0)).toBe(true);
      expect(q.hint.length).toBeGreaterThan(10);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });
  it('assigns parts by the guide ranges', () => {
    for (const p of PARTS) expect(qs.filter((q) => q.part === p.n).length).toBe(p.to - p.from + 1);
  });
  it('matches the answer key', () => {
    const key = qs.map((q) => 'ABCD'[q.answer]).join('');
    expect(key).toMatchSnapshot();
  });
  it('is frozen at runtime', () => {
    expect(Object.isFrozen(qs)).toBe(true);
    expect(Object.isFrozen(qs[0])).toBe(true);
  });
});

describe('presentation shuffles answer positions only', () => {
  it('keeps the canonical text and tracks the correct slot', () => {
    const rng = mulberry32(7);
    for (const q of COLONY_TO_STATE.questions) {
      const p = present(q, rng);
      expect([...p.options].sort()).toEqual([...q.options].sort());
      expect(p.options[p.correctSlot]).toBe(q.options[q.answer]);
      expect(isCorrect(p, p.correctSlot)).toBe(true);
      expect([0, 1, 2, 3].filter((s) => isCorrect(p, s)).length).toBe(1);
    }
  });
  it('spreads correct answers across slots', () => {
    const rng = mulberry32(1);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) counts[present(COLONY_TO_STATE.questions[i % 100]!, rng).correctSlot]!++;
    for (const c of counts) expect(c).toBeGreaterThan(400);
  });
});
