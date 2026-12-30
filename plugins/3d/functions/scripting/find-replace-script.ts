export function findReplaceScript(
  source: string,
  find: string,
  replace: string,
): { source: string; count: number } {
  if (!find) return { source, count: 0 };
  const parts = source.split(find);
  return { source: parts.join(replace), count: parts.length - 1 };
}
