import type { DruFile } from './library-files';

export function serializeDesignRules(file: DruFile): string {
  const lines = [`(version ${file.version})`, ''];
  for (const rule of file.rules) {
    lines.push(`(rule ${JSON.stringify(rule.name)}`);
    if (rule.condition) lines.push(`\t(condition ${JSON.stringify(rule.condition)})`);
    if (rule.severity) lines.push(`\t(severity ${rule.severity})`);
    for (const constraint of rule.constraints) {
      const bounds = (['min', 'opt', 'max'] as const)
        .filter((bound) => constraint[bound])
        .map((bound) => `(${bound} ${constraint[bound]})`)
        .join(' ');
      lines.push(
        `\t(constraint ${constraint.type}${bounds ? ` ${bounds}` : ''}${constraint.value ? ` ${constraint.value}` : ''})`,
      );
    }
    lines.push(')', '');
  }
  return lines.join('\n');
}
