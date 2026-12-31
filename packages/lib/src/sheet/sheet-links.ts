import type { SheetHyperlink, SheetHyperlinkKind } from '@dockflow/lib/sheet/sheet-model';

/**
 * Insert > Links engine (.agents/requirements/sheet-links-symbols.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * A hyperlink covers a range on one sheet; following it resolves to a
 * typed action the client performs (open URL, mail, jump, file).
 */

export interface ListedHyperlink extends SheetHyperlink {
  sheet: string;
  /** A1 ref of the covered range, e.g. B2 or B2:C3. */
  ref: string;
  source: 'inserted' | 'formula';
}

export type HyperlinkAction =
  | { type: 'openUrl'; url: string }
  | { type: 'email'; address: string; subject?: string | undefined }
  | { type: 'place'; sheet: string; ref: string }
  | { type: 'file'; path: string; location?: string | undefined }
  | { type: 'externalWorkbook'; workbook: string; sheet: string; ref: string }
  | { type: 'newDocument'; name: string };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DANGEROUS_SCHEME = /^(javascript|data|vbscript|blob):/i;

export const MAX_LINK_CELLS = 10_000;

export interface NormalizedTarget {
  kind: SheetHyperlinkKind;
  target: string;
  location?: string | undefined;
}

export interface SetHyperlinkInput {
  sheetName?: string | undefined;
  range: string;
  kind?: SheetHyperlinkKind | undefined;
  target: string;
  display?: string | undefined;
  tooltip?: string | undefined;
  subject?: string | undefined;
}

export { detectHyperlinks } from '@dockflow/lib/sheet/detect-hyperlinks';
export { removeHyperlinks } from '@dockflow/lib/sheet/remove-hyperlinks';
export { resolveHyperlink } from '@dockflow/lib/sheet/resolve-hyperlink';
export { setHyperlink } from '@dockflow/lib/sheet/set-hyperlink';
