import type {
  ProjectField,
  ProjectFieldValue,
  ProjectItem,
  ProjectSummary,
} from '@dockflow/plugin-forge/functions/github-projects';

/**
 * ProjectV2 GraphQL fragments + union normalisation (parity slice 11).
 * Kept apart from the procedures so neither file grows into a god file.
 */

export const PROJECT_FIELD_FRAGMENT = `
  fragment ProjectFieldParts on ProjectV2FieldConfiguration {
    ... on ProjectV2FieldCommon { id name dataType }
    ... on ProjectV2SingleSelectField {
      options { id name color description }
    }
    ... on ProjectV2IterationField {
      configuration {
        duration
        startDate
        iterations { id title startDate duration }
      }
    }
  }`;

export const PROJECT_SUMMARY_FRAGMENT = `
  fragment ProjectSummaryParts on ProjectV2 {
    id number title shortDescription closed public template url updatedAt
    owner {
      __typename
      ... on User { login }
      ... on Organization { login }
    }
    items { totalCount }
  }`;

export interface RawField {
  id?: string | undefined;
  name?: string | undefined;
  dataType?: string;
  options?:
    | Array<{ id: string; name: string; color: string; description: string | null }>
    | undefined;
  configuration?: {
    duration: number;
    startDate: string;
    iterations: Array<{ id: string; title: string; startDate: string; duration: number }>;
  };
}

export function mapField(raw: RawField): ProjectField {
  return {
    id: raw.id ?? '',
    name: raw.name ?? '',
    dataType: raw.dataType ?? 'TEXT',
    options: (raw.options ?? []).map((option) => ({
      id: option.id,
      name: option.name,
      color: option.color,
      description: option.description ?? '',
    })),
    iterations: raw.configuration?.iterations ?? [],
  };
}

export interface RawSummary {
  id: string;
  number: number;
  title: string;
  shortDescription: string | null;
  closed: boolean;
  public: boolean;
  template: boolean;
  url: string;
  updatedAt: string;
  owner: { __typename: string; login?: string };
  items: { totalCount: number };
}

export function mapSummary(raw: RawSummary): ProjectSummary {
  return {
    id: raw.id,
    number: raw.number,
    title: raw.title,
    shortDescription: raw.shortDescription ?? '',
    closed: raw.closed,
    public: raw.public,
    template: raw.template,
    url: raw.url,
    ownerLogin: raw.owner.login ?? '',
    ownerType: raw.owner.__typename,
    updatedAt: raw.updatedAt,
    itemCount: raw.items.totalCount,
  };
}

export interface RawFieldValue {
  __typename: string;
  field?: RawField;
  text?: string | null | undefined;
  number?: number | null | undefined;
  date?: string | null | undefined;
  name?: string | undefined;
  optionId?: string;
  title?: string;
  iterationId?: string;
  labels?: { nodes: Array<{ name: string; color: string } | null> } | undefined;
  users?: { nodes: Array<{ login: string; avatarUrl: string } | null> };
  milestone?: { title: string } | null | undefined;
  repository?: { nameWithOwner: string } | null;
  pullRequests?: { nodes: Array<{ number: number; title: string } | null> };
}

export function mapFieldValue(raw: RawFieldValue): ProjectFieldValue {
  const field = raw.field ? mapField(raw.field) : null;
  const display =
    raw.text ??
    (raw.number != null ? String(raw.number) : null) ??
    raw.date ??
    raw.name ??
    raw.title ??
    raw.labels?.nodes
      .filter(Boolean)
      .map((label) => label?.name)
      .join(', ') ??
    raw.users?.nodes
      .filter(Boolean)
      .map((user) => user?.login)
      .join(', ') ??
    raw.milestone?.title ??
    raw.repository?.nameWithOwner ??
    raw.pullRequests?.nodes
      .filter(Boolean)
      .map((pull) => `#${pull?.number}`)
      .join(', ') ??
    '';
  return {
    fieldId: field?.id ?? '',
    fieldName: field?.name ?? '',
    dataType: field?.dataType ?? 'TEXT',
    display,
    text: raw.text ?? null,
    number: raw.number ?? null,
    date: raw.date ?? null,
    optionId: raw.optionId ?? null,
    iterationId: raw.iterationId ?? null,
  };
}

export interface RawContent {
  __typename: string;
  id?: string | undefined;
  title?: string;
  body?: string | null | undefined;
  number?: number | undefined;
  state?: string | undefined;
  url?: string;
  repository?: { nameWithOwner: string };
  assignees?: { nodes: Array<{ login: string; avatarUrl: string } | null> } | undefined;
  labels?: { nodes: Array<{ name: string; color: string } | null> } | undefined;
}

export interface RawItem {
  id: string;
  type: string;
  isArchived: boolean;
  content: RawContent | null;
  fieldValues: { nodes: Array<RawFieldValue | null> };
}

export function mapItem(raw: RawItem): ProjectItem {
  const content = raw.content;
  const kind =
    content?.__typename === 'Issue'
      ? 'issue'
      : content?.__typename === 'PullRequest'
        ? 'pull'
        : content?.__typename === 'DraftIssue'
          ? 'draft'
          : 'redacted';
  return {
    id: raw.id,
    type: raw.type,
    isArchived: raw.isArchived,
    content: {
      kind,
      contentId: content?.id ?? null,
      title: content?.title ?? '(redacted item)',
      body: content?.body ?? '',
      number: content?.number ?? null,
      state: (content?.state ?? '').toLowerCase(),
      repo: content?.repository?.nameWithOwner ?? null,
      url: content?.url ?? '',
      assignees: (content?.assignees?.nodes ?? []).filter(
        (user): user is { login: string; avatarUrl: string } => Boolean(user),
      ),
      labels: (content?.labels?.nodes ?? []).filter(
        (label): label is { name: string; color: string } => Boolean(label),
      ),
    },
    fieldValues: raw.fieldValues.nodes
      .filter((value): value is RawFieldValue => Boolean(value?.field?.id))
      .map(mapFieldValue),
  };
}
