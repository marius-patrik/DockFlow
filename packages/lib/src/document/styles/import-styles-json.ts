import type { DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { normalizeCustomStyles } from '@dockflow/lib/document/styles/normalize-custom-styles';

/** Parse an organizer file; returns normalised styles or null. */
export function importStylesJson(text: string): DocumentStyle[] | null {
  try {
    const parsed = JSON.parse(text) as { styles?: unknown | undefined };
    if (!parsed || !Array.isArray(parsed.styles)) return null;
    return normalizeCustomStyles(parsed.styles);
  } catch {
    // Invalid organizer file: null is the import-failure contract.
    return null;
  }
}
