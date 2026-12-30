import type { RadioSearchFilters } from './music-radio';

/** Radio Browser advanced-search query (hidebroken + click order). */
export function radioBrowserSearchParams(filters: RadioSearchFilters): URLSearchParams {
  const params = new URLSearchParams({
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    limit: String(Math.min(Math.max(filters.limit ?? 40, 1), 100)),
  });
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.country?.trim()) params.set('country', filters.country.trim());
  if (filters.tag?.trim()) params.set('tag', filters.tag.trim());
  if (filters.language?.trim()) params.set('language', filters.language.trim());
  return params;
}
