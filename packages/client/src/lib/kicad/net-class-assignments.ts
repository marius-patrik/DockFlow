import {
  compileNets,
  type NetClassRuleParams,
  type Schematic,
  type SchematicLabel,
} from './schematic';
import type { NetClassAssignment } from './schematic-directives';

/** Resolve directive flags to nets: highest priority wins, conflicts stated. */
export function netClassAssignments(schematic: Schematic): NetClassAssignment[] {
  const flags = new Map(
    schematic.labels
      .filter((label) => label.kind === 'netclass_flag')
      .map((label) => [label.uuid, label]),
  );
  return compileNets(schematic).map((net) => {
    const directives = (net.directiveUuids ?? [])
      .map((uuid) => flags.get(uuid))
      .filter((label): label is SchematicLabel => Boolean(label));
    if (!directives.length)
      return { net: net.name, netClass: null, ruleParams: {}, directiveUuids: [], conflicts: [] };
    const priorityOf = (label: SchematicLabel) => label.ruleParams?.priority ?? 0;
    const topPriority = Math.max(...directives.map(priorityOf));
    const winners = directives.filter((label) => priorityOf(label) === topPriority);
    const winner = winners[0] as SchematicLabel;
    const conflicts = [
      ...new Set(
        winners
          .map((label) => label.netClass ?? label.text)
          .filter((name) => name !== (winner.netClass ?? winner.text)),
      ),
    ];
    const ruleParams: NetClassRuleParams = {};
    for (const directive of [...directives].sort((a, b) => priorityOf(a) - priorityOf(b)))
      Object.assign(ruleParams, directive.ruleParams ?? {});
    return {
      net: net.name,
      netClass: winner.netClass ?? winner.text,
      ruleParams,
      directiveUuids: directives.map((label) => label.uuid),
      conflicts,
    };
  });
}
