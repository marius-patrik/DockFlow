import { useAppStore } from '@/store/app-store';

/**
 * Lightweight PDF-panel shared types + handoff helpers.
 *
 * Deliberately free of pdfjs-dist imports so other panels (browser, files)
 * can `openPdf(...)` without pulling the PDF engine into their bundle.
 * The engine lives in `@/lib/pdf-engine`, loaded by the lazy PdfPanel.
 */

export type PdfSource =
  | { kind: 'path'; path: string }
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; data: ArrayBuffer };

export const PDF_PANEL_ID = 'pdf';
export const PDF_FILE_PREFIX = 'pdf:';
export const PDF_FILE_COMPONENT = 'pdf-file';
export const OPEN_PDF_EVENT = 'dockflow:open-pdf';

export function pdfPanelId(path: string): string {
  return `${PDF_FILE_PREFIX}${path}`;
}

export function pdfPathFromPanelId(id: string | null | undefined): string | null {
  return id?.startsWith(PDF_FILE_PREFIX) ? id.slice(PDF_FILE_PREFIX.length) : null;
}

export function isPdfPath(path: string): boolean {
  return path.toLowerCase().endsWith('.pdf');
}

export function pdfSourceTitle(source: PdfSource): string {
  if (source.kind === 'path') return source.path.split('/').pop() ?? source.path;
  if (source.kind === 'file') return source.name;
  try {
    const base = new URL(source.url).pathname.split('/').pop();
    return base ? decodeURIComponent(base) : source.url;
  } catch {
    return source.url;
  }
}

/**
 * Annotation identity for a document: workspace path verbatim, URL hashed
 * (annotations table stores `url:<sha256>`, never the raw URL).
 */
export async function pdfFileKey(source: PdfSource): Promise<string> {
  if (source.kind === 'path') return `path:${source.path}`;
  const identity =
    source.kind === 'url' ? source.url : `upload:${source.name}:${source.data.byteLength}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `url:${hex}`;
}

// ---------------------------------------------------------------------------
// Open handoff (browser panel / files / omnibar -> PDF panel)
// ---------------------------------------------------------------------------

export interface OpenPdfDetail {
  path?: string;
  url?: string;
}

let pendingSource: { source: PdfSource; at: number } | null = null;

/**
 * Ask Dockflow to open a PDF. Dispatches `dockflow:open-pdf`
 * ({path} | {url}) for the layout listener (opens/focuses the tab) and
 * stashes the source so a freshly-mounted generic PdfPanel can consume it
 * even if it missed the event. An already-open generic panel also listens
 * for the event directly.
 */
export function openPdf(source: PdfSource): void {
  pendingSource = { source, at: Date.now() };
  const detail: OpenPdfDetail =
    source.kind === 'path'
      ? { path: source.path }
      : source.kind === 'url'
        ? { url: source.url }
        : {};
  window.dispatchEvent(new CustomEvent<OpenPdfDetail>(OPEN_PDF_EVENT, { detail }));
}

export function openPdfPath(path: string): void {
  openPdf({ kind: 'path', path });
}

export function openPdfUrl(url: string): void {
  openPdf({ kind: 'url', url });
}

/** Consume the pending handoff source (fresh mounts only, 10 s window). */
export function takePendingPdfSource(): PdfSource | null {
  if (!pendingSource || Date.now() - pendingSource.at > 10_000) {
    pendingSource = null;
    return null;
  }
  const { source } = pendingSource;
  pendingSource = null;
  return source;
}

// ---------------------------------------------------------------------------
// Annotations (client shape; mirrors src/server/pdf.ts `toClient`)
// ---------------------------------------------------------------------------

export interface PdfRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfAnnotation {
  /** Server id, or negative temp id for local-only/mirrored entries. */
  id: number;
  fileKey: string;
  page: number;
  type: 'highlight' | 'note';
  rects: PdfRect[];
  rotation: number;
  color: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export const PDF_HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: 'rgba(250, 204, 21, 0.45)',
  green: 'rgba(74, 222, 128, 0.45)',
  blue: 'rgba(96, 165, 250, 0.45)',
  pink: 'rgba(244, 114, 182, 0.45)',
  orange: 'rgba(251, 146, 60, 0.45)',
};

export function highlightColorCss(color: string): string {
  return PDF_HIGHLIGHT_COLORS[color] ?? PDF_HIGHLIGHT_COLORS.yellow;
}

/**
 * Re-project a page-fraction rect captured at one view rotation to another.
 * Rotations are clockwise degrees in screen space (y down), so a +90 step
 * maps point (x, y) -> (1 - y, x).
 */
export function rotateRect(rect: PdfRect, fromRotation: number, toRotation: number): PdfRect {
  const steps = (((toRotation - fromRotation) % 360) + 360) % 360;
  if (steps === 0) return rect;
  const rotatePoint = (x: number, y: number): [number, number] => {
    switch (steps) {
      case 90:
        return [1 - y, x];
      case 180:
        return [1 - x, 1 - y];
      case 270:
        return [y, 1 - x];
      default:
        return [x, y];
    }
  };
  const [x1, y1] = rotatePoint(rect.x, rect.y);
  const [x2, y2] = rotatePoint(rect.x + rect.w, rect.y + rect.h);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

// localStorage mirror: annotations render instantly / offline, Postgres is
// the source of truth once the list query lands.
const MIRROR_PREFIX = 'dockflow-pdf-annotations:';

export function loadAnnotationMirror(fileKey: string): PdfAnnotation[] {
  try {
    const raw = localStorage.getItem(MIRROR_PREFIX + fileKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PdfAnnotation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAnnotationMirror(fileKey: string, annotations: PdfAnnotation[]): void {
  try {
    localStorage.setItem(MIRROR_PREFIX + fileKey, JSON.stringify(annotations));
  } catch {
    // Quota / private mode: mirror is best-effort.
  }
}

// ---------------------------------------------------------------------------
// tRPC client shape
// ---------------------------------------------------------------------------

/**
 * The `pdf` router is wired into AppRouter by the integrator
 * (see /tmp/pdf-integration.md). Until then `useTRPCClient()` has no typed
 * `pdf` namespace, so the panel talks through this structural type; once
 * wired, the cast is a no-op and shapes already match the router.
 */
export interface PdfTrpcClient {
  pdf: {
    annotations: {
      list: { query: (input: { fileKey: string }) => Promise<PdfAnnotation[]> };
      create: {
        mutate: (input: {
          fileKey: string;
          page: number;
          type: 'highlight' | 'note';
          rects: PdfRect[];
          rotation: 0 | 90 | 180 | 270;
          color: string;
          text: string;
        }) => Promise<PdfAnnotation>;
      };
      update: {
        mutate: (input: { id: number; color?: string; text?: string }) => Promise<PdfAnnotation>;
      };
      delete: { mutate: (input: { id: number }) => Promise<{ deleted: boolean }> };
    };
    readFile: {
      query: (input: {
        path: string;
      }) => Promise<{ path: string; dataBase64: string; bytes: number }>;
    };
    upload: {
      mutate: (input: {
        name: string;
        dataBase64: string;
      }) => Promise<{ path: string; bytes: number }>;
    };
  };
}

export function asPdfClient(client: unknown): PdfTrpcClient {
  return client as PdfTrpcClient;
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// ---------------------------------------------------------------------------
// Keybinding dispatch
// ---------------------------------------------------------------------------

export type PdfCommandAction =
  | 'search'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'rotate'
  | 'highlight'
  | 'note'
  | 'next-page'
  | 'prev-page'
  | 'presentation';

const commandHandlers = new Map<string, (action: PdfCommandAction) => void>();

/** Each PdfPanel instance registers its handler under its Dockview panel id;
 * the single global keybinding dispatches to the *active* panel only. */
export function registerPdfCommandHandler(
  panelId: string,
  handler: (action: PdfCommandAction) => void,
): () => void {
  commandHandlers.set(panelId, handler);
  return () => {
    if (commandHandlers.get(panelId) === handler) commandHandlers.delete(panelId);
  };
}

export function runPdfCommand(action: PdfCommandAction): boolean {
  const active = useAppStore.getState().activePanelId;
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
