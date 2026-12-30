import type { GitHubTemplate } from '@dockflow/lib/github-thread-discovery';

/**
 * Render filled issue-form values into the markdown body GitHub
 * produces: `### Label` sections, `_No response_` for empty optional
 * fields, checkbox lists for checkboxes fields.
 */
export function renderIssueFormBody(
  template: GitHubTemplate,
  values: Record<string, string | string[]>,
): string {
  const sections: string[] = [];
  for (const field of template.fields) {
    if (field.type === 'markdown') {
      if (field.label) sections.push(field.label);
      continue;
    }
    const value = values[field.id];
    let rendered: string;
    if (field.type === 'checkboxes') {
      const checked = new Set(Array.isArray(value) ? value : value ? [value] : []);
      rendered = field.options
        .map((option) => `- [${checked.has(option) ? 'x' : ' '}] ${option}`)
        .join('\n');
    } else if (Array.isArray(value)) {
      rendered = value.join(', ');
    } else {
      rendered = (value ?? '').trim();
    }
    sections.push(`### ${field.label}\n\n${rendered || '_No response_'}`);
  }
  return sections.join('\n\n');
}
