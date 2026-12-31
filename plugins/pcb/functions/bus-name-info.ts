import { expandBusMembers, isBusName, type Schematic } from './schematic';
import type { BusNameInfo } from './schematic-wiring';

/** Parse/validate a bus or net name against vector/group/alias syntax. */
export function busNameInfo(schematic: Schematic, text: string): BusNameInfo {
  const members = expandBusMembers(text, schematic.busAliases);
  if (!members) {
    return { text, isBus: false, members: [], error: `Invalid bus syntax: ${text}` };
  }
  return { text, isBus: isBusName(text, schematic.busAliases), members };
}
