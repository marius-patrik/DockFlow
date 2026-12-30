import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  normalizeCustomStyles,
  styleCatalogue,
} from '@dockflow/client/lib/document/styles';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parseTypstDocument } from './parse-typst-document';
import { setActiveCatalogue } from './set-active-catalogue';

export function typstToTiptap(source: string): {
  doc: TiptapNode;
  unsupported: string[];
  styles: DocumentStyle[];
} {
  const marker = /^\/\/ dockflow-styles: (.+)$/m.exec(source);
  let styles: DocumentStyle[] = [];
  if (marker) {
    try {
      styles = normalizeCustomStyles(JSON.parse(marker[1] ?? ''));
    } catch (error) {
      ignoreCaughtError(
        'typst to tiptap',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      styles = [];
    }
  }
  setActiveCatalogue(styleCatalogue(styles));
  try {
    return { ...parseTypstDocument(source), styles };
  } finally {
    setActiveCatalogue(DOCUMENT_STYLES);
  }
}
