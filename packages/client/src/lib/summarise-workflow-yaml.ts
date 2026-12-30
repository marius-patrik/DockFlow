import type { WorkflowSummary } from '@dockflow/lib/github-actions';

const unquote = (value: string): string => {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  )
    return trimmed.slice(1, -1);
  return trimmed;
};

/**
 * Name, trigger events and job ids from workflow YAML (top-level keys
 * plus the `on:` block; indentation subset, comments ignored).
 */
export function summariseWorkflowYaml(yaml: string): WorkflowSummary {
  const lines = yaml.split(/\r?\n/);
  let name: string | null = null;
  const triggers: string[] = [];
  const jobs: string[] = [];
  let section: 'on' | 'jobs' | null = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();
    if (indent === 0) {
      const match = trimmed.match(/^'?([A-Za-z_-]+)'?:\s*(.*)$/);
      section = null;
      if (!match) continue;
      const [, key, rest = ''] = match;
      if (key === 'name' && rest) name = unquote(rest);
      if (key === 'on') {
        section = 'on';
        const inline = rest.replace(/^\[|\]$/g, '');
        for (const event of inline.split(',')) {
          const value = unquote(event).trim();
          if (value && !value.startsWith('{')) triggers.push(value);
        }
      }
      if (key === 'jobs') section = 'jobs';
      continue;
    }
    if (indent === 2 && section) {
      const match = trimmed.match(/^'?([A-Za-z0-9_-]+)'?:/);
      if (!match) continue;
      if (section === 'on' && !triggers.includes(match[1] ?? '')) triggers.push(match[1] ?? '');
      if (section === 'jobs' && !jobs.includes(match[1] ?? '')) jobs.push(match[1] ?? '');
    }
  }
  return { name, triggers, jobs };
}
