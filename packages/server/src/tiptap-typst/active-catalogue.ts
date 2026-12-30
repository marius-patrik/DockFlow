import { DOCUMENT_STYLES, type DocumentStyle } from '@dockflow/plugin-document/functions/styles';

/**
 * Catalogue for the current synchronous serialize/parse pass
 * (built-ins + the document's custom styles). Both entry points are
 * synchronous with no awaits inside, so a module slot is safe and
 * avoids threading the catalogue through every recursive helper.
 */
export const catalogueState: { current: DocumentStyle[] } = { current: DOCUMENT_STYLES };
