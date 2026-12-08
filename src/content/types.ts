/**
 * Content pack types. A pack is one subject (today: NC 8th grade Social Studies,
 * "From Colony to State"). Future subjects ship as new packs with the same shape.
 */
export type OptionIndex = 0 | 1 | 2 | 3;

/** One canonical question, exactly as written in the study guide. Never edited at runtime. */
export interface CanonicalQuestion {
  readonly id: number; // 1..100, stable forever
  readonly part: number; // 1..4
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly answer: OptionIndex; // index into options as written in the guide (A=0)
  readonly hint: string;
  readonly explanation: string;
}

export interface ContentPart {
  readonly n: number;
  readonly name: string;
  readonly short: string;
  readonly from: number;
  readonly to: number;
}

export interface ContentPack {
  readonly id: string;
  readonly title: string;
  readonly parts: readonly ContentPart[];
  readonly questions: readonly CanonicalQuestion[];
  /** Fingerprint of the canonical text. A test fails if it ever changes. */
  readonly fingerprint: string;
}
