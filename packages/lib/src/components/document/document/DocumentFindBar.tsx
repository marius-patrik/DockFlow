/**
 * Word Find / Replace / Go To as one transient bar (the editor's
 * established content-UI pattern, not a panel toolbar): navigation
 * results with highlighted matches, the advanced options (case,
 * whole words, wildcards, sounds-like, word forms, prefix/suffix,
 * ignore punctuation/white-space, formatting + style filters,
 * special-character codes), replace with ^& / \1 expansion, and
 * Go To by page/section/line/bookmark/table/graphic/heading/…
 * Matching itself is the pure engine in lib/document/find-replace.
 */

export type { DocumentFindMode } from '@dockflow/lib/components/document/document/DocumentFindBar/part-01';
/** Split into declaration parts under ./DocumentFindBar/ so no single file is a god-file. */
export {
  FindHighlightExtension,
  findEditorMatches,
} from '@dockflow/lib/components/document/document/DocumentFindBar/part-01';
export { DocumentFindBar } from '@dockflow/lib/components/document/document/DocumentFindBar/part-02';
