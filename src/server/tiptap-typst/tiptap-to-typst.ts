import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  normalizeCustomStyles,
  styleCatalogue,
  stylesInUse,
  typstStyleDefinitions,
} from '../../lib/document/styles';
import type { TiptapNode } from '../../lib/document-types';
import { getActiveCatalogue, setActiveCatalogue } from './active-catalogue';
import { resetHeadingLabels } from './active-heading-labels';
import { setActiveDocument } from './active-references';
import { blockToTypst } from './block-to-typst';

export interface TypstSerializeResult {
  source: string;
  unsupported: string[];
}

export function tiptapToTypst(
  doc: unknown,
  customStyles: DocumentStyle[] = [],
): TypstSerializeResult {
  const custom = normalizeCustomStyles(customStyles);
  setActiveCatalogue(styleCatalogue(custom));
  resetHeadingLabels();
  try {
    const unsupported = new Set<string>();
    const root = doc as TiptapNode | null;
    setActiveDocument(root);
    let renderedSeparator = false;
    const rendered = (root?.content ?? []).map((node) => ({
      text: blockToTypst(node, unsupported, 0),
      // Style separator: hidden paragraph mark joins the next block
      // on the same visual line.
      separator: node.attrs?.styleSeparator === true,
    }));
    const blocks: string[] = [];
    for (const block of rendered) {
      if (!block.text.trim()) continue;
      const previous = blocks[blocks.length - 1];
      if (previous !== undefined && renderedSeparator) {
        blocks[blocks.length - 1] = `${previous} ${block.text}`;
      } else {
        blocks.push(block.text);
      }
      renderedSeparator = block.separator;
    }
    // Heading styles render as Typst headings, so they need no function.
    const definitions = typstStyleDefinitions(
      [...stylesInUse(doc, getActiveCatalogue())].filter((id) => !/^heading-[1-6]$/.test(id)),
      getActiveCatalogue(),
    );
    // Custom definitions ride a marker comment so parse can restore
    // them exactly (the #let functions carry the rendering).
    const marker = custom.length ? [`// dockflow-styles: ${JSON.stringify(custom)}`] : [];
    const source = [...marker, ...definitions, ...blocks].join('\n\n');
    return { source: `${source}\n`, unsupported: [...unsupported] };
  } finally {
    setActiveDocument(null);
    setActiveCatalogue(DOCUMENT_STYLES);
  }
}
import { setActiveDocument } from './active-references';
setActiveDocument(root);
const blocks = (root?.content ?? [])
  .map((node) => blockToTypst(node, unsupported, 0))
  .filter((block) => block.trim().length > 0);
[...stylesInUse(doc, getActiveCatalogue())].filter((id) => !id.startsWith('heading-')),
  setActiveDocument(null);
