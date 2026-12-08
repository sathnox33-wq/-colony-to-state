import { Application } from 'pixi.js';
import { assets } from './services';

/**
 * Creates a Pixi app sized to its container, with the pixel ratio capped for phones.
 * Returns a dispose function; views call it when they unmount.
 */
export async function mountPixi(host: HTMLElement, background = 0x9fd88a) {
  const app = new Application();
  const r = assets.manifest.render;
  await app.init({
    resizeTo: host, background, antialias: true, autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, r.maxPixelRatio),
    preference: 'webgl', powerPreference: 'low-power',
  });
  host.prepend(app.canvas);
  let alive = true;
  const dispose = () => { if (!alive) return; alive = false; app.destroy(true, { children: true }); };
  return { app, dispose };
}
