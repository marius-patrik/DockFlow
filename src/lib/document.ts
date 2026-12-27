import { useAppStore } from '@/store/app-store';

/**
 * Lightweight Document-panel shared types + handoff helpers.
 *
 * Deliberately free of tiptap / pdfjs / monaco imports so other panels
 * (browser, files, omnibar) can `openDocument(...)` without pulling the
 * editors into their bundle. Heavy code lives in `@/lib/document-typst`,
 * `@/lib/document-pdf`, `@/components/document/*` and the lazy
 * DocumentPanel chunk.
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
/** Legacy aliases: saved layouts / browser handoff from the PDF tab. */
export const LEGACY_PDF_PANEL_ID = 'pdf';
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
export function pandocFormatForExtension(ext: string): PandocFormat | null {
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
  | { kind: 'untitled'; id: string; template?: DocumentTemplateId };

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

export interface PageSetup {
  /** Typst paper name: a4, us-letter, a5, … */
  paper: 'a4' | 'us-letter' | 'a5' | 'a3';
  marginCm: number;
  fontFamily: string;
  fontSizePt: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
}

export const DEFAULT_PAGE_SETUP: PageSetup = {
  paper: 'a4',
  marginCm: 2.5,
  fontFamily: 'DejaVu Serif',
  fontSizePt: 11,
  header: '',
  footer: '',
  pageNumbers: true,
};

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
  doc: unknown | null;
  /** Source text for typst/latex/markdown modes. */
  source: string | null;
  pageSetup: PageSetup;
  comments: DocumentComment[];
  title: string;
  updatedAt: string;
}

// localStorage mirror: instant restore / offline, Postgres is truth once
// the state query lands (same pattern as PDF annotations).
const MIRROR_PREFIX = 'dockflow-document-state:';

export function loadDocumentMirror(fileKey: string): DocumentStateData | null {
  try {
    const raw = localStorage.getItem(MIRROR_PREFIX + fileKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DocumentStateData;
    return parsed && typeof parsed === 'object' && 'mode' in parsed ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDocumentMirror(fileKey: string, state: DocumentStateData): void {
  try {
    localStorage.setItem(MIRROR_PREFIX + fileKey, JSON.stringify(state));
  } catch {
    // Quota / private mode: mirror is best-effort.
  }
}

// ---------------------------------------------------------------------------
// Open handoff (files / browser / omnibar -> Document panel)
// ---------------------------------------------------------------------------

export interface OpenDocumentDetail {
  path?: string;
  url?: string;
  template?: DocumentTemplateId;
}

let pendingSource: { source: DocumentSource; at: number } | null = null;

/**
 * Ask Dockflow to open a document. Dispatches `dockflow:open-document`
 * ({path} | {url} | {template}) for the layout listener (opens/focuses
 * the `document:<path>` tab) and stashes the source so a freshly-mounted
 * generic DocumentPanel can consume it even if it missed the event.
 * PDFs additionally dispatch the legacy `dockflow:open-pdf` event shape
 * via `openPdf` in `@/lib/pdf`; the Document panel listens to both.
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

export function openDocumentUrl(url: string): void {
  openDocument({ kind: 'url', url });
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
// Templates (Tiptap JSON; converted to other modes on demand)
// ---------------------------------------------------------------------------

export type DocumentTemplateId = 'blank' | 'report' | 'letter' | 'resume';

function p(text = ''): unknown {
  return text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };
}
function h(level: number, text: string): unknown {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}
function li(text: string): unknown {
  return { type: 'listItem', content: [p(text)] };
}

export const DOCUMENT_TEMPLATES: Record<
  DocumentTemplateId,
  { label: string; description: string; doc: unknown }
> = {
  blank: {
    label: 'Blank document',
    description: 'An empty page.',
    doc: { type: 'doc', content: [h(1, 'Untitled'), p()] },
  },
  report: {
    label: 'Report',
    description: 'Title, summary, sections and conclusions.',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Report title'),
        p('Author · Date'),
        h(2, 'Executive summary'),
        p('Summarise the findings in a few sentences.'),
        h(2, 'Background'),
        p('Context, goals and scope.'),
        h(2, 'Findings'),
        { type: 'bulletList', content: [li('First finding'), li('Second finding')] },
        h(2, 'Recommendations'),
        { type: 'orderedList', content: [li('First step'), li('Second step')] },
        h(2, 'Conclusion'),
        p('Wrap up and next steps.'),
      ],
    },
  },
  letter: {
    label: 'Letter',
    description: 'Sender, recipient, greeting and sign-off.',
    doc: {
      type: 'doc',
      content: [
        p('Your name'),
        p('Your address'),
        p('Date'),
        p('Recipient name'),
        p('Recipient address'),
        h(2, 'Subject'),
        p('Dear …'),
        p('Write your letter here.'),
        p('Kind regards,'),
        p('Your name'),
      ],
    },
  },
  resume: {
    label: 'Resume',
    description: 'Experience, education and skills.',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Your name'),
        p('Role · email · phone · location'),
        h(2, 'Summary'),
        p('Two or three sentences about your experience and strengths.'),
        h(2, 'Experience'),
        h(3, 'Job title — Company (2023–present)'),
        { type: 'bulletList', content: [li('Achievement'), li('Achievement')] },
        h(2, 'Education'),
        h(3, 'Degree — School (year)'),
        h(2, 'Skills'),
        { type: 'bulletList', content: [li('Skill'), li('Skill')] },
      ],
    },
  },
};

// ---------------------------------------------------------------------------
// tRPC client shape (structural until the router is wired — see notes)
// ---------------------------------------------------------------------------

export type PandocFormat =
  'markdown' | 'html' | 'latex' | 'typst' | 'docx' | 'odt' | 'plain' | 'pdf';

export interface ConvertResult {
  format: PandocFormat;
  /** Text formats. */
  text?: string;
  /** Binary formats (docx/odt/pdf), base64. */
  dataBase64?: string;
  bytes: number;
}

export interface DocumentTrpcClient {
  document: {
    state: {
      get: { query: (input: { fileKey: string }) => Promise<DocumentStateData | null> };
      save: {
        mutate: (input: { fileKey: string; state: DocumentStateData }) => Promise<{
          updatedAt: string;
        }>;
      };
      delete: { mutate: (input: { fileKey: string }) => Promise<{ deleted: boolean }> };
      list: {
        query: () => Promise<
          Array<{ fileKey: string; title: string; mode: DocumentMode; updatedAt: string }>
        >;
      };
    };
    convert: {
      mutate: (input: {
        from: PandocFormat;
        to: PandocFormat;
        /** Text input, or base64 when `inputBase64` is true. */
        input: string;
        inputBase64?: boolean;
        standalone?: boolean;
      }) => Promise<ConvertResult>;
    };
    compileTypst: {
      mutate: (input: { source: string }) => Promise<{
        dataBase64: string;
        bytes: number;
        warnings: string;
      }>;
    };
    readFile: {
      query: (input: { path: string }) => Promise<{
        path: string;
        /** UTF-8 text for text formats; empty for binary. */
        text: string | null;
        dataBase64: string | null;
        bytes: number;
      }>;
    };
    writeFile: {
      mutate: (input: {
        path: string;
        text?: string;
        dataBase64?: string;
      }) => Promise<{ path: string; bytes: number }>;
    };
    upload: {
      mutate: (input: {
        name: string;
        dataBase64: string;
      }) => Promise<{ path: string; bytes: number }>;
    };
    tools: {
      query: () => Promise<{
        pandoc: string | null;
        typst: string | null;
      }>;
    };
  };
}

export function asDocumentClient(client: unknown): DocumentTrpcClient {
  return client as DocumentTrpcClient;
}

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
