import type { CanonicalQuestion, ContentPart, OptionIndex } from './types';

const LETTERS = 'ABCD';

/**
 * Parses the canonical question file. Format per block (blank line between blocks):
 *   N|LETTER
 *   prompt
 *   option A..D (4 lines)
 *   hint
 *   explanation
 * Text is kept exactly as written: only surrounding whitespace on each line is trimmed.
 */
export function parseQuestions(raw: string, parts: readonly ContentPart[]): CanonicalQuestion[] {
  const blocks = raw.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  return blocks.map((b, i) => {
    const lines = b.trim().split('\n').map((s) => s.trim());
    if (lines.length !== 8) throw new Error(`Question block ${i + 1} has ${lines.length} lines, expected 8`);
    const [head, prompt, a, bOpt, c, d, hint, explanation] = lines as [string, string, string, string, string, string, string, string];
    const m = /^(\d+)\|([ABCD])$/.exec(head);
    if (!m) throw new Error(`Bad header "${head}" in block ${i + 1}`);
    const id = Number(m[1]);
    const part = parts.find((p) => id >= p.from && id <= p.to);
    if (!part) throw new Error(`Question ${id} is outside every part`);
    return {
      id,
      part: part.n,
      prompt,
      options: [a, bOpt, c, d] as const,
      answer: LETTERS.indexOf(m[2] as string) as OptionIndex,
      hint,
      explanation,
    };
  });
}

/** Stable text used to fingerprint the canonical set. */
export function canonicalText(qs: readonly CanonicalQuestion[]): string {
  return qs
    .map((q) => [`${q.id}|${LETTERS[q.answer]}`, q.prompt, ...q.options, q.hint, q.explanation].join('\n'))
    .join('\n\n');
}
