/**
 * Pure logic for GitHub issue/PR filtering + templates (parity slice 14,
 * .agents/notes/requirements/github.md §5/§6; contract .agents/notes/plans/github-client.md).
 * Structured filters compile to GitHub search syntax (the same syntax
 * the filter box accepts raw), and repository template files — issue
 * forms (YAML), markdown issue templates (frontmatter) and pull
 * request templates — parse into one shape the create dialog renders.
 * No YAML dependency: the subset GitHub documents for issue forms is
 * parsed line-wise, unknown keys are ignored, never guessed.
 */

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

function qualifier(name: string, value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return /\s/.test(trimmed) ? `${name}:"${trimmed.replaceAll('"', '')}"` : `${name}:${trimmed}`;
}

/** Compile structured filters + raw syntax into one search query. */
export function buildThreadSearchQuery(filters: ThreadFilters): string {
  const parts = [
    `repo:${filters.owner}/${filters.repo}`,
    filters.kind === 'issue' ? 'is:issue' : 'is:pr',
  ];
  if (filters.state !== 'all') parts.push(`is:${filters.state}`);
  for (const part of [
    qualifier('label', filters.label),
    qualifier('assignee', filters.assignee),
    qualifier('author', filters.author),
    qualifier('mentions', filters.mentioned),
    qualifier('milestone', filters.milestone),
    filters.kind === 'pull' ? qualifier('review-requested', filters.reviewer) : null,
  ]) {
    if (part) parts.push(part);
  }
  if (filters.kind === 'pull' && filters.draft !== undefined) {
    parts.push(`draft:${filters.draft}`);
  }
  if (filters.kind === 'pull' && filters.merged !== undefined) {
    parts.push(filters.merged ? 'is:merged' : 'is:unmerged');
  }
  const raw = filters.query?.trim();
  if (raw) parts.push(raw);
  return parts.join(' ');
}

/** True when any filter beyond state is set (search API vs list API). */
export function hasThreadFilters(
  filters: Omit<ThreadFilters, 'kind' | 'owner' | 'repo' | 'state'>,
): boolean {
  return Boolean(
    filters.query?.trim() ||
      filters.label?.trim() ||
      filters.assignee?.trim() ||
      filters.author?.trim() ||
      filters.mentioned?.trim() ||
      filters.milestone?.trim() ||
      filters.reviewer?.trim() ||
      filters.draft !== undefined ||
      filters.merged !== undefined,
  );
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

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function splitList(value: string): string[] {
  return value
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((item) => unquote(item))
    .filter(Boolean);
}

/** Parse `key: value` frontmatter lines of a markdown template. */
export function parseMarkdownTemplate(path: string, text: string): GitHubTemplate {
  const fallbackName =
    path
      .split('/')
      .pop()
      ?.replace(/\.(md|markdown)$/i, '') ?? path;
  let body = text;
  const meta = new Map<string, string>();
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (frontmatter) {
    body = text.slice(frontmatter[0].length);
    for (const line of (frontmatter[1] ?? '').split(/\r?\n/)) {
      const match = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
      if (match?.[1]) meta.set(match[1].toLowerCase(), unquote(match[2] ?? ''));
    }
  }
  return {
    path,
    name: meta.get('name') || fallbackName,
    description: meta.get('about') || meta.get('description') || '',
    title: meta.get('title') ?? '',
    labels: splitList(meta.get('labels') ?? ''),
    assignees: splitList(meta.get('assignees') ?? ''),
    body: body.trim(),
    fields: [],
    form: false,
  };
}

const FIELD_TYPES = new Set(['input', 'textarea', 'dropdown', 'checkboxes', 'markdown']);

/**
 * Parse a GitHub issue form (YAML subset): top-level name/description/
 * title/labels/assignees plus body items with type/id/attributes
 * (label/description/placeholder/options) and validations.required.
 * Block scalars (`|`, `>`) collect indented lines for markdown values.
 */
export function parseIssueForm(path: string, text: string): GitHubTemplate {
  const fallbackName =
    path
      .split('/')
      .pop()
      ?.replace(/\.(yml|yaml)$/i, '') ?? path;
  const template: GitHubTemplate = {
    path,
    name: fallbackName,
    description: '',
    title: '',
    labels: [],
    assignees: [],
    body: '',
    fields: [],
    form: true,
  };
  let field: TemplateField | null = null;
  let section: 'top' | 'body' | 'attributes' | 'options' | 'validations' = 'top';
  let topList: 'labels' | 'assignees' | null = null;
  let blockIndent = -1;
  let blockTarget: ((value: string) => void) | null = null;
  let blockLines: string[] = [];

  const flushBlock = () => {
    if (blockTarget) blockTarget(blockLines.join('\n').trim());
    blockTarget = null;
    blockLines = [];
    blockIndent = -1;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();
    if (blockTarget) {
      if (line && indent <= blockIndent) flushBlock();
      else {
        blockLines.push(rawLine.slice(blockIndent + 2));
        continue;
      }
    }
    if (!line || line.startsWith('#')) continue;

    const item = line.match(/^-\s+type:\s*(\S+)\s*$/);
    if (indent <= 2 && item) {
      const type = (item[1] ?? '').toLowerCase();
      field = {
        id: '',
        type: FIELD_TYPES.has(type) ? (type as TemplateField['type']) : 'textarea',
        label: '',
        description: '',
        placeholder: '',
        required: false,
        options: [],
        multiple: false,
      };
      template.fields.push(field);
      section = 'body';
      continue;
    }
    if (indent === 0) {
      section = 'top';
      field = null;
      if (line === 'body:') {
        section = 'body';
        continue;
      }
    }
    const pair = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    const optionItem = line.match(/^-\s+(?:label:\s*)?(.*)$/);

    if (section === 'options' && field && optionItem && indent >= 6) {
      const value = unquote(optionItem[1] ?? '');
      if (value) field.options.push(value);
      continue;
    }
    if (section === 'top' && topList && optionItem && indent >= 2) {
      const value = unquote(optionItem[1] ?? '');
      if (value) template[topList].push(value);
      continue;
    }
    if (!pair?.[1]) continue;
    const key = pair[1].toLowerCase();
    const value = pair[2] ?? '';

    if (section === 'top' || !field) {
      topList = (key === 'labels' || key === 'assignees') && !value.trim() ? key : null;
      if (key === 'name') template.name = unquote(value) || template.name;
      else if (key === 'description') template.description = unquote(value);
      else if (key === 'title') template.title = unquote(value);
      else if (key === 'labels') template.labels = splitList(value);
      else if (key === 'assignees') template.assignees = splitList(value);
      continue;
    }
    if (key === 'attributes') section = 'attributes';
    else if (key === 'validations') section = 'validations';
    else if (key === 'options') {
      section = 'options';
      if (value.trim()) field.options.push(...splitList(value));
    } else if (key === 'id' && section === 'body') field.id = unquote(value);
    else if (key === 'required' && section === 'validations') {
      field.required = value.trim().toLowerCase() === 'true';
    } else if (key === 'multiple') field.multiple = value.trim().toLowerCase() === 'true';
    else if (['label', 'description', 'placeholder', 'value'].includes(key)) {
      const currentField = field;
      const assign = (textValue: string) => {
        if (key === 'label') currentField.label = textValue;
        else if (key === 'description') currentField.description = textValue;
        else if (key === 'placeholder') currentField.placeholder = textValue;
        else if (currentField.type === 'markdown') currentField.label = textValue;
        else currentField.placeholder = textValue;
      };
      if (value.trim() === '|' || value.trim() === '>') {
        blockIndent = indent;
        blockTarget = assign;
        blockLines = [];
      } else assign(unquote(value));
      if (section === 'options') section = 'attributes';
    }
  }
  flushBlock();
  for (const [index, entry] of template.fields.entries()) {
    if (!entry.id) entry.id = `field-${index + 1}`;
    if (!entry.label && entry.type !== 'markdown') entry.label = entry.id;
  }
  return template;
}

/** Parse `.github/ISSUE_TEMPLATE/config.yml` (blank issues + contact links). */
export function parseTemplateConfig(text: string): TemplateConfig {
  const config: TemplateConfig = { blankIssuesEnabled: true, contactLinks: [] };
  let link: { name: string; url: string; about: string } | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const blank = line.match(/^blank_issues_enabled:\s*(true|false)\s*$/i);
    if (blank) config.blankIssuesEnabled = blank[1]?.toLowerCase() === 'true';
    const name = line.match(/^-\s+name:\s*(.*)$/);
    if (name) {
      link = { name: unquote(name[1] ?? ''), url: '', about: '' };
      config.contactLinks.push(link);
      continue;
    }
    if (!link) continue;
    const url = line.match(/^url:\s*(.*)$/);
    const about = line.match(/^about:\s*(.*)$/);
    if (url) link.url = unquote(url[1] ?? '');
    if (about) link.about = unquote(about[1] ?? '');
  }
  config.contactLinks = config.contactLinks.filter((entry) => entry.name && entry.url);
  return config;
}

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
