import { coverTemplate } from '../../lib/document/insert-pages';
import { documentNodeText } from '../../lib/document/links';
import { normalizeParagraphFormat } from '../../lib/document/paragraph-format';
import { normalizeStyleId, typstStyleFunction } from '../../lib/document/styles';
import type { TiptapNode } from '../../lib/document-types';
import { getActiveCatalogue } from './active-catalogue';
import { nextHeadingLabel } from './active-heading-labels';
import { coverMarker } from './cover-marker';
import { inlineToTypst } from './inline-to-typst';
import { inlinesToTypst } from './inlines-to-typst';
import { listToTypst } from './list-to-typst';
import { paragraphFormatted } from './paragraph-formatted';
import { tableToTypst } from './table-to-typst';

export function blockToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  switch (node.type) {
    case 'paragraph': {
      const body = inlinesToTypst(node, unsupported);
      const marker = coverMarker(node);
      if (!body) {
        const format = normalizeParagraphFormat(node.attrs);
        if (node.attrs?.coverField === 'spacer' && marker) {
          const pageBreak = format.pageBreakBefore ? '#pagebreak()\n' : '';
          return `${pageBreak}${marker}\n#v(${format.spaceBeforePt ?? 0}pt)`;
        }
        if (node.attrs?.coverField === 'rule' && marker) {
          const colour = format.borderColor ?? coverTemplate(node.attrs?.coverTemplate).accent;
          const width = format.borderWidthPt ?? 2.25;
          return `${marker}\n#line(length: 100%, stroke: ${width}pt + rgb("${colour}"))`;
        }
        // Blank page / page break: an empty page-break-before
        // paragraph is one Typst page break.
        if (format.pageBreakBefore) return '#pagebreak()';
        return '';
      }
      const styleId = normalizeStyleId(node.attrs?.styleId, 'paragraph', getActiveCatalogue());
      const styled =
        styleId && styleId !== 'normal' && !styleId.startsWith('heading-')
          ? `#${typstStyleFunction(styleId)}[${body}]`
          : body;
      const formatted = paragraphFormatted(node, styled);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      // Heading label so place hyperlinks / cross-references resolve.
      const label = nextHeadingLabel(documentNodeText(node).trim());
      const formatted = paragraphFormatted(
        node,
        `${'='.repeat(level)} ${inlinesToTypst(node, unsupported)} <${label}>`,
      );
      const marker = coverMarker(node);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'blockquote': {
      const body = (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
      return `#quote(block: true)[${body}]`;
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return listToTypst(node, unsupported, depth);
    case 'codeBlock': {
      const language = String(node.attrs?.language ?? '');
      const code = (node.content ?? []).map((child) => child.text ?? '').join('');
      return `\`\`\`${language}\n${code}\n\`\`\``;
    }
    case 'horizontalRule':
      return '#line(length: 100%)';
    case 'image':
      return inlineToTypst(node, unsupported);
    case 'table':
      return tableToTypst(node, unsupported);
    default:
      unsupported.add(node.type);
      return (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
  }
}
