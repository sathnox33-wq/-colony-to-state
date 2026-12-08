import type { Dir } from '@/rig/types';

export interface PlayerInfo { id: string; name: string; color: string; look?: Record<string, string> }

/** Sent ~10 times a second while moving. Unreliable: a lost one is replaced by the next. */
export interface PlayerState { id: string; x: number; y: number; dir: Dir; flip: boolean; anim: string; seq: number; t: number; /** Which map (town or an interior) the player is in. */ map?: string }

export interface LobbyInfo { code: string; host: string; players: PlayerInfo[]; world: Record<string, WorldValue>; max: number }
export interface WorldValue { value: unknown; by: string; rev: number }

/** Client to server. */
export type C2S =
  | { k: 'create'; me: PlayerInfo }
  | { k: 'join'; code: string; me: PlayerInfo }
  | { k: 'leave' }
  | { k: 'state'; s: PlayerState }
  | { k: 'chat'; phrase: string }
  | { k: 'emote'; emote: string }
  /** Ask the server to change shared world state. `ifRev` makes it a compare-and-set (first claim wins). */
  | { k: 'world'; key: string; value: unknown; ifRev?: number }
  | { k: 'ping'; t: number };

/** Server to client. */
export type S2C =
  | { k: 'joined'; lobby: LobbyInfo; you: string }
  | { k: 'peer-join'; p: PlayerInfo }
  | { k: 'peer-leave'; id: string }
  | { k: 'state'; s: PlayerState }
  | { k: 'chat'; from: string; phrase: string }
  | { k: 'emote'; from: string; emote: string }
  | { k: 'world'; key: string; v: WorldValue }
  | { k: 'denied'; what: string; reason: string }
  | { k: 'pong'; t: number }
  | { k: 'error'; message: string };
