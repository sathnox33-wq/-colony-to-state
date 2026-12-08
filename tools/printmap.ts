import { buildPortLiberty } from '../src/world/maps/portLiberty';
import { mapToText } from '../src/world/map';
const m = buildPortLiberty();
console.log(mapToText(m));
console.log('objects', m.objects.length, 'npcs', m.npcs.length, 'inter', m.interactables.length);
