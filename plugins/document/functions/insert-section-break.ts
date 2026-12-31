import type { SectionProperties, SectionStartType, TiptapNode } from '@dockflow/lib/document-types';
import { normalizeSectionProperties } from './normalize-section-properties';
import { normalizeStartType } from './normalize-start-type';
import { blocks } from './sections-blocks';
import { withDoc } from './sections-with-doc';

/** Insert a section break before top-level block `atBlock` (clamped). */
export function insertSectionBreak(
  doc: unknown,
  atBlock: number,
  startType: SectionStartType,
  properties: SectionProperties = {},
): TiptapNode {
  const content = [...blocks(doc)];
  const at = Math.min(content.length, Math.max(0, Math.round(atBlock) || 0));
  content.splice(at, 0, {
    type: 'sectionBreak',
    attrs: {
      startType: normalizeStartType(startType),
      properties: normalizeSectionProperties(properties),
    },
  });
  return withDoc(doc, content);
}
