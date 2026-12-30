import type { ProjectItem } from '@dockflow/client/lib/github-projects';
import type { RawFieldValue, RawItem } from './github-projects-graphql';
import { mapFieldValue } from './map-field-value';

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
