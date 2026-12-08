import { clamp, lerp } from '@/core/math';

/**
 * Time of day. One in-game day lasts `dayMinutes` real minutes (default 16).
 * Port Liberty plays in Sunpine colours by day and turns to Lanternfall lighting at night.
 */
export class DayClock {
  /** Hours, 0 to 24. */
  hour: number;
  paused = false;
  constructor(public dayMinutes = 16, startHour = 8) { this.hour = startHour; }

  update(dt: number) { if (!this.paused) this.hour = (this.hour + (dt * 24) / (this.dayMinutes * 60)) % 24; }

  /** 0 in full daylight, 1 at full night. Dusk runs 17:30 to 20:00, dawn 5:00 to 7:00. */
  get night() { return nightAt(this.hour); }

  label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(Math.floor(m / 10) * 10).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
}

export function nightAt(hour: number) {
  if (hour >= 7 && hour < 17.5) return 0;
  if (hour >= 17.5 && hour < 20) return (hour - 17.5) / 2.5;
  if (hour >= 5 && hour < 7) return 1 - (hour - 5) / 2;
  return 1;
}

/** The colour the world is multiplied by: white by day, warm at dusk and dawn, blue at night. */
export function ambientTint(hour: number): number {
  const n = nightAt(hour);
  const dusk = hour > 12 ? clamp(1 - Math.abs(hour - 18.6) / 1.6, 0, 1) : clamp(1 - Math.abs(hour - 6) / 1.2, 0, 1);
  const mix = (a: number, b: number, k: number) => {
    const r = lerp((a >> 16) & 255, (b >> 16) & 255, k), g = lerp((a >> 8) & 255, (b >> 8) & 255, k), bb = lerp(a & 255, b & 255, k);
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bb);
  };
  let c = mix(0xffffff, 0x5662a8, n);
  c = mix(c, 0xffb27a, dusk * 0.55);
  return c;
}
