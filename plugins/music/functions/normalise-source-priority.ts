/** Ordered source priority: known sources only, deduped, missing appended. */
export function normaliseSourcePriority<T extends string>(
  value: unknown,
  known: readonly T[],
): T[] {
  const wanted = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,\s]+/)
      : [];
  const out: T[] = [];
  for (const item of wanted) {
    const id = String(item).trim().toLowerCase() as T;
    if (known.includes(id) && !out.includes(id)) out.push(id);
  }
  for (const id of known) if (!out.includes(id)) out.push(id);
  return out;
}
