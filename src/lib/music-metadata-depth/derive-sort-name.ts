const LEADING_ARTICLES = [
  'the',
  'a',
  'an',
  'der',
  'die',
  'das',
  'den',
  'le',
  'la',
  'les',
  'el',
  'los',
  'las',
  'il',
  'lo',
  'gli',
  'o',
  'os',
  'as',
  'um',
  'uma',
];

/** "The Beatles" → "Beatles, The"; already-sorted names stay put. */
export function deriveSortName(name: string): string {
  const trimmed = name.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.includes(',')) return trimmed;
  const [first, ...rest] = trimmed.split(' ');
  if (first && rest.length && LEADING_ARTICLES.includes(first.toLowerCase())) {
    return `${rest.join(' ')}, ${first}`;
  }
  return trimmed;
}
