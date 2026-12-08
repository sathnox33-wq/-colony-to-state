import { newId } from '@/core/ids';
import { Hub, type Outbox } from './hub';
import type { C2S, S2C } from './protocol';
import { GOOD_LINK, type LinkConditions, type Transport } from './transport';

/**
 * Runs the hub inside the page and connects any number of clients to it with
 * simulated latency, jitter and packet loss. Used for bots and for testing.
 */
export class LocalServer {
  readonly hub: Hub;
  conditions: LinkConditions = { ...GOOD_LINK };
  private sinks = new Map<string, (m: S2C) => void>();
  /** Delays per client are kept in order (like a real connection) except dropped movement. */
  private lastDelivery = new Map<string, number>();

  constructor(hub = new Hub(), private schedule: (fn: () => void, ms: number) => void = (fn, ms) => setTimeout(fn, ms)) {
    this.hub = hub;
  }

  connect(): LocalTransport {
    const t = new LocalTransport(this, newId('c', 8));
    this.hub.connect(t.id);
    return t;
  }

  /** @internal */
  attach(id: string, sink: (m: S2C) => void) { this.sinks.set(id, sink); }

  /** @internal */
  fromClient(id: string, msg: C2S) {
    if (msg.k === 'state' && Math.random() < this.conditions.loss) return;
    this.later(id, () => this.dispatch(this.hub.handle(id, msg)));
  }

  /** @internal */
  disconnect(id: string) {
    this.dispatch(this.hub.disconnect(id));
    this.sinks.delete(id);
  }

  private dispatch(out: Outbox) {
    for (const { to, msg } of out) {
      if (msg.k === 'state' && Math.random() < this.conditions.loss) continue;
      this.later(to, () => this.sinks.get(to)?.(msg));
    }
  }

  private later(key: string, fn: () => void) {
    const { latency, jitter } = this.conditions;
    if (latency <= 0 && jitter <= 0) return fn();
    const now = performance.now();
    const at = Math.max(now + latency + Math.random() * jitter, this.lastDelivery.get(key) ?? 0);
    this.lastDelivery.set(key, at);
    this.schedule(fn, at - now);
  }
}

export class LocalTransport implements Transport {
  readonly kind = 'local' as const;
  private fns = new Set<(m: S2C) => void>();
  constructor(private server: LocalServer, readonly id: string) {
    server.attach(id, (m) => this.fns.forEach((f) => f(m)));
  }
  send(msg: C2S) { this.server.fromClient(this.id, msg); }
  onMessage(fn: (m: S2C) => void) { this.fns.add(fn); return () => this.fns.delete(fn); }
  close() { this.server.disconnect(this.id); this.fns.clear(); }
}
