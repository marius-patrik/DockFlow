export function unwrapBracket(part: string): string {
  const trimmed = part.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return unwrapBracket(trimmed.slice(1, -1));
  }
  return trimmed;
}
