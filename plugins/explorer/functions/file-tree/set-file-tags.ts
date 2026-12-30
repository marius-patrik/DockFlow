/**
 * Set one path's tags from free text (comma-separated): trims, drops
 * empties, dedupes case-insensitively keeping first spelling, and
 * removes the path entirely when no tag remains.
 */
export function setFileTags(
  tags: Record<string, string[]>,
  path: string,
  text: string,
): Record<string, string[]> {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of text.split(',')) {
    const tag = raw.trim().slice(0, 40);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    clean.push(tag);
    if (clean.length >= 12) break;
  }
  const next = { ...tags };
  if (clean.length === 0) delete next[path];
  else next[path] = clean;
  return next;
}
