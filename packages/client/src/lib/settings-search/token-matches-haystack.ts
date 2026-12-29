/**
 * One query token against a normalised haystack: exact substring always
 * matches; a token of 5+ letters also matches a haystack word one typo
 * away (substitution, insertion, deletion, adjacent transposition), so
 * "themme", "appearence" and "notifcations" still find their setting.
 * Short tokens stay exact-only — one edit on "dock" reaches too much.
 */
export function tokenMatchesHaystack(token: string, haystack: string): boolean {
  if (haystack.includes(token)) return true;
  if (token.length < 5) return false;
  return haystack
    .split(/[^a-z0-9]+/)
    .some((word) => Math.abs(word.length - token.length) <= 1 && oneTypoAway(token, word));
}

/** Damerau distance at most 1: equal, one edit, or one adjacent swap. */
function oneTypoAway(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (short.length === long.length) {
    // Substitution, or adjacent transposition at the first difference.
    if (short.slice(i + 1) === long.slice(i + 1)) return true;
    return (
      short[i] === long[i + 1] &&
      short[i + 1] === long[i] &&
      short.slice(i + 2) === long.slice(i + 2)
    );
  }
  // Insertion/deletion: skipping one character in the longer word aligns.
  return short.slice(i) === long.slice(i + 1);
}
