import { AUTHOR_COLOURS } from './collaboration';

export function authorColour(authorId: string): string {
  let hash = 0;
  for (const char of authorId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AUTHOR_COLOURS[hash % AUTHOR_COLOURS.length] as string;
}
