import type { SectionProperties, TiptapNode } from '@dockflow/lib/document-types';
import { normalizeSectionProperties } from './normalize-section-properties';
import { blocks } from './sections-blocks';
import { breakPositions } from './sections-break-positions';
import { withDoc } from './sections-with-doc';

/** Patch the properties stored on the nth break (its section). */
export function patchSectionProperties(
  doc: unknown,
  breakIndex: number,
  patch: SectionProperties,
): TiptapNode {
  const content = [...blocks(doc)];
  const at = breakPositions(content)[breakIndex];
  if (at === undefined) return withDoc(doc, content);
  const node = content[at] as TiptapNode;
  const current = normalizeSectionProperties(node.attrs?.properties);
  content[at] = {
    ...node,
    attrs: {
      ...node.attrs,
      properties: normalizeSectionProperties({ ...current, ...patch }),
    },
  };
  return withDoc(doc, content);
}
