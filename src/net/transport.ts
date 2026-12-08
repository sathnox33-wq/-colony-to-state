import type { C2S, S2C } from './protocol';

/**
 * How messages travel between a client and the authoritative hub.
 * The game only ever talks to this interface, so switching from the local
 * simulator to the online service is a setting, not a rewrite.
 */
export interface Transport {
  readonly kind: 'local' | 'tabs' | 'online';
  readonly id: string;
  send(msg: C2S): void;
  onMessage(fn: (msg: S2C) => void): () => void;
  close(): void;
}

export interface LinkConditions {
  /** One-way delay in ms. */
  latency: number;
  /** Random extra delay, 0..jitter ms. */
  jitter: number;
  /** Chance (0..1) to drop an unreliable message (movement only). */
  loss: number;
}

export const GOOD_LINK: LinkConditions = { latency: 40, jitter: 15, loss: 0 };
export const PHONE_LINK: LinkConditions = { latency: 120, jitter: 60, loss: 0.03 };
