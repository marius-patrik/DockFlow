import type { CatalogueFilters, CatalogueItem } from './library-manager';
import { fold } from './library-manager-fold';
import { parseEngineeringValue } from './parse-engineering-value';

function fieldMatches(value: string, filter: string): boolean {
  const range = filter.match(/^(.+?)\.\.(.+)$/);
  if (range) {
    const actual = parseEngineeringValue(value);
    const low = parseEngineeringValue(range[1] ?? '');
    const high = parseEngineeringValue(range[2] ?? '');
    return actual !== null && low !== null && high !== null && actual >= low && actual <= high;
  }
  const compare = filter.match(/^(>=|<=|>|<)\s*(.+)$/);
  if (compare) {
    const actual = parseEngineeringValue(value);
    const bound = parseEngineeringValue(compare[2] ?? '');
    if (actual === null || bound === null) return false;
    if (compare[1] === '>=') return actual >= bound;
    if (compare[1] === '<=') return actual <= bound;
    if (compare[1] === '>') return actual > bound;
    return actual < bound;
  }
  return fold(value).includes(fold(filter));
}

export function searchCatalogue(
  items: CatalogueItem[],
  query: string,
  filters: CatalogueFilters = {},
): CatalogueItem[] {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  const scored: Array<{ item: CatalogueItem; score: number }> = [];
  for (const item of items) {
    if (filters.kind && item.kind !== filters.kind) continue;
    if (filters.library && item.library !== filters.library) continue;
    if (filters.hasDatasheet && !item.datasheet) continue;
    if (filters.hasModel3d && !item.model3d) continue;
    if (filters.favouritesOnly && !item.favourite) continue;
    let fieldsOk = true;
    for (const [field, filter] of Object.entries(filters.fields ?? {})) {
      const value =
        item.fields[field] ??
        Object.entries(item.fields).find(([name]) => fold(name) === fold(field))?.[1] ??
        '';
      if (!fieldMatches(value, filter)) fieldsOk = false;
    }
    if (!fieldsOk) continue;
    const haystack = fold(
      [
        item.libId,
        item.name,
        item.description,
        item.keywords,
        item.footprint,
        ...Object.entries(item.fields).map(([name, value]) => `${name} ${value}`),
      ].join(' '),
    );
    if (!tokens.every((token) => haystack.includes(token))) continue;
    let score = 0;
    const name = fold(item.name);
    for (const token of tokens) {
      if (name === token) score += 100;
      else if (name.startsWith(token)) score += 50;
      else if (name.includes(token)) score += 25;
      else score += 5;
    }
    if (item.favourite) score += 10;
    if (item.recentAt) score += 3;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.item.libId.localeCompare(b.item.libId))
    .map((entry) => entry.item);
}
