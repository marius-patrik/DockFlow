import { expandBusMembers } from './expand-bus-members';
import type { BusAlias } from './schematic-types';

/** True when label text names a bus (vector, group or alias). */
export function isBusName(text: string, aliases: BusAlias[] = []): boolean {
  const members = expandBusMembers(text, aliases);
  return Boolean(members && (members.length > 1 || /[[{}]/.test(text.trim())));
}
