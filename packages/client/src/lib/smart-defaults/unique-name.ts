/**
 * First free variant of `base` against `taken` (.agents/requirements/ux-phase33.md):
 * `base`, then `base-2`, `base-3`, … Comparison is case-insensitive so
 * a suggestion never collides on case-insensitive filesystems either,
 * and taken numbered variants are skipped, never reused.
 */
export function uniqueName(
  base: string,
  taken: Iterable<string>,
  separator: '-' | '_' = '-',
): string {
  const used = new Set<string>();
  for (const name of taken ?? []) {
    if (typeof name === 'string') used.add(name.toLowerCase());
  }
  if (!used.has(base.toLowerCase())) return base;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}${separator}${suffix}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}
