import type { DocumentVersion } from './backstage';
import { documentStatistics } from './document-statistics';

export function addDocumentVersion(
  list: DocumentVersion[],
  version: Omit<DocumentVersion, 'wordCount'>,
  cap = 50,
): DocumentVersion[] {
  const withCount: DocumentVersion = {
    ...version,
    wordCount: documentStatistics(version.content.replace(/<[^>]+>/g, ' ')).words,
  };
  return [withCount, ...list.filter((item) => item.id !== version.id)]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, Math.max(1, cap));
}
