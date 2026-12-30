import { Node } from '@tiptap/react';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { normalizeSectionProperties } from '@/lib/document/normalize-section-properties';
import { normalizeStartType } from '@/lib/document/normalize-start-type';

/**
 * Section break node (Word parity §12): block atom ending a section
 * and carrying its properties (Word sectPr semantics). HTML
 * round-trips as `<div data-section-break data-properties>`.
 * Contract: .agents/notes/requirements/document-sections.md.
 */
export const SectionBreakNode = Node.create({
  name: 'sectionBreak',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      startType: {
        default: 'next-page',
        parseHTML: (element: HTMLElement) =>
          normalizeStartType(element.getAttribute('data-section-break')),
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-section-break': normalizeStartType(attributes.startType),
        }),
      },
      properties: {
        default: {},
        parseHTML: (element: HTMLElement) => {
          try {
            return normalizeSectionProperties(
              JSON.parse(element.getAttribute('data-properties') ?? '{}'),
            );
          } catch (error) {
            ignoreCaughtError(
              'parse document section properties attribute',
              error,
              'malformed section properties read as the defaults',
            );
            return {};
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => ({
          'data-properties': JSON.stringify(normalizeSectionProperties(attributes.properties)),
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-section-break]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const startType = normalizeStartType(node.attrs.startType);
    const label =
      startType === 'continuous'
        ? 'Section Break (Continuous)'
        : startType === 'even-page'
          ? 'Section Break (Even Page)'
          : startType === 'odd-page'
            ? 'Section Break (Odd Page)'
            : 'Section Break (Next Page)';
    return [
      'div',
      { ...HTMLAttributes, class: 'dockflow-section-break', 'data-start-type': startType },
      label,
    ];
  },
});
