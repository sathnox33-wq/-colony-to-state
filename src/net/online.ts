import type { C2S, S2C } from './protocol';
import type { Transport } from './transport';

/**
 * Placeholder for the hosted service (Firebase, Stage 5). It implements the same
 * Transport interface; until a project is configured it reports that it is offline,
 * and the game falls back to local play.
 */
export interface OnlineConfig { apiKey: string; projectId: string; databaseURL: string }

export class OnlineTransport implements Transport {
  readonly kind = 'online' as const;
  readonly id = 'offline';
  private fns = new Set<(m: S2C) => void>();
  constructor(readonly config: OnlineConfig | null) {}
  get configured() { return !!this.config; }
  send(_msg: C2S) {
    queueMicrotask(() => this.fns.forEach((f) => f({ k: 'error', message: 'Online play is not set up yet. It arrives in Stage 5.' })));
  }
  onMessage(fn: (m: S2C) => void) { this.fns.add(fn); return () => this.fns.delete(fn); }
  close() { this.fns.clear(); }
}
