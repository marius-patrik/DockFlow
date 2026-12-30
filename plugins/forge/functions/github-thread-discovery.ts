export type ThreadKind = 'issue' | 'pull';

export interface ThreadFilters {
  kind: ThreadKind;
  owner: string;
  repo: string;
  state: 'open' | 'closed' | 'all';
  /** Raw search-syntax text from the filter box (qualifiers welcome). */
  query?: string | undefined;
  label?: string | undefined;
  assignee?: string | undefined;
  author?: string | undefined;
  mentioned?: string | undefined;
  milestone?: string | undefined;
  /** Pull requests only. */
  reviewer?: string | undefined;
  draft?: boolean | undefined;
  merged?: boolean | undefined;
}

export interface TemplateField {
  id: string;
  type: 'input' | 'textarea' | 'dropdown' | 'checkboxes' | 'markdown';
  label: string;
  description: string;
  placeholder: string;
  required: boolean;
  options: string[];
  multiple: boolean;
}

export interface GitHubTemplate {
  /** Repository path the template came from. */
  path: string;
  name: string;
  description: string;
  title: string;
  labels: string[];
  assignees: string[];
  /** Markdown body (markdown templates / PR templates); '' for forms. */
  body: string;
  /** Issue-form fields; empty for markdown templates. */
  fields: TemplateField[];
  form: boolean;
}

export interface TemplateConfig {
  blankIssuesEnabled: boolean;
  contactLinks: Array<{ name: string; url: string; about: string }>;
}

export const FIELD_TYPES = new Set(['input', 'textarea', 'dropdown', 'checkboxes', 'markdown']);
export { missingRequiredFields } from '../../../packages/lib/src/github-thread-discovery';
export { renderIssueFormBody } from '../../../packages/lib/src/github-thread-discovery';
export { hasThreadFilters } from '../../../packages/lib/src/github-thread-discovery';
