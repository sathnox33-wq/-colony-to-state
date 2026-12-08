import { AssetStore } from '@/assets/store';
import { BrowserStorage, SaveStore } from '@/save/store';
import { COLONY_TO_STATE, LOCKED_FINGERPRINT } from '@/content/colonyToState';

/** App-wide services, created once. */
export const storage = new BrowserStorage();
export const saves = new SaveStore(storage);
export const assets = new AssetStore();
export const content = COLONY_TO_STATE;
export const contentVerified = COLONY_TO_STATE.fingerprint === LOCKED_FINGERPRINT;

export const prefs = {
  get reducedMotion() { return document.documentElement.dataset.motion === 'reduced'; },
  set reducedMotion(v: boolean) { document.documentElement.dataset.motion = v ? 'reduced' : 'full'; storage.write('c2s.motion', v ? 'reduced' : 'full'); },
  load() {
    const m = storage.read('c2s.motion');
    if (m) document.documentElement.dataset.motion = m;
  },
};
