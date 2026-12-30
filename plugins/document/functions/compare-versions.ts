import type { DocumentVersion, VersionComparison } from './backstage';
import { textLines } from './backstage-text-lines';

export function compareVersions(older: DocumentVersion, newer: DocumentVersion): VersionComparison {
  const oldLines = new Set(textLines(older.content));
  const newLines = new Set(textLines(newer.content));
  return {
    wordsDelta: newer.wordCount - older.wordCount,
    addedLines: [...newLines].filter((line) => !oldLines.has(line)).length,
    removedLines: [...oldLines].filter((line) => !newLines.has(line)).length,
  };
}
