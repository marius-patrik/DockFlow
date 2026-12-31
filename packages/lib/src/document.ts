import type { DocumentPageSetup } from './document-page-setup';
import { DOCUMENT_FILE_EXTENSIONS } from './file-types';
import { getShellHost } from './shell-host/get-shell-host';
import type { DocumentStyleSet } from './style-sets/style-set-types';
import type { DocumentStyle } from './styles';
import type { DocumentTemplateId } from './templates';

export { DEFAULT_PAGE_SETUP, type PageSetup } from '@dockflow/lib/document-types';
export * from './document-page-setup';

/**
 * Lightweight Document-panel shared types + handoff helpers.
 *
 * Deliberately free of tiptap / pdfjs / monaco imports so other panels
 * (browser, files, omnibar) can `openDocument(...)` without pulling the
 * editors into their bundle. Processing (pdf-lib, extraction, Typst
 * serialization) is server-side; shared contract types live in
 * `@dockflow/lib/document-types`.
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

/** Derived from the format catalogue's readable formats (#1818):
 * advertised readable = openable here, by construction. */
export const DOCUMENT_EXTENSIONS: readonly string[] = DOCUMENT_FILE_EXTENSIONS;

/** Binary office formats converted through pandoc as docx/odt. */
export const BINARY_DOCUMENT_EXTENSIONS: readonly string[] = [
  'docx',
  'docm',
  'dotx',
  'dotm',
  'odt',
];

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
    case 'docm':
    case 'dotx':
    case 'dotm':
      // Macro/template OOXML reads through pandoc's docx reader;
      // macros are never executed and write-back stays docx.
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
// .agents/requirements/typed-trpc-boundaries.md; call sites use useTRPCClient())
// ---------------------------------------------------------------------------

/** Formats pandoc can read (convert output additionally includes pdf). */
export type PandocInputFormat = 'markdown' | 'html' | 'latex' | 'typst' | 'docx' | 'odt' | 'plain';
export type PandocFormat = PandocInputFormat | 'pdf';

export { downloadBytes, downloadText } from '@dockflow/lib/download';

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
  const active = getShellHost().activePanelId();
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
/** App modes of the unified Document app: rich document or code buffer. */
export type DocumentAppMode = 'rich' | 'code';

export const DOCUMENT_APP_MODE_KEY = 'dockflow-document-app-mode';

/**
 * Resolve the Document app mode for a panel instance. Document always
 * opens rich (WYSIWYG); Monaco is code mode only, entered explicitly
 * in-session via the titlebar toggle. The legacy Code panel id
 * (`editor`, restored from saved layouts) is the one exception: it
 * restores in code mode. A persisted choice never turns Document
 * into a bare Monaco editor on open.
 */
export function resolveDocumentAppMode(
  panelId: string | null | undefined,
  _stored?: unknown,
): DocumentAppMode {
  return panelId === 'editor' ? 'code' : 'rich';
}
