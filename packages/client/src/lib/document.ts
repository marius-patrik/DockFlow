import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { DocumentStyle } from '@/lib/document/styles';
import type { DocumentTemplateId } from '@/lib/document/templates';
import { DEFAULT_PAGE_SETUP, type PageSetup } from '@/lib/document-types';
import { useAppStore } from '@/store/app-store';
import type { RouterInputs } from './trpc';

export { DEFAULT_PAGE_SETUP, type PageSetup } from '@/lib/document-types';

/**
 * Lightweight Document-panel shared types + handoff helpers.
 *
 * Deliberately free of tiptap / pdfjs / monaco imports so other panels
 * (browser, files, omnibar) can `openDocument(...)` without pulling the
 * editors into their bundle. Processing (pdf-lib, extraction, Typst
 * serialization) is server-side; shared contract types live in
 * `@/lib/document-types`.
 *
 * The Document tab replaces/merges the old PDF tab: one editor for every
 * document file type. Per-file tabs are `document:<path>`; legacy
 * `pdf:<path>` ids keep working through the component alias described in
 * /tmp/document-integration.md (both render DocumentFilePanel, and the
 * generic `document` panel also answers the `dockflow:open-pdf` browser
 * handoff).
 */

export type DocumentMode = 'wysiwyg' | 'typst' | 'latex' | 'markdown' | 'pdf';

export const DOCUMENT_PANEL_ID = 'document';
export const DOCUMENT_FILE_PREFIX = 'document:';
export const DOCUMENT_FILE_COMPONENT = 'document-file';
export const LEGACY_PDF_FILE_PREFIX = 'pdf:';
export const LEGACY_PDF_FILE_COMPONENT = 'pdf-file';
export const OPEN_DOCUMENT_EVENT = 'dockflow:open-document';
export const OPEN_PDF_EVENT = 'dockflow:open-pdf';

export function documentPanelId(path: string): string {
  return `${DOCUMENT_FILE_PREFIX}${path}`;
}

export function documentPathFromPanelId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.startsWith(DOCUMENT_FILE_PREFIX)) return id.slice(DOCUMENT_FILE_PREFIX.length);
  if (id.startsWith(LEGACY_PDF_FILE_PREFIX)) return id.slice(LEGACY_PDF_FILE_PREFIX.length);
  return null;
}

export const DOCUMENT_EXTENSIONS = [
  'docx',
  'md',
  'markdown',
  'typ',
  'tex',
  'pdf',
  'html',
  'htm',
  'txt',
  'odt',
] as const;

export function documentExtension(pathOrName: string): string {
  const base = pathOrName.split('/').pop() ?? pathOrName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function isDocumentPath(path: string): boolean {
  return (DOCUMENT_EXTENSIONS as readonly string[]).includes(documentExtension(path));
}

/** Mode a file opens in. Binary/office formats land in the WYSIWYG editor
 * (converted through pandoc); source formats open as source. */
export function modeForPath(path: string): DocumentMode {
  switch (documentExtension(path)) {
    case 'pdf':
      return 'pdf';
    case 'typ':
      return 'typst';
    case 'tex':
      return 'latex';
    case 'md':
    case 'markdown':
    case 'txt':
      return 'markdown';
    default:
      return 'wysiwyg'; // docx, odt, html, htm, unknown
  }
}

/** Pandoc format name for a file extension, when one exists. */
export function pandocFormatForExtension(ext: string): PandocInputFormat | null {
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'typ':
      return 'typst';
    case 'tex':
      return 'latex';
    case 'html':
    case 'htm':
      return 'html';
    case 'txt':
      return 'plain';
    case 'docx':
      return 'docx';
    case 'odt':
      return 'odt';
    default:
      return null;
  }
}

export type DocumentSource =
  | { kind: 'path'; path: string }
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; data: ArrayBuffer }
  | { kind: 'untitled'; id: string; template?: DocumentTemplateId | undefined };

export function documentSourceTitle(source: DocumentSource): string {
  if (source.kind === 'path') return source.path.split('/').pop() ?? source.path;
  if (source.kind === 'file') return source.name;
  if (source.kind === 'untitled') return 'Untitled document';
  try {
    const base = new URL(source.url).pathname.split('/').pop();
    return base ? decodeURIComponent(base) : source.url;
  } catch {
    return source.url;
  }
}

/** Identity used for the account state row + localStorage mirror.
 * Workspace paths verbatim; URLs hashed (raw URL never stored server-side);
 * uploads/untitled get a stable local id. */
export async function documentFileKey(source: DocumentSource): Promise<string> {
  if (source.kind === 'path') return `path:${source.path}`;
  if (source.kind === 'untitled') return `untitled:${source.id}`;
  const identity =
    source.kind === 'url' ? source.url : `upload:${source.name}:${source.data.byteLength}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `url:${hex}`;
}

// ---------------------------------------------------------------------------
// Page setup + comments (persisted in document state settings)
// ---------------------------------------------------------------------------

/**
 * Paper sizes. Ids are Typst `page(paper: …)` names verbatim, so the
 * Typst preamble emits the id unchanged; dimensions drive the editor
 * page shape and the page-setup dialog. The shared contract type
 * (`PageSetup` in document-types) still enumerates only the original
 * four sizes, so the panel works with `DocumentPageSetup` and converts
 * at the wire boundary (`wirePageSetup`) until the contract widens.
 */
export type PaperSizeId =
  'us-letter' | 'a4' | 'a3' | 'a5' | 'us-legal' | 'us-tabloid' | 'us-executive';

export const PAPER_SIZES: Record<
  PaperSizeId,
  { label: string; widthCm: number; heightCm: number }
> = {
  'us-letter': { label: 'Letter', widthCm: 21.59, heightCm: 27.94 },
  a4: { label: 'A4', widthCm: 21, heightCm: 29.7 },
  a3: { label: 'A3', widthCm: 29.7, heightCm: 42 },
  a5: { label: 'A5', widthCm: 14.8, heightCm: 21 },
  'us-legal': { label: 'Legal', widthCm: 21.59, heightCm: 35.56 },
  'us-tabloid': { label: 'Tabloid', widthCm: 27.94, heightCm: 43.18 },
  'us-executive': { label: 'Executive', widthCm: 18.41, heightCm: 26.67 },
};

export interface PageMargins {
  topCm: number;
  bottomCm: number;
  /** Inside margin when `mirroredMargins` is on, left margin otherwise. */
  leftCm: number;
  /** Outside margin when `mirroredMargins` is on, right margin otherwise. */
  rightCm: number;
}

/** Word's margin presets (values converted from inches). */
export type MarginPresetId = 'normal' | 'narrow' | 'moderate' | 'wide' | 'mirrored' | 'office';

export const MARGIN_PRESETS: Record<
  MarginPresetId,
  { label: string; margins: PageMargins; mirrored: boolean }
> = {
  normal: {
    label: 'Normal',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 2.54, rightCm: 2.54 },
    mirrored: false,
  },
  narrow: {
    label: 'Narrow',
    margins: { topCm: 1.27, bottomCm: 1.27, leftCm: 1.27, rightCm: 1.27 },
    mirrored: false,
  },
  moderate: {
    label: 'Moderate',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 1.91, rightCm: 1.91 },
    mirrored: false,
  },
  wide: {
    label: 'Wide',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 5.08, rightCm: 5.08 },
    mirrored: false,
  },
  mirrored: {
    label: 'Mirrored',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 2.54 },
    mirrored: true,
  },
  office: {
    label: 'Office 2003 default',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 3.18 },
    mirrored: false,
  },
};

/**
 * Page setup as the panel holds it: the shared contract plus the full
 * paper-size set and per-side margins. `marginCm` stays the uniform
 * fallback (editor page padding, sidebar slider) and is kept in sync
 * as the mean of `margins`; editing it directly resets `margins` to
 * uniform (see DocumentPanel's page-setup handler).
 */
export interface DocumentPageSetup extends Omit<PageSetup, 'paper'> {
  paper: PaperSizeId;
  margins?: PageMargins;
  /** Left/right margins are inside/outside (binding) margins. */
  mirroredMargins?: boolean;
}

export const DEFAULT_DOCUMENT_PAGE_SETUP: DocumentPageSetup = {
  ...DEFAULT_PAGE_SETUP,
  margins: { topCm: 2.5, bottomCm: 2.5, leftCm: 2.5, rightCm: 2.5 },
  mirroredMargins: false,
};

/** Effective per-side margins, deriving uniform margins for old saves. */
export function pageMargins(setup: DocumentPageSetup): PageMargins {
  return (
    setup.margins ?? {
      topCm: setup.marginCm,
      bottomCm: setup.marginCm,
      leftCm: setup.marginCm,
      rightCm: setup.marginCm,
    }
  );
}

/** Page setup with per-side margins applied (uniform fallback resynced). */
export function withPageMargins(
  setup: DocumentPageSetup,
  margins: PageMargins,
  mirrored: boolean,
): DocumentPageSetup {
  const marginCm = (margins.topCm + margins.bottomCm + margins.leftCm + margins.rightCm) / 4;
  return { ...setup, margins, mirroredMargins: mirrored, marginCm };
}

export function applyMarginPreset(
  setup: DocumentPageSetup,
  preset: MarginPresetId,
): DocumentPageSetup {
  const entry = MARGIN_PRESETS[preset];
  return withPageMargins(setup, { ...entry.margins }, entry.mirrored);
}

/** The preset the current margins match exactly, or 'custom'. */
export function marginPresetFor(setup: DocumentPageSetup): MarginPresetId | 'custom' {
  const margins = pageMargins(setup);
  const mirrored = setup.mirroredMargins ?? false;
  for (const [id, preset] of Object.entries(MARGIN_PRESETS) as Array<
    [MarginPresetId, (typeof MARGIN_PRESETS)[MarginPresetId]]
  >) {
    if (preset.mirrored !== mirrored) continue;
    const target = preset.margins;
    if (
      Math.abs(target.topCm - margins.topCm) < 0.005 &&
      Math.abs(target.bottomCm - margins.bottomCm) < 0.005 &&
      Math.abs(target.leftCm - margins.leftCm) < 0.005 &&
      Math.abs(target.rightCm - margins.rightCm) < 0.005
    ) {
      return id;
    }
  }
  return 'custom';
}

/**
 * Contract-shaped page setup for server calls: paper sizes outside the
 * contract enum fall back to A4 and per-side margins are dropped. The
 * full setup is restored into the generated Typst preamble by
 * `applyPageSetupToTypstSource`, and persisted in the local mirror.
 */
export function wirePageSetup(setup: DocumentPageSetup): PageSetup {
  const paper: PageSetup['paper'] =
    setup.paper === 'a4' ||
    setup.paper === 'us-letter' ||
    setup.paper === 'a5' ||
    setup.paper === 'a3'
      ? setup.paper
      : 'a4';
  return {
    paper,
    marginCm: setup.marginCm,
    fontFamily: setup.fontFamily,
    fontSizePt: setup.fontSizePt,
    header: setup.header,
    footer: setup.footer,
    pageNumbers: setup.pageNumbers,
    headerFooter: setup.headerFooter,
    design: setup.design
      ? {
          ...setup.design,
          pageBorder: {
            ...setup.design.pageBorder,
            art: (['stars', 'diamonds', 'leaves', 'hearts', 'waves', 'checks'] as const).includes(
              setup.design.pageBorder.art as 'stars',
            )
              ? (setup.design.pageBorder.art as 'stars')
              : ('stars' as const),
          },
        }
      : setup.design,
  };
}

export interface DocumentComment {
  id: string;
  /** Quoted text the comment is anchored to (re-located on click). */
  quote: string;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

export interface DocumentStateData {
  mode: DocumentMode;
  /** Tiptap JSON document (wysiwyg source of truth). */
  doc?: unknown;
  /** Source text for typst/latex/markdown modes. */
  source: string | null;
  pageSetup: DocumentPageSetup;
  comments: DocumentComment[];
  /** User-defined styles + built-in overrides for this document. */
  styles: DocumentStyle[];
  /** User-saved style sets for this document (§13). */
  styleSets?: DocumentStyleSet[] | undefined;
  /** Active style set id (built-in or user-saved). */
  activeStyleSetId?: string | null | undefined;
  title: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Open handoff (files / browser / omnibar -> Document panel)
// ---------------------------------------------------------------------------

export interface OpenDocumentDetail {
  path?: string | undefined;
  url?: string | undefined;
  template?: DocumentTemplateId | undefined;
}

let pendingSource: { source: DocumentSource; at: number } | null = null;

/**
 * Ask Dockflow to open a document. Dispatches `dockflow:open-document`
 * ({path} | {url} | {template}) for the layout listener (opens/focuses
 * the `document:<path>` tab) and stashes the source so a freshly-mounted
 * generic DocumentPanel can consume it even if it missed the event.
 * The Document panel also listens for the legacy `dockflow:open-pdf`
 * event shape ({path} | {url}).
 */
export function openDocument(source: DocumentSource): void {
  pendingSource = { source, at: Date.now() };
  const detail: OpenDocumentDetail =
    source.kind === 'path'
      ? { path: source.path }
      : source.kind === 'url'
        ? { url: source.url }
        : source.kind === 'untitled'
          ? { template: source.template }
          : {};
  window.dispatchEvent(new CustomEvent<OpenDocumentDetail>(OPEN_DOCUMENT_EVENT, { detail }));
}

export function openDocumentPath(path: string): void {
  openDocument({ kind: 'path', path });
}

export function takePendingDocumentSource(): DocumentSource | null {
  if (!pendingSource || Date.now() - pendingSource.at > 10_000) {
    pendingSource = null;
    return null;
  }
  const { source } = pendingSource;
  pendingSource = null;
  return source;
}

// ---------------------------------------------------------------------------
// Document router types (derived from the inferred tRPC router —
// .agents/notes/requirements/typed-trpc-boundaries.md; call sites use useTRPCClient())
// ---------------------------------------------------------------------------

export type PandocFormat = RouterInputs['document']['convert']['to'];
/** Formats pandoc can read (convert output additionally includes pdf). */
export type PandocInputFormat = RouterInputs['document']['convert']['from'];

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain'): void {
  downloadBytes(new TextEncoder().encode(text), filename, mime);
}

export const EXPORT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  md: 'text/markdown',
  tex: 'text/x-tex',
  typ: 'text/plain',
  html: 'text/html',
  txt: 'text/plain',
};

// ---------------------------------------------------------------------------
// Keybinding dispatch (mirrors lib/pdf.ts)
// ---------------------------------------------------------------------------

export type DocumentCommandAction =
  'find' | 'save' | 'export-pdf' | 'cycle-mode' | 'toggle-outline' | 'toggle-comments';

const commandHandlers = new Map<string, (action: DocumentCommandAction) => void>();

export function registerDocumentCommandHandler(
  panelId: string,
  handler: (action: DocumentCommandAction) => void,
): () => void {
  commandHandlers.set(panelId, handler);
  return () => {
    if (commandHandlers.get(panelId) === handler) commandHandlers.delete(panelId);
  };
}

export function runDocumentCommand(action: DocumentCommandAction): boolean {
  const active = useAppStore.getState().activePanelId;
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
