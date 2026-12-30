/** Starter Dependabot config for one ecosystem. */
export function defaultDependabotConfig(ecosystem = 'github-actions'): string {
  return [
    'version: 2',
    'updates:',
    `  - package-ecosystem: "${ecosystem}"`,
    '    directory: "/"',
    '    schedule:',
    '      interval: "weekly"',
    '',
  ].join('\n');
}
