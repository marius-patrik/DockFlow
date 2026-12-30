import type { Schematic, SchematicLabel } from './schematic';
import type { DirectiveInput } from './schematic-directives';
import { cleanRuleParams } from './schematic-directives-clean-rule-params';

export function updateNetClassDirective(
  schematic: Schematic,
  uuid: string,
  patch: Partial<DirectiveInput>,
): { schematic: Schematic; updated: boolean; message: string } {
  const existing = schematic.labels.find(
    (label) => label.uuid === uuid && label.kind === 'netclass_flag',
  );
  if (!existing) return { schematic, updated: false, message: 'Directive not found.' };
  const netClass = (patch.netClass ?? existing.netClass ?? existing.text).trim();
  if (!netClass) return { schematic, updated: false, message: 'Net class name must not be empty.' };
  const ruleParams =
    patch.ruleParams === undefined ? existing.ruleParams : cleanRuleParams(patch.ruleParams);
  const next: SchematicLabel = {
    ...existing,
    text: netClass,
    netClass,
    x: patch.x ?? existing.x,
    y: patch.y ?? existing.y,
  };
  if (ruleParams) next.ruleParams = ruleParams;
  else delete next.ruleParams;
  return {
    schematic: {
      ...schematic,
      labels: schematic.labels.map((label) => (label.uuid === uuid ? next : label)),
    },
    updated: true,
    message: `Updated ${netClass} directive.`,
  };
}
