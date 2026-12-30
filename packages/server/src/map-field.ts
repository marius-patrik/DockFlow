import type { ProjectField } from '@dockflow/client/lib/github-projects';
import type { RawField } from './github-projects-graphql';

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
