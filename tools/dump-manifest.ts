// Dev tool: prints the default manifest, the humanoid rig and the world catalog as JSON (used to make art templates).
import { buildDefaultManifest } from '../src/assets/defaultManifest';
import { HUMANOID } from '../src/rig/humanoid';
import { WORLD_ASSETS } from '../src/world/catalog';
process.stdout.write(JSON.stringify({ manifest: buildDefaultManifest(), rig: HUMANOID, world: WORLD_ASSETS }));
