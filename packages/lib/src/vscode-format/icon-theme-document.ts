import type { IconPackIcon, IconPackMapping } from '@dockflow/lib/icon-pack/icon-pack-types';

/**
 * VS Code icon themes as canonical documents (contract
 * `.agents/requirements/vscode-format-extended.md` §1–§2): a Dockflow
 * file/product icon theme IS the VS Code JSON plus a `dockflow`
 * extension object. Anything Dockflow cannot consume yet — unknown
 * keys, font-glyph definitions, `fonts`, `light`/`highContrast`
 * variants, `hidesExplorerArrows` — is preserved verbatim in
 * `document` and re-exported, never dropped.
 */
export type VsCodeIconThemeKind = 'file' | 'product';

export interface ParsedVsCodeIconTheme {
  kind: VsCodeIconThemeKind;
  label: string;
  /** SVG icons Dockflow can render now (assets + dockflow.svgDefinitions). */
  icons: IconPackIcon[];
  panelMappings: Record<string, IconPackMapping>;
  fileMappings: Record<string, IconPackMapping>;
  /** The imported document verbatim, for lossless re-export. */
  document: Record<string, unknown>;
  /** Referenced asset paths that were not selected; definitions kept. */
  missingAssets: string[];
  /** Human-readable notes for parts preserved but not rendered yet. */
  preserved: string[];
  /** Human-readable reasons for definitions not imported as icons. */
  skipped: string[];
}

export interface SerializedVsCodeIconTheme {
  /** The VS Code document (plus `dockflow` extension object). */
  document: Record<string, unknown>;
  /** Asset files the document references, at their relative paths. */
  assets: { path: string; text: string }[];
  /** Mapping keys only Dockflow can express (kept in `dockflow`). */
  dockflowOnly: string[];
  /** Named export degradations (e.g. an SVG that cannot become a glyph). */
  warnings?: string[] | undefined;
}

/** Preserved imported documents, persisted per account. */
export interface VsCodeIconThemeDocuments {
  file?: Record<string, unknown> | undefined;
  product?: Record<string, unknown> | undefined;
}

export function parseVsCodeIconThemeDocuments(raw: unknown): VsCodeIconThemeDocuments {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const doc = (value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  return { file: doc(record.file), product: doc(record.product) };
}
