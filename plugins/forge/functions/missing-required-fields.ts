import type { GitHubTemplate } from '@dockflow/lib/github-thread-discovery';

/** Required form fields still empty — the create dialog blocks on these. */
export function missingRequiredFields(
  template: GitHubTemplate,
  values: Record<string, string | string[]>,
): string[] {
  return template.fields
    .filter((field) => field.required && field.type !== 'markdown')
    .filter((field) => {
      const value = values[field.id];
      return Array.isArray(value) ? value.length === 0 : !(value ?? '').trim();
    })
    .map((field) => field.label);
}
