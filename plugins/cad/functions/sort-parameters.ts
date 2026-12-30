import type { CadParameter } from '../cad-types';

/** Favourites first, then the chosen order; query filters name/comment. */
export function sortParameters(
  parameters: CadParameter[],
  query = '',
  sortBy: 'name' | 'value' | 'unit' = 'name',
): CadParameter[] {
  const needle = query.trim().toLowerCase();
  return parameters
    .filter(
      (parameter) =>
        !needle ||
        parameter.name.toLowerCase().includes(needle) ||
        (parameter.comment ?? '').toLowerCase().includes(needle),
    )
    .sort((a, b) => {
      if (!!a.favourite !== !!b.favourite) return a.favourite ? -1 : 1;
      if (sortBy === 'value') return a.value - b.value;
      if (sortBy === 'unit') return (a.unit ?? 'mm').localeCompare(b.unit ?? 'mm');
      return a.name.localeCompare(b.name);
    });
}
