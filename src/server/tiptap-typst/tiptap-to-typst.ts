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
    const blocks = (root?.content ?? [])
      .map((node) => blockToTypst(node, unsupported, 0))
      .filter((block) => block.trim().length > 0);
    // Heading styles render as Typst headings, so they need no function.
    const definitions = typstStyleDefinitions(
      [...stylesInUse(doc, getActiveCatalogue())].filter((id) => !id.startsWith('heading-')),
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
