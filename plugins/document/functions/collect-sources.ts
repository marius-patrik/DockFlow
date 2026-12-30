import type { TiptapNode } from '@dockflow/lib/document-types';
import { normalizeSource } from './normalize-source';
import type { SourceRecord } from './references';
import { walkNodes } from './walk-nodes';

/** Sources cited in the document, deduplicated by id, first-citation order. */
export function collectSources(doc: TiptapNode): SourceRecord[] {
  const seen = new Map<string, SourceRecord>();
  walkNodes(doc, (node) => {
    if (node.type !== 'citation') return;
    const source = normalizeSource(node.attrs?.source);
    if (!seen.has(source.id)) seen.set(source.id, source);
  });
  return [...seen.values()];
}
