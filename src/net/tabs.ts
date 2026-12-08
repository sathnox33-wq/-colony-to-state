import { newId } from '@/core/ids';
import { Hub } from './hub';
import type { C2S, S2C } from './protocol';
import type { Transport } from './transport';

type ToHub = { hub: true; from: string; msg: C2S };
type ToClient = { hub?: false; to: string; msg: S2C };
type Wire = ToHub | ToClient;

/**
 * Real multiplayer between browser tabs on one device, with no server: the tab that
 * creates a lobby hosts the hub and relays over a BroadcastChannel. It tests the full
 * protocol (two real clients, real timing) before the online service exists.
 */
export class TabsTransport implements Transport {
  readonly kind = 'tabs' as const;
  readonly id = newId('t', 8);
  private ch: BroadcastChannel;
  private fns = new Set<(m: S2C) => void>();
  private hub: Hub | null = null;

  static supported() { return typeof BroadcastChannel !== 'undefined'; }

  constructor(channel = 'c2s-tabs-v1') {
    this.ch = new BroadcastChannel(channel);
    this.ch.onmessage = (e: MessageEvent<Wire>) => this.receive(e.data);
  }

  private receive(w: Wire) {
    if (w.hub) {
      if (!this.hub) return;
      this.hub.connect(w.from); // no-op for clients the hub already knows
      for (const o of this.hub.handle(w.from, w.msg)) this.deliver(o.to, o.msg);
    } else if (w.to === this.id) {
      this.fns.forEach((f) => f(w.msg));
    }
  }

  private deliver(to: string, msg: S2C) {
    if (to === this.id) this.fns.forEach((f) => f(msg));
    else this.ch.postMessage({ to, msg } satisfies ToClient);
  }

  send(msg: C2S) {
    if (msg.k === 'create') {
      // This tab becomes the host.
      this.hub = new Hub();
      this.hub.connect(this.id);
    }
    if (this.hub) for (const o of this.hub.handle(this.id, msg)) this.deliver(o.to, o.msg);
    else this.ch.postMessage({ hub: true, from: this.id, msg } satisfies ToHub);
  }

  onMessage(fn: (m: S2C) => void) { this.fns.add(fn); return () => this.fns.delete(fn); }

  close() {
    this.send({ k: 'leave' });
    this.ch.close();
    this.fns.clear();
  }
}
