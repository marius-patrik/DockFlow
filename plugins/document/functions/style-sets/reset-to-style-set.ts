import { type DocumentStyle, normalizeCustomStyles } from '../styles';
import type { DocumentStyleSet } from './style-set-types';

/**
 * Reset the document to a style set / template: exactly the set's
 * definitions remain — prior style modifications and user styles are
 * dropped (Word "Reset to the style set from template").
 */
export function resetToStyleSet(set: DocumentStyleSet): DocumentStyle[] {
  return normalizeCustomStyles(set.overrides);
}
