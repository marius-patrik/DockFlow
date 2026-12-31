export function principalMatches(
  principal: string,
  author: string | undefined,
  groups: readonly string[] = [],
): boolean {
  if (principal === '*') return true;
  if (principal.startsWith('group:')) return groups.includes(principal.slice('group:'.length));
  return author !== undefined && author !== '' && principal === author;
}
