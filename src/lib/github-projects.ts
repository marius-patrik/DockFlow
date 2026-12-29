/**
 * GitHub Projects (ProjectV2) pure logic (parity slice 11,
 * .agents/notes/requirements/github.md §13; contract .agents/notes/plans/github-client.md).
 * The server normalises GraphQL field/item unions into these shapes;
 * board columns, roadmap buckets, filtering and progress are computed
 * here so they are unit-tested without credentials.
 */

export interface ProjectFieldOption {
  id: string;
  name: string;
  color: string;
  description: string;
}

export interface ProjectIteration {
  id: string;
  title: string;
  startDate: string;
  duration: number;
}

export interface ProjectField {
  id: string;
  name: string;
  /** TEXT | NUMBER | DATE | SINGLE_SELECT | ITERATION | TITLE | ASSIGNEES | LABELS | MILESTONE | REPOSITORY | … */
  dataType: string;
  options: ProjectFieldOption[];
  iterations: ProjectIteration[];
}

export interface ProjectFieldValue {
  fieldId: string;
  fieldName: string;
  dataType: string;
  /** Display text for table/board cells ('' when unset). */
  display: string;
  text: string | null;
  number: number | null;
  date: string | null;
  optionId: string | null;
  iterationId: string | null;
}

export interface ProjectItemContent {
  kind: 'issue' | 'pull' | 'draft' | 'redacted';
  /** Node id of the issue/PR/draft (null for redacted items). */
  contentId: string | null;
  title: string;
  body: string;
  number: number | null;
  state: string;
  repo: string | null;
  url: string;
  assignees: Array<{ login: string; avatarUrl: string }>;
  labels: Array<{ name: string; color: string }>;
}

export interface ProjectItem {
  id: string;
  type: string;
  isArchived: boolean;
  content: ProjectItemContent;
  fieldValues: ProjectFieldValue[];
}

export interface ProjectSummary {
  id: string;
  number: number;
  title: string;
  shortDescription: string;
  closed: boolean;
  public: boolean;
  template: boolean;
  url: string;
  ownerLogin: string;
  ownerType: string;
  updatedAt: string;
  itemCount: number;
}

const OPTION_COLORS = [
  'GRAY',
  'BLUE',
  'GREEN',
  'YELLOW',
  'ORANGE',
  'RED',
  'PINK',
  'PURPLE',
] as const;

/**
 * Parse the field-editor textarea: one option per line, optionally
 * `Name | description`. Blank lines and duplicate names drop out;
 * colours cycle through GitHub's option palette.
 */
export type ProjectOptionColor = (typeof OPTION_COLORS)[number];

export function parseSingleSelectOptions(
  text: string,
): Array<{ name: string; description: string; color: ProjectOptionColor }> {
  const seen = new Set<string>();
  const options: Array<{ name: string; description: string; color: ProjectOptionColor }> = [];
  for (const line of text.split('\n')) {
    const [rawName = '', ...rest] = line.split('|');
    const name = rawName.trim().slice(0, 100);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    options.push({
      name,
      description: rest.join('|').trim().slice(0, 255),
      color: OPTION_COLORS[options.length % OPTION_COLORS.length] ?? 'GRAY',
    });
    if (options.length >= 50) break;
  }
  return options;
}

export function fieldValueOf(item: ProjectItem, fieldId: string): ProjectFieldValue | null {
  return item.fieldValues.find((value) => value.fieldId === fieldId) ?? null;
}

export interface ProjectColumn {
  key: string;
  label: string;
  color: string;
  items: ProjectItem[];
}

/**
 * Board columns for a single-select field (Status by default): one
 * column per option in field order, plus a trailing "No value" column
 * when any item is unset. Without a field, one column holds everything.
 */
export function groupItemsBySingleSelect(
  items: ProjectItem[],
  field: ProjectField | null,
): ProjectColumn[] {
  if (field?.dataType !== 'SINGLE_SELECT') {
    return [{ key: 'all', label: 'Items', color: 'GRAY', items: [...items] }];
  }
  const columns: ProjectColumn[] = field.options.map((option) => ({
    key: option.id,
    label: option.name,
    color: option.color,
    items: [],
  }));
  const byOption = new Map(columns.map((column) => [column.key, column]));
  const unset: ProjectItem[] = [];
  for (const item of items) {
    const optionId = fieldValueOf(item, field.id)?.optionId;
    const column = optionId ? byOption.get(optionId) : undefined;
    if (column) column.items.push(item);
    else unset.push(item);
  }
  if (unset.length) columns.push({ key: '', label: 'No value', color: 'GRAY', items: unset });
  return columns;
}

/**
 * Roadmap buckets: by iteration title when an iteration field is given,
 * else by month (`YYYY-MM`) of a date field. Undated items land last.
 */
export function roadmapBuckets(items: ProjectItem[], field: ProjectField | null): ProjectColumn[] {
  if (!field) return [{ key: 'all', label: 'Items', color: 'GRAY', items: [...items] }];
  const buckets = new Map<string, ProjectColumn>();
  const undated: ProjectItem[] = [];
  const bucketFor = (key: string, label: string) => {
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, label, color: 'GRAY', items: [] };
      buckets.set(key, bucket);
    }
    return bucket;
  };
  for (const item of items) {
    const value = fieldValueOf(item, field.id);
    if (field.dataType === 'ITERATION' && value?.iterationId) {
      const iteration = field.iterations.find((entry) => entry.id === value.iterationId);
      bucketFor(value.iterationId, iteration?.title ?? value.display).items.push(item);
    } else if (value?.date) {
      const month = value.date.slice(0, 7);
      bucketFor(month, month).items.push(item);
    } else if (value?.display) {
      bucketFor(value.display, value.display).items.push(item);
    } else {
      undated.push(item);
    }
  }
  const ordered =
    field.dataType === 'ITERATION'
      ? field.iterations
          .map((iteration) => buckets.get(iteration.id))
          .filter((bucket): bucket is ProjectColumn => Boolean(bucket))
          .concat(
            [...buckets.values()].filter(
              (bucket) => !field.iterations.some((iteration) => iteration.id === bucket.key),
            ),
          )
      : [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  if (undated.length) ordered.push({ key: '', label: 'No date', color: 'GRAY', items: undated });
  return ordered;
}

/** Diacritics-insensitive multi-word filter over title/repo/state/values. */
export function filterProjectItems(items: ProjectItem[], query: string): ProjectItem[] {
  const terms = query
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!terms.length) return [...items];
  return items.filter((item) => {
    const haystack = [
      item.content.title,
      item.content.repo ?? '',
      item.content.state,
      item.content.kind,
      ...item.fieldValues.map((value) => value.display),
      ...item.content.labels.map((label) => label.name),
      ...item.content.assignees.map((assignee) => assignee.login),
    ]
      .join(' ')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * Completion progress: an item counts done when its Status option reads
 * Done/Closed/Complete, or its issue/PR is closed/merged.
 */
export function projectProgress(
  items: ProjectItem[],
  statusField: ProjectField | null,
): { done: number; total: number; percent: number } {
  const total = items.length;
  const done = items.filter((item) => {
    if (['closed', 'merged'].includes(item.content.state.toLowerCase())) return true;
    if (!statusField) return false;
    const display = fieldValueOf(item, statusField.id)?.display.toLowerCase() ?? '';
    return ['done', 'closed', 'complete', 'completed'].includes(display);
  }).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** The field a board groups by: Status when present, else first single-select. */
export function boardGroupField(fields: ProjectField[]): ProjectField | null {
  return (
    fields.find((field) => field.dataType === 'SINGLE_SELECT' && field.name === 'Status') ??
    fields.find((field) => field.dataType === 'SINGLE_SELECT') ??
    null
  );
}

/** The field a roadmap buckets by: first iteration, else first date field. */
export function roadmapField(fields: ProjectField[]): ProjectField | null {
  return (
    fields.find((field) => field.dataType === 'ITERATION') ??
    fields.find((field) => field.dataType === 'DATE') ??
    null
  );
}
