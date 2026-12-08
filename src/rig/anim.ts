import type { Dir, PartPose, Pose } from './types';

/**
 * Procedural animation clips for the cut-out rig. They work with any art that follows
 * the template, so a new hat or coat animates with no extra drawing.
 *
 * Conventions: rotation in degrees, positive = clockwise on screen (y points down).
 * A hanging arm rotated negative swings toward +x (the character's left on screen in
 * front view is -x). In side view the character faces +x.
 */
export interface ClipContext { t: number; dir: Dir; phase: number; speed: number }
export interface Clip {
  id: string;
  label: string;
  loop: boolean;
  /** Seconds, for one-shots. */
  duration?: number;
  /** Emotes and actions are listed in the lab and in quick chat. */
  group: 'move' | 'action' | 'emote' | 'state';
  pose(c: ClipContext): Pose;
}

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const pulse = (t: number, a: number, b: number) => ease((t - a) / Math.max(1e-6, b - a));

function stride(c: ClipContext, amp: number, bob: number, lean = 0): Pose {
  const p = c.phase * TAU;
  const s = S(p);
  if (c.dir === 'side') {
    return {
      root: { y: -Math.abs(S(p)) * bob },
      parts: {
        leg_l: { rot: s * amp }, leg_r: { rot: -s * amp },
        foot_l: { rot: Math.max(0, -s) * amp * 0.4 }, foot_r: { rot: Math.max(0, s) * amp * 0.4 },
        arm_l: { rot: -s * amp * 0.8 }, arm_r: { rot: s * amp * 0.8 },
        torso: { rot: lean }, head: { rot: -lean * 0.5, y: Math.abs(C(p)) * 1.5 },
      },
    };
  }
  const lift = amp * 0.35;
  return {
    root: { y: -Math.abs(S(p)) * bob, rot: s * 1.5 },
    parts: {
      leg_l: { y: -Math.max(0, s) * lift, sy: 1 - Math.max(0, s) * 0.12 }, leg_r: { y: -Math.max(0, -s) * lift, sy: 1 - Math.max(0, -s) * 0.12 },
      arm_l: { rot: s * amp * 0.35 }, arm_r: { rot: s * amp * 0.35 },
      head: { y: Math.abs(C(p)) * 1.5, rot: -s * 1.5 },
    },
  };
}

/** Mirror-aware helper: "raise right arm outward" etc. */
const outR = (deg: number): PartPose => ({ rot: -deg });
const outL = (deg: number): PartPose => ({ rot: deg });

export const CLIPS: Clip[] = [
  {
    id: 'idle', label: 'Idle', loop: true, group: 'move',
    pose: ({ t }) => ({ root: {}, parts: { torso: { sy: 1 + S(t * 2.2) * 0.018, sx: 1 - S(t * 2.2) * 0.01 }, head: { y: S(t * 2.2 - 0.4) * 1.6, rot: S(t * 0.7) * 1.2 }, arm_l: { rot: 3 + S(t * 2.2) * 2 }, arm_r: { rot: -3 - S(t * 2.2) * 2 } }, eyes: (t % 4.2) < 0.12 ? 'blink' : 'neutral' }),
  },
  { id: 'walk', label: 'Walk', loop: true, group: 'move', pose: (c) => stride(c, 28, 5) },
  { id: 'run', label: 'Run', loop: true, group: 'move', pose: (c) => stride(c, 42, 10, 8) },
  {
    id: 'swing', label: 'Attack: swing', loop: false, duration: 0.5, group: 'action',
    pose: ({ t, dir }) => {
      const wind = pulse(t, 0, 0.18), hit = pulse(t, 0.18, 0.28), back = pulse(t, 0.3, 0.5);
      const a = dir === 'side' ? -160 * wind + 230 * hit : -130 * wind + 170 * hit;
      return { root: { x: hit * 6 * (1 - back) }, parts: { arm_r: { rot: a * (1 - back) }, torso: { rot: (dir === 'side' ? 8 : 4) * (hit - wind) * (1 - back) }, arm_l: { rot: 20 * wind * (1 - back) } }, eyes: 'cheer' };
    },
  },
  {
    id: 'thrust', label: 'Attack: thrust', loop: false, duration: 0.45, group: 'action',
    pose: ({ t }) => {
      const wind = pulse(t, 0, 0.15), hit = pulse(t, 0.15, 0.22), back = pulse(t, 0.25, 0.45);
      return { root: { x: (-4 * wind + 14 * hit) * (1 - back) }, parts: { arm_r: { rot: (30 * wind - 95 * hit) * (1 - back) }, torso: { rot: (-4 * wind + 8 * hit) * (1 - back) } } };
    },
  },
  {
    id: 'throw', label: 'Attack: throw', loop: false, duration: 0.55, group: 'action',
    pose: ({ t }) => {
      const wind = pulse(t, 0, 0.25), rel = pulse(t, 0.25, 0.33), back = pulse(t, 0.36, 0.55);
      return { parts: { arm_r: { rot: (150 * wind - 240 * rel) * (1 - back) }, torso: { rot: (-8 * wind + 12 * rel) * (1 - back) }, arm_l: { rot: (-30 * wind) * (1 - back) } } };
    },
  },
  {
    id: 'cast', label: 'Cast', loop: false, duration: 0.8, group: 'action',
    pose: ({ t }) => {
      const up = pulse(t, 0, 0.3), down = pulse(t, 0.55, 0.8), k = up * (1 - down);
      return { root: { y: -6 * k }, parts: { arm_r: outR(150 * k), arm_l: outL(150 * k), head: { rot: 0, y: -2 * k } }, eyes: 'cheer', mouth: 'cheer' };
    },
  },
  {
    id: 'block', label: 'Block', loop: false, duration: 0.5, group: 'action',
    pose: ({ t }) => { const k = pulse(t, 0, 0.08) * (1 - pulse(t, 0.35, 0.5)); return { root: { x: -3 * k }, parts: { arm_l: outL(-70 * k), arm_r: outR(-70 * k), torso: { rot: -4 * k } }, eyes: 'think' }; },
  },
  {
    id: 'hit', label: 'Hit', loop: false, duration: 0.4, group: 'state',
    pose: ({ t }) => { const k = 1 - pulse(t, 0.05, 0.4); return { root: { x: -8 * k, rot: -6 * k }, parts: { torso: { rot: -8 * k }, head: { rot: -10 * k }, arm_l: outL(25 * k), arm_r: outR(25 * k) }, eyes: 'hurt', mouth: 'oops' }; },
  },
  {
    id: 'ko', label: 'Knocked out', loop: false, duration: 0.9, group: 'state',
    pose: ({ t }) => { const k = pulse(t, 0, 0.6); return { root: { rot: 80 * k, y: 30 * k, x: -20 * k }, parts: { arm_l: outL(40 * k), arm_r: outR(-20 * k), head: { rot: 10 * k } }, eyes: 'hurt', mouth: 'oops' }; },
  },
  {
    id: 'jump', label: 'Jump', loop: false, duration: 0.6, group: 'move',
    pose: ({ t }) => {
      const squash = 1 - pulse(t, 0, 0.1) + pulse(t, 0.5, 0.6) * 0, air = S(Math.min(1, Math.max(0, (t - 0.1) / 0.45)) * Math.PI);
      return { root: { y: -60 * air, sy: 1 - 0.08 * (1 - squash) }, parts: { arm_l: outL(60 * air), arm_r: outR(60 * air), leg_l: { rot: 10 * air }, leg_r: { rot: -10 * air } } };
    },
  },
  { id: 'interact', label: 'Interact', loop: false, duration: 0.5, group: 'action', pose: ({ t }) => { const k = pulse(t, 0, 0.15) * (1 - pulse(t, 0.3, 0.5)); return { parts: { arm_r: { rot: -70 * k }, torso: { rot: 4 * k } } }; } },
  { id: 'sit', label: 'Sit', loop: true, group: 'state', pose: ({ t }) => ({ root: { y: 34 }, parts: { leg_l: { rot: 70, sy: 0.8 }, leg_r: { rot: 70, sy: 0.8 }, head: { y: S(t * 2) * 1.2 } } }) },
  // Emotes (quick chat)
  { id: 'wave', label: 'Wave', loop: false, duration: 1.4, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.2) * (1 - pulse(t, 1.2, 1.4)); return { parts: { arm_r: { rot: (-150 + S(t * 14) * 22) * k } }, eyes: 'happy', mouth: 'happy' }; } },
  { id: 'cheer', label: 'Cheer', loop: false, duration: 1.2, group: 'emote', pose: ({ t }) => { const hop = Math.abs(S(t * 8)) * (1 - pulse(t, 1, 1.2)); return { root: { y: -18 * hop }, parts: { arm_r: outR(155 * (1 - pulse(t, 1, 1.2))), arm_l: outL(155 * (1 - pulse(t, 1, 1.2))) }, eyes: 'cheer', mouth: 'cheer' }; } },
  { id: 'think', label: 'Think', loop: false, duration: 1.6, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.25) * (1 - pulse(t, 1.4, 1.6)); return { parts: { arm_r: { rot: -150 * k, y: 0 }, head: { rot: 8 * k + S(t * 3) * 2 * k } }, eyes: 'think', mouth: 'neutral' }; } },
  { id: 'laugh', label: 'Laugh', loop: false, duration: 1.2, group: 'emote', pose: ({ t }) => { const k = 1 - pulse(t, 1, 1.2); return { root: { y: -Math.abs(S(t * 18)) * 4 * k }, parts: { head: { rot: -6 * k }, torso: { rot: -3 * k } }, eyes: 'happy', mouth: 'cheer' }; } },
  { id: 'bow', label: 'Bow', loop: false, duration: 1.3, group: 'emote', pose: ({ t, dir }) => { const k = pulse(t, 0, 0.35) * (1 - pulse(t, 1, 1.3)); return { parts: { torso: dir === 'side' ? { rot: 35 * k } : { sy: 1 - 0.12 * k, y: 4 * k }, head: dir === 'side' ? { rot: 10 * k } : { y: 10 * k }, arm_r: { rot: 20 * k } }, eyes: 'happy' }; } },
  { id: 'shrug', label: 'Shrug', loop: false, duration: 1.1, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.2) * (1 - pulse(t, 0.8, 1.1)); return { parts: { arm_r: outR(60 * k), arm_l: outL(60 * k), head: { rot: 8 * k }, torso: { y: -3 * k } }, mouth: 'oops' }; } },
  { id: 'clap', label: 'Clap', loop: false, duration: 1.2, group: 'emote', pose: ({ t }) => { const k = 1 - pulse(t, 1, 1.2); const c = (S(t * 20) * 0.5 + 0.5) * k; return { parts: { arm_r: { rot: (-40 + c * 30) * k }, arm_l: { rot: (40 - c * 30) * k } }, eyes: 'happy', mouth: 'happy' }; } },
  { id: 'dance', label: 'Dance', loop: false, duration: 2, group: 'emote', pose: ({ t }) => { const k = 1 - pulse(t, 1.8, 2); return { root: { x: S(t * 6) * 8 * k, y: -Math.abs(S(t * 12)) * 8 * k, rot: S(t * 6) * 6 * k }, parts: { arm_r: { rot: (-120 + S(t * 12) * 40) * k }, arm_l: { rot: (120 + S(t * 12) * 40) * k } }, eyes: 'cheer', mouth: 'cheer' }; } },
  { id: 'salute', label: 'Salute', loop: false, duration: 1.3, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.2) * (1 - pulse(t, 1.05, 1.3)); return { parts: { arm_r: { rot: -160 * k }, head: { y: -2 * k } }, eyes: 'neutral', mouth: 'neutral' }; } },
  { id: 'cry', label: 'Cry', loop: false, duration: 1.6, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.2) * (1 - pulse(t, 1.4, 1.6)); return { root: { y: S(t * 16) * 1.5 * k }, parts: { arm_r: { rot: -150 * k }, arm_l: { rot: 150 * k }, head: { rot: 6 * k } }, eyes: 'hurt', mouth: 'oops' }; } },
  { id: 'point', label: 'Point', loop: false, duration: 1.1, group: 'emote', pose: ({ t }) => { const k = pulse(t, 0, 0.15) * (1 - pulse(t, 0.9, 1.1)); return { parts: { arm_r: { rot: -95 * k }, torso: { rot: 3 * k } }, eyes: 'neutral' }; } },
  { id: 'sleep', label: 'Sleep', loop: true, group: 'emote', pose: ({ t }) => ({ root: { y: 2 }, parts: { head: { rot: 14 + S(t * 1.4) * 3, y: 4 }, torso: { sy: 1 + S(t * 1.4) * 0.03 }, arm_l: { rot: 6 }, arm_r: { rot: -6 } }, eyes: 'blink' }) },
];

export const clipById = (id: string) => CLIPS.find((c) => c.id === id);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Blends two poses: w=0 gives a, w=1 gives b. Missing channels count as neutral. */
export function blendPose(a: Pose, b: Pose, w: number): Pose {
  const parts: Record<string, PartPose> = {};
  const ids = new Set([...Object.keys(a.parts), ...Object.keys(b.parts)]);
  for (const id of ids) {
    const x = a.parts[id] ?? {}, y = b.parts[id] ?? {};
    parts[id] = { rot: lerp(x.rot ?? 0, y.rot ?? 0, w), x: lerp(x.x ?? 0, y.x ?? 0, w), y: lerp(x.y ?? 0, y.y ?? 0, w), sx: lerp(x.sx ?? 1, y.sx ?? 1, w), sy: lerp(x.sy ?? 1, y.sy ?? 1, w) };
  }
  const ra = a.root ?? {}, rb = b.root ?? {};
  return {
    root: { x: lerp(ra.x ?? 0, rb.x ?? 0, w), y: lerp(ra.y ?? 0, rb.y ?? 0, w), rot: lerp(ra.rot ?? 0, rb.rot ?? 0, w), sx: lerp(ra.sx ?? 1, rb.sx ?? 1, w), sy: lerp(ra.sy ?? 1, rb.sy ?? 1, w) },
    parts,
    eyes: w < 0.5 ? a.eyes : b.eyes ?? a.eyes,
    mouth: w < 0.5 ? a.mouth : b.mouth ?? a.mouth,
  };
}

/**
 * Plays loops and one-shots with short crossfades. Movement drives the walk cycle by
 * distance travelled, so feet don't slide at any speed.
 */
export class Animator {
  base = 'idle';
  private oneShot: { clip: Clip; t: number } | null = null;
  private prev: { pose: Pose; t: number } | null = null;
  private time = 0;
  phase = 0;
  speed = 0;
  /** Seconds of crossfade between clips. */
  fade = 0.12;
  /** Distance in art px covered by one full stride. */
  strideLength = 150;

  constructor(public dir: Dir = 'front') {}

  setBase(id: string, current?: Pose) {
    if (id === this.base) return;
    if (current) this.prev = { pose: current, t: 0 };
    this.base = id;
  }

  play(id: string, current?: Pose) {
    const clip = clipById(id);
    if (!clip) return;
    if (clip.loop) return this.setBase(id, current);
    if (current) this.prev = { pose: current, t: 0 };
    this.oneShot = { clip, t: 0 };
  }

  get busy() { return !!this.oneShot; }
  get current() { return this.oneShot?.clip.id ?? this.base; }

  /** Advance by dt seconds, having moved `moved` art px this frame. */
  update(dt: number, moved = 0): Pose {
    this.time += dt;
    this.speed = dt > 0 ? moved / dt : 0;
    this.phase = (this.phase + moved / this.strideLength) % 1;
    let pose: Pose;
    if (this.oneShot) {
      this.oneShot.t += dt;
      const { clip, t } = this.oneShot;
      pose = clip.pose({ t, dir: this.dir, phase: this.phase, speed: this.speed });
      if (t >= (clip.duration ?? 0.5)) { this.prev = { pose, t: 0 }; this.oneShot = null; }
    } else {
      pose = (clipById(this.base) ?? CLIPS[0]!).pose({ t: this.time, dir: this.dir, phase: this.phase, speed: this.speed });
    }
    if (this.prev) {
      this.prev.t += dt;
      const w = Math.min(1, this.prev.t / this.fade);
      pose = blendPose(this.prev.pose, pose, w);
      if (w >= 1) this.prev = null;
    }
    return pose;
  }
}
