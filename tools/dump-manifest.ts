// Dev tool: prints the default manifest and humanoid rig as JSON (used to make art templates).
import { buildDefaultManifest } from '../src/assets/defaultManifest';
import { HUMANOID } from '../src/rig/humanoid';
process.stdout.write(JSON.stringify({ manifest: buildDefaultManifest(), rig: HUMANOID }));
