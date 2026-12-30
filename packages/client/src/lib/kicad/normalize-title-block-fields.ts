import type { TitleBlockFields } from './schematic-graphics';

export function normalizeTitleBlockFields(
  input: Partial<TitleBlockFields> | undefined,
): TitleBlockFields {
  const clean = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 200) : '');
  return {
    title: clean(input?.title),
    date: clean(input?.date),
    revision: clean(input?.revision),
    company: clean(input?.company),
    comments: Array.isArray(input?.comments)
      ? input.comments.slice(0, 9).map((comment) => clean(comment))
      : [],
  };
}
