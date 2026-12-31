import { newUuid, type Schematic, type SchematicLabel } from './schematic';
import type { DirectiveInput } from './schematic-directives';
import { cleanRuleParams } from './schematic-directives-clean-rule-params';

export function placeNetClassDirective(
  schematic: Schematic,
  input: DirectiveInput,
): { schematic: Schematic; directive: SchematicLabel | null; message: string } {
  const netClass = input.netClass.trim();
  if (!netClass)
    return { schematic, directive: null, message: 'Net class name must not be empty.' };
  const ruleParams = cleanRuleParams(input.ruleParams);
  const directive: SchematicLabel = {
    uuid: newUuid(),
    text: netClass,
    x: input.x,
    y: input.y,
    kind: 'netclass_flag',
    netClass,
    ...(ruleParams ? { ruleParams } : {}),
    ...(input.angle ? { angle: input.angle } : {}),
  };
  return {
    schematic: { ...schematic, labels: [...schematic.labels, directive] },
    directive,
    message: `Placed ${netClass} directive.`,
  };
}
