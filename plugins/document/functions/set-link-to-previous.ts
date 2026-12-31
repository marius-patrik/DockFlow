import type { HeaderFooterConfig, PageSetup, TiptapNode } from '@dockflow/lib/document-types';
import { collectSections } from './collect-sections';
import { patchSectionProperties } from './patch-section-properties';
import { blocks } from './sections-blocks';
import { withDoc } from './sections-with-doc';

/**
 * Link/unlink the section after the nth break to the previous
 * section's header/footer. Unlinking copies the inherited config in
 * (Word behaviour); linking drops back to inheritance.
 */
export function setLinkToPrevious(
  doc: unknown,
  baseSetup: PageSetup,
  breakIndex: number,
  linked: boolean,
): TiptapNode {
  const sections = collectSections(doc, baseSetup);
  const target = sections[breakIndex + 1];
  if (!target) return withDoc(doc, blocks(doc));
  const inherited = sections[breakIndex]?.effectiveHeaderFooter;
  const config: HeaderFooterConfig = linked
    ? { ...target.effectiveHeaderFooter, linkToPrevious: true }
    : {
        ...(inherited ?? target.effectiveHeaderFooter),
        linkToPrevious: false,
      };
  if (target.breakBlock !== null) {
    return patchSectionProperties(doc, breakIndex + 1, { headerFooter: config });
  }
  // Final section: its properties live on the document PageSetup, so
  // the caller writes `config` there; the document JSON is unchanged.
  return withDoc(doc, blocks(doc));
}
