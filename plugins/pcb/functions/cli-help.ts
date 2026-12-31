import { CLI_COMMANDS } from './scripting';

export function cliHelp(topic?: string): string {
  const lines = ['Dockflow KiCad CLI (kicad-cli compatible subset)', ''];
  for (const spec of CLI_COMMANDS) {
    if (topic && !spec.path.startsWith(topic)) continue;
    lines.push(`  ${spec.usage}`, `      ${spec.description}`);
  }
  lines.push('', 'Exit codes: 0 success, 1 check violations, 2 usage error.');
  return lines.join('\n');
}
