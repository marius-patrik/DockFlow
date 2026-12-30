import type { RevisionLike } from './collaboration';
import { authorColour } from './collaboration-author-colour';

export function revisionsByAuthor<T extends RevisionLike>(
  revisions: T[],
): { author: string; colour: string; count: number; revisions: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const revision of revisions) {
    groups.set(revision.author, [...(groups.get(revision.author) ?? []), revision]);
  }
  return [...groups.entries()]
    .map(([author, list]) => ({
      author,
      colour: authorColour(author),
      count: list.length,
      revisions: list,
    }))
    .sort((a, b) => b.count - a.count || a.author.localeCompare(b.author));
}
