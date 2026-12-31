import { CUSTOM_RULE_CONSTRAINTS, type CustomRule } from './custom-rules-types';
import { formatMm } from './format-mm';

export function serializeCustomRules(rules: CustomRule[]): string {
  const lines = ['(version 1)'];
  for (const rule of rules) {
    lines.push(`(rule "${rule.name.replace(/"/g, '\\"')}"`);
    lines.push(`  (condition "${rule.condition.replace(/"/g, '\\"')}")`);
    if (rule.layers && rule.layers.length > 0)
      lines.push(`  (layer ${rule.layers.map((layer) => `"${layer}"`).join(' ')})`);
    if (rule.severity) lines.push(`  (severity ${rule.severity})`);
    for (const constraint of rule.constraints) {
      if (constraint.value !== undefined) {
        lines.push(`  (constraint ${constraint.kind} ${constraint.value})`);
        continue;
      }
      const bounds = (['min', 'opt', 'max'] as const)
        .filter((bound) => constraint[bound] !== undefined)
        .map(
          (bound) =>
            `(${bound} ${CUSTOM_RULE_CONSTRAINTS.find((entry) => entry.kind === constraint.kind)?.shape === 'count' ? constraint[bound] : formatMm(constraint[bound] as number)})`,
        )
        .join(' ');
      lines.push(`  (constraint ${constraint.kind} ${bounds})`);
    }
    lines[lines.length - 1] += ')';
  }
  return `${lines.join('\n')}\n`;
}
