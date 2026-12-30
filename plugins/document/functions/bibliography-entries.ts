import type { TiptapNode } from '@dockflow/lib/document-types';
import { collectSources } from './collect-sources';
import { foldText } from './fold-text';
import { formatBibliographyEntry } from './format-bibliography-entry';
import { parseAuthor } from './parse-author';
import type { CitationStyle, SourceRecord } from './references';

export function bibliographyEntries(
  doc: TiptapNode,
  style: CitationStyle,
): Array<{ source: SourceRecord; text: string }> {
  const sources = collectSources(doc);
  const sorted =
    style === 'ieee'
      ? sources
      : [...sources].sort((a, b) =>
          foldText(parseAuthor(a.authors[0] ?? a.title).surname).localeCompare(
            foldText(parseAuthor(b.authors[0] ?? b.title).surname),
          ),
        );
  return sorted.map((source) => ({ source, text: formatBibliographyEntry(source, style) }));
}
