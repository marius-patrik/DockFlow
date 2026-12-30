import { DIMENSION, DRU_CONSTRAINT_TYPES, type DruFile, type DruValidation } from './library-files';

export function validateDesignRules(file: DruFile): DruValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const names = new Set<string>();
  for (const rule of file.rules) {
    if (!rule.name.trim()) errors.push('Rule with empty name');
    if (names.has(rule.name)) errors.push(`Duplicate rule name "${rule.name}"`);
    names.add(rule.name);
    if (!rule.constraints.length) warnings.push(`Rule "${rule.name}" has no constraints`);
    for (const constraint of rule.constraints) {
      if (!(DRU_CONSTRAINT_TYPES as readonly string[]).includes(constraint.type)) {
        errors.push(`Rule "${rule.name}": unknown constraint type "${constraint.type}"`);
      }
      for (const bound of ['min', 'opt', 'max'] as const) {
        const value = constraint[bound];
        if (value && !DIMENSION.test(value)) {
          errors.push(
            `Rule "${rule.name}": ${constraint.type} ${bound} "${value}" is not a dimension`,
          );
        }
      }
      const toMm = (value?: string) => {
        if (!value) return undefined;
        const match = /^(-?[\d.]+)(mm|mil|in|um|nm)?$/.exec(value);
        if (!match) return undefined;
        const n = Number(match[1]);
        return match[2] === 'mil'
          ? n * 0.0254
          : match[2] === 'in'
            ? n * 25.4
            : match[2] === 'um'
              ? n / 1000
              : match[2] === 'nm'
                ? n / 1e6
                : n;
      };
      const min = toMm(constraint.min);
      const max = toMm(constraint.max);
      if (min !== undefined && max !== undefined && min > max) {
        errors.push(`Rule "${rule.name}": ${constraint.type} min exceeds max`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}
