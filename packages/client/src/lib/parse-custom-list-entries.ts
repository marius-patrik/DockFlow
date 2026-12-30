/** Parse typed custom-list entries: comma or newline separated, deduped. */
export function parseCustomListEntries(input: string | readonly string[]): string[] {
  const raw = typeof input === 'string' ? input.split(/[\n,]/) : [...input];
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const item of raw) {
    const entry = item.trim();
    if (!entry || seen.has(entry.toLowerCase())) continue;
    seen.add(entry.toLowerCase());
    entries.push(entry);
  }
  return entries;
}
