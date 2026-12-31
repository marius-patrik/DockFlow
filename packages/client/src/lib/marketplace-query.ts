import { MARKETPLACE_CATEGORIES } from '@dockflow/lib/github-discovery';

export function marketplaceQuery(category: string, search: string | undefined): string {
  const base =
    MARKETPLACE_CATEGORIES.find((entry) => entry.id === category)?.query ?? 'topic:github-action';
  const term = search?.trim().replace(/\s+/g, ' ');
  return term ? `${base} ${term} in:name,description` : base;
}
