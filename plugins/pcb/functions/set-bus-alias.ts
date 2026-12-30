import { expandBusMembers, type Schematic } from './schematic';

/** Create or replace a bus alias definition; empty members deletes it. */
export function setBusAlias(schematic: Schematic, name: string, members: string[]): Schematic {
  const cleanName = name.trim();
  if (!cleanName || /[\s[\]{}]/.test(cleanName)) throw new Error(`Invalid bus alias name: ${name}`);
  const cleanMembers = [...new Set(members.map((member) => member.trim()).filter(Boolean))];
  for (const member of cleanMembers) {
    if (!expandBusMembers(member, schematic.busAliases)) {
      throw new Error(`Invalid bus alias member: ${member}`);
    }
  }
  const rest = schematic.busAliases.filter((alias) => alias.name !== cleanName);
  return {
    ...schematic,
    busAliases: cleanMembers.length ? [...rest, { name: cleanName, members: cleanMembers }] : rest,
  };
}
