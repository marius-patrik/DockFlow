import type { BusAlias } from '@dockflow/lib/pcb/schematic/schematic-types';

/**
 * Bus member expansion: vector `DATA[0..7]` → DATA0..DATA7 (either
 * direction), group `{SDA SCL}` → members, alias name → its members.
 * Plain names expand to themselves. Returns null for junk bus syntax.
 */
export function expandBusMembers(text: string, aliases: BusAlias[] = []): string[] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const alias = aliases.find((entry) => entry.name === trimmed);
  if (alias) return [...alias.members];
  const vector = /^([^\s[\]{}]+)\[(\d+)\.\.(\d+)\]$/.exec(trimmed);
  if (vector) {
    const [, prefix, fromText, toText] = vector as unknown as [string, string, string, string];
    const from = Number(fromText);
    const to = Number(toText);
    if (Math.abs(to - from) > 1023) return null;
    const step = to >= from ? 1 : -1;
    const members: string[] = [];
    for (let index = from; ; index += step) {
      members.push(`${prefix}${index}`);
      if (index === to) break;
    }
    return members;
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const members = trimmed
      .slice(1, -1)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((member) => expandBusMembers(member, aliases) ?? []);
    return members.length ? members : null;
  }
  if (/[[\]{}]/.test(trimmed)) return null;
  return [trimmed];
}
