import type { FootprintDef } from './footprint-file';
import { serializeFootprint } from './serialize-footprint';

export function serializePrettyLibrary(
  footprints: FootprintDef[],
): Array<{ path: string; text: string }> {
  return footprints.map((def) => ({
    path: `${def.name.replace(/[^\w.-]+/g, '_')}.kicad_mod`,
    text: serializeFootprint(def),
  }));
}
