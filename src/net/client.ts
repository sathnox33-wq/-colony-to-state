import { Emitter } from '@/core/events';
import { Interpolator } from './interp';
import type { LobbyInfo, PlayerInfo, PlayerState, S2C, WorldValue } from './protocol';
import type { Transport } from './transport';

type Events = {
  joined: LobbyInfo;
  peerJoin: PlayerInfo;
  peerLeave: string;
  chat: { from: string; phrase: string };
  emote: { from: string; emote: string };
  world: { key: string; v: WorldValue };
  denied: { what: string; reason: string };
  corrected: PlayerState;
  error: string;
};

/**
 * Game-facing multiplayer client. Keeps the lobby, smooths remote players and
 * throttles outgoing movement. Works the same over every transport.
 */
export class NetClient extends Emitter<Events> {
  lobby: LobbyInfo | null = null;
  me: string | null = null;
  readonly remotes = new Map<string, Interpolator>();
  rtt = 0;
  private seq = 0;
  private lastSent = 0;
  private off: () => void;
  /** Movement updates per second. */
  sendRate = 12;

  constructor(readonly transport: Transport, private now: () => number = () => performance.now()) {
    super();
    this.off = transport.onMessage((m) => this.receive(m));
  }

  create(me: PlayerInfo) { this.transport.send({ k: 'create', me }); }
  join(code: string, me: PlayerInfo) { this.transport.send({ k: 'join', code, me }); }
  leave() { this.transport.send({ k: 'leave' }); this.lobby = null; this.remotes.clear(); }
  chat(phrase: string) { this.transport.send({ k: 'chat', phrase }); }
  emote(emote: string) { this.transport.send({ k: 'emote', emote }); }
  setWorld(key: string, value: unknown, ifRev?: number) { this.transport.send({ k: 'world', key, value, ifRev }); }
  ping() { this.transport.send({ k: 'ping', t: this.now() }); }

  /** Call every frame with the local player's state; sends at most `sendRate` times a second. */
  tick(s: Omit<PlayerState, 'seq' | 't' | 'id'>, force = false) {
    if (!this.lobby || !this.me) return;
    const now = this.now();
    if (!force && now - this.lastSent < 1000 / this.sendRate) return;
    this.lastSent = now;
    this.transport.send({ k: 'state', s: { ...s, id: this.me, seq: ++this.seq, t: now } });
  }

  sample(id: string) { return this.remotes.get(id)?.sample(this.now()) ?? null; }

  private receive(m: S2C) {
    switch (m.k) {
      case 'joined':
        this.lobby = m.lobby; this.me = m.you; this.remotes.clear();
        this.emit('joined', m.lobby);
        break;
      case 'peer-join':
        if (this.lobby && !this.lobby.players.some((p) => p.id === m.p.id)) this.lobby.players.push(m.p);
        this.emit('peerJoin', m.p);
        break;
      case 'peer-leave':
        if (this.lobby) this.lobby.players = this.lobby.players.filter((p) => p.id !== m.id);
        this.remotes.delete(m.id);
        this.emit('peerLeave', m.id);
        break;
      case 'state':
        if (m.s.id === this.me) { this.emit('corrected', m.s); break; }
        { let ip = this.remotes.get(m.s.id); if (!ip) this.remotes.set(m.s.id, (ip = new Interpolator())); ip.push(m.s, this.now()); }
        break;
      case 'chat': this.emit('chat', { from: m.from, phrase: m.phrase }); break;
      case 'emote': this.emit('emote', { from: m.from, emote: m.emote }); break;
      case 'world':
        if (this.lobby) this.lobby.world[m.key] = m.v;
        this.emit('world', { key: m.key, v: m.v });
        break;
      case 'denied': this.emit('denied', { what: m.what, reason: m.reason }); break;
      case 'pong': this.rtt = this.now() - m.t; break;
      case 'error': this.emit('error', m.message); break;
    }
  }

  dispose() { this.off(); this.transport.close(); this.clear(); }
}
