import type { ProjectSummary } from '@dockflow/client/lib/github-projects';
import type { RawSummary } from './github-projects-graphql';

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
