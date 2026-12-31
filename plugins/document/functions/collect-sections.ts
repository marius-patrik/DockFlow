import type {
  HeaderFooterConfig,
  PageSetup,
  SectionProperties,
  SectionStartType,
} from '@dockflow/lib/document-types';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeHeaderFooter } from '@dockflow/plugin-document/functions/normalize-header-footer';
import { normalizeSectionProperties } from './normalize-section-properties';
import { normalizeStartType } from './normalize-start-type';
import type { DocumentSection } from './sections';
import { blocks } from './sections-blocks';

function applyProperties(base: PageSetup, props: SectionProperties): PageSetup {
  const { footnotePlacement: _f, endnotePlacement: _e, ...setupProps } = props;
  return { ...base, ...omitUndefined(setupProps) };
}

/**
 * Collect sections from the document JSON. A sectionBreak node ends
 * the current section and carries its properties; its startType says
 * how the following section starts. The final section's properties
 * come from the document PageSetup.
 */
export function collectSections(doc: unknown, baseSetup: PageSetup): DocumentSection[] {
  const content = blocks(doc);
  const sections: DocumentSection[] = [];
  let fromBlock = 0;
  let startType: SectionStartType = 'next-page';
  let previousHeaderFooter: HeaderFooterConfig | null = null;

  const push = (
    toBlock: number,
    breakBlock: number | null,
    properties: SectionProperties,
    sectionStart: SectionStartType,
  ) => {
    const effectiveSetup = applyProperties(baseSetup, properties);
    const own = normalizeHeaderFooter(
      properties.headerFooter ?? effectiveSetup.headerFooter,
      effectiveSetup,
    );
    // No stored config = Word's default Link to Previous; an explicit
    // config links only when its flag says so. The final section's
    // config is the document setup's, governed by its flag.
    const hasOwnConfig = properties.headerFooter !== undefined || breakBlock === null;
    const linked =
      sections.length > 0 && previousHeaderFooter !== null && (!hasOwnConfig || own.linkToPrevious);
    const effectiveHeaderFooter = linked ? (previousHeaderFooter as HeaderFooterConfig) : own;
    sections.push({
      index: sections.length,
      startType: sectionStart,
      fromBlock,
      toBlock,
      breakBlock,
      properties,
      effectiveSetup,
      effectiveHeaderFooter,
      ownHeaderFooter: own,
      linkedToPrevious: linked,
    });
    previousHeaderFooter = effectiveHeaderFooter;
  };

  content.forEach((node, i) => {
    if (node?.type !== 'sectionBreak') return;
    const attrs = node.attrs ?? {};
    push(i, i, normalizeSectionProperties(attrs.properties), startType);
    startType = normalizeStartType(attrs.startType);
    fromBlock = i + 1;
  });
  push(content.length, null, {}, startType);
  return sections;
}
