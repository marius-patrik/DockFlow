export function tagText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(tagText).filter(Boolean).join('\n');
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['text', 'lyrics', 'value']) {
      const found = tagText(record[key]);
      if (found) return found;
    }
  }
  return '';
}
