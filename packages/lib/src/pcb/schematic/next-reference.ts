import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';

/** Next free reference for a prefix, e.g. R → R3. */
export function nextReference(schematic: Schematic, prefix: string): string {
  const used = new Set(schematic.symbols.map((symbol) => symbol.reference));
  let index = 1;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}
