import { classifySchematicText } from './classify-schematic-text';
import { netClassAssignments } from './net-class-assignments';
import type { Schematic } from './schematic';
import type { DirectiveInventory } from './schematic-directives';

export function directiveInventory(schematic: Schematic): DirectiveInventory {
  const assignments = netClassAssignments(schematic);
  const netByDirective = new Map<string, string>();
  for (const assignment of assignments)
    for (const uuid of assignment.directiveUuids) netByDirective.set(uuid, assignment.net);
  const inventory: DirectiveInventory = {
    netClassDirectives: schematic.labels
      .filter((label) => label.kind === 'netclass_flag')
      .map((label) => ({
        uuid: label.uuid,
        netClass: label.netClass ?? label.text,
        net: netByDirective.get(label.uuid) ?? null,
        ruleParams: label.ruleParams ?? {},
        x: label.x,
        y: label.y,
      })),
    spiceDirectives: [],
    plainTexts: [],
  };
  for (const graphic of schematic.graphics) {
    if (graphic.kind !== 'text' && graphic.kind !== 'text_box') continue;
    const entry = { uuid: graphic.uuid, text: graphic.text, x: graphic.x, y: graphic.y };
    const kind = classifySchematicText(graphic.text);
    if (kind === 'spice') inventory.spiceDirectives.push(entry);
    else if (kind === 'text') inventory.plainTexts.push(entry);
    else
      inventory.netClassDirectives.push({
        uuid: graphic.uuid,
        netClass: graphic.text.replace(/^netclass\s*[:=]\s*/i, '').trim(),
        net: null,
        ruleParams: {},
        x: graphic.x,
        y: graphic.y,
      });
  }
  return inventory;
}
