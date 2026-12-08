import { mulberry32, type Rng } from '@/core/rng';
import { makeCode, normalizeCode, isValidCode } from './lobbyCode';
import { phraseText, EMOTES } from './quickchat';
import { isGeneratedName } from './names';
import type { C2S, LobbyInfo, PlayerInfo, S2C } from './protocol';

export interface HubOptions {
  maxPlayers?: number;
  /** Max world units a player may move per second (anti-teleport). */
  maxSpeed?: number;
  /** Minimum ms between chat messages from one player. */
  chatCooldownMs?: number;
  rng?: Rng;
  now?: () => number;
  /** World rules: may a player stand here? Lets the server refuse walking through walls. */
  walkable?: (map: string, x: number, y: number) => boolean;
}

interface Client { id: string; lobby?: string; lastChat: number; last?: { x: number; y: number; t: number; map?: string } }

export type Outbox = { to: string; msg: S2C }[];

/**
 * The authoritative game server logic, independent of how messages travel.
 * Runs in-page for local testing and bots, in one browser tab for multi-tab tests,
 * and will run in the cloud (Stage 5) with the same rules.
 */
export class Hub {
  private lobbies = new Map<string, LobbyInfo>();
  private clients = new Map<string, Client>();
  private opt: Required<Omit<HubOptions, 'walkable'>> & Pick<HubOptions, 'walkable'>;

  constructor(opt: HubOptions = {}) {
    this.opt = { maxPlayers: 4, maxSpeed: 900, chatCooldownMs: 800, rng: mulberry32(Date.now() >>> 0), now: () => Date.now(), ...opt };
  }

  connect(id: string) { if (!this.clients.has(id)) this.clients.set(id, { id, lastChat: -Infinity }); }

  disconnect(id: string): Outbox { const out = this.leave(id); this.clients.delete(id); return out; }

  lobby(code: string) { return this.lobbies.get(code); }

  handle(from: string, msg: C2S): Outbox {
    const c = this.clients.get(from);
    if (!c) return [];
    const L = c.lobby ? this.lobbies.get(c.lobby) : undefined;
    const now = this.opt.now();
    const toLobby = (m: S2C, except?: string): Outbox => (L ? L.players.filter((p) => p.id !== except).map((p) => ({ to: p.id, msg: m })) : []);
    const deny = (what: string, reason: string): Outbox => [{ to: from, msg: { k: 'denied', what, reason } }];

    switch (msg.k) {
      case 'create': {
        if (c.lobby) return deny('create', 'Already in a lobby');
        const me = this.sanitize(from, msg.me);
        let code = makeCode(this.opt.rng);
        while (this.lobbies.has(code)) code = makeCode(this.opt.rng);
        const lobby: LobbyInfo = { code, host: from, players: [me], world: {}, max: this.opt.maxPlayers };
        this.lobbies.set(code, lobby);
        c.lobby = code;
        return [{ to: from, msg: { k: 'joined', lobby: structuredClone(lobby), you: from } }];
      }
      case 'join': {
        if (c.lobby) return deny('join', 'Already in a lobby');
        const code = normalizeCode(msg.code);
        const lobby = isValidCode(code) ? this.lobbies.get(code) : undefined;
        if (!lobby) return deny('join', 'No lobby with that code');
        if (lobby.players.length >= lobby.max) return deny('join', 'That lobby is full');
        const me = this.sanitize(from, msg.me);
        lobby.players.push(me);
        c.lobby = code;
        return [
          { to: from, msg: { k: 'joined', lobby: structuredClone(lobby), you: from } },
          ...lobby.players.filter((p) => p.id !== from).map((p) => ({ to: p.id, msg: { k: 'peer-join', p: me } as S2C })),
        ];
      }
      case 'leave': return this.leave(from);
      case 'state': {
        if (!L) return [];
        const s = { ...msg.s, id: from };
        if (![s.x, s.y].every(Number.isFinite)) return [];
        const snap = (reason: string): Outbox => [{ to: from, msg: { k: 'denied', what: 'move', reason } }, ...(c.last ? [{ to: from, msg: { k: 'state', s: { ...s, x: c.last.x, y: c.last.y, map: c.last.map } } as S2C }] : [])];
        if (this.opt.walkable && !this.opt.walkable(s.map ?? '', s.x, s.y)) return snap('blocked');
        // Moving between maps (through a door) is a jump, not a walk.
        if (c.last && c.last.map === s.map) {
          const dt = Math.max(0.05, (now - c.last.t) / 1000);
          const dist = Math.hypot(s.x - c.last.x, s.y - c.last.y);
          if (dist > this.opt.maxSpeed * dt + 40) {
            // Too fast to be real: snap the player back to the last accepted spot.
            return snap('moved too fast');
          }
        }
        c.last = { x: s.x, y: s.y, t: now, map: s.map };
        return toLobby({ k: 'state', s }, from);
      }
      case 'chat': {
        if (!L) return [];
        if (!phraseText(msg.phrase)) return deny('chat', 'Only preset phrases can be sent');
        if (now - c.lastChat < this.opt.chatCooldownMs) return deny('chat', 'Slow down');
        c.lastChat = now;
        return toLobby({ k: 'chat', from, phrase: msg.phrase });
      }
      case 'emote': {
        if (!L || !(EMOTES as readonly string[]).includes(msg.emote)) return [];
        return toLobby({ k: 'emote', from, emote: msg.emote });
      }
      case 'world': {
        if (!L) return [];
        if (typeof msg.key !== 'string' || msg.key.length > 80) return deny('world', 'Bad key');
        const cur = L.world[msg.key];
        if (msg.ifRev !== undefined && (cur?.rev ?? 0) !== msg.ifRev) return deny('world', `Already changed: ${msg.key}`);
        const v = { value: msg.value, by: from, rev: (cur?.rev ?? 0) + 1 };
        L.world[msg.key] = v;
        return toLobby({ k: 'world', key: msg.key, v });
      }
      case 'ping': return [{ to: from, msg: { k: 'pong', t: msg.t } }];
    }
  }

  private sanitize(id: string, me: PlayerInfo): PlayerInfo {
    const name = isGeneratedName(me.name) ? me.name : 'Traveler';
    const color = /^#[0-9a-f]{6}$/i.test(me.color) ? me.color : '#2f6b4f';
    return { id, name, color, look: me.look };
  }

  private leave(id: string): Outbox {
    const c = this.clients.get(id);
    if (!c?.lobby) return [];
    const L = this.lobbies.get(c.lobby);
    c.lobby = undefined;
    c.last = undefined;
    if (!L) return [];
    L.players = L.players.filter((p) => p.id !== id);
    if (!L.players.length) { this.lobbies.delete(L.code); return []; }
    if (L.host === id) L.host = L.players[0]!.id;
    return L.players.map((p) => ({ to: p.id, msg: { k: 'peer-leave', id } }));
  }
}
