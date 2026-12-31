/** "Smith, John" → { surname: 'Smith', given: 'John' }; "John Smith" likewise. */
export function parseAuthor(author: string): { surname: string; given: string } {
  const trimmed = author.trim();
  if (trimmed.includes(',')) {
    const [surname, ...rest] = trimmed.split(',');
    return { surname: (surname ?? '').trim(), given: rest.join(',').trim() };
  }
  const parts = trimmed.split(/\s+/);
  return { surname: parts[parts.length - 1] ?? trimmed, given: parts.slice(0, -1).join(' ') };
}
