import { foldText } from './fold-text';
import { AUTHORITY_CATEGORIES, type AuthorityMark } from './references';

export function buildAuthorities(
  marks: AuthorityMark[],
  categories: string[] = [...AUTHORITY_CATEGORIES],
): Array<{
  category: string;
  entries: Array<{ citation: string; count: number; passim: boolean }>;
}> {
  return categories
    .map((category) => {
      const counts = new Map<string, number>();
      for (const mark of marks.filter((m) => m.category === category)) {
        counts.set(mark.longCitation, (counts.get(mark.longCitation) ?? 0) + 1);
      }
      const entries = [...counts.entries()]
        .map(([citation, count]) => ({ citation, count, passim: count >= 5 }))
        .sort((a, b) => foldText(a.citation).localeCompare(foldText(b.citation)));
      return { category, entries };
    })
    .filter((group) => group.entries.length > 0);
}
