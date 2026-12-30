import type { ProjectFieldValue } from '@dockflow/client/lib/github-projects';
import type { RawFieldValue } from './github-projects-graphql';
import { mapField } from './map-field';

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
