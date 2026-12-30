/** Extracted from ../PdfPanel.tsx (ratchet split): PDF document, page rendering and annotation state hook (part 1). Behavior preserved verbatim. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { toast } from '@dockflow/lib/components/ui/toast';
import { focusOmnibar, useOmnibarContribution } from '@dockflow/lib/omnibar';
import { endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { useSetting } from '@dockflow/lib/settings';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { FileTextIcon } from 'lucide-animated';
import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PdfSidebarTab } from '@/components/pdf/PdfSidebar';
import { wrappedAnimatedIcon } from '@/components/pdf/wrapped-animated-icon';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { base64ToBytes } from '@/lib/base64-to-bytes';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { focusOmnibar } from '@/lib/focus-omnibar';
import { loadAnnotationMirror } from '@/lib/load-annotation-mirror';
import { loadOutline } from '@/lib/load-outline';
import { loadPdfDocument } from '@/lib/load-pdf-document';
import { pageSize } from '@/lib/page-size';
import type { PdfAnnotation, PdfRect, PdfSource } from '@/lib/pdf';
import type { PDFDocumentProxy, PdfOutlineItem, PdfSearchMatch } from '@/lib/pdf-engine';
import { pdfFileKey } from '@/lib/pdf-file-key';
import { pdfSourceTitle } from '@/lib/pdf-source-title';
import { endpointUrl } from '@/lib/remote-servers/endpoint-url';
import { saveAnnotationMirror } from '@/lib/save-annotation-mirror';
import { searchPdf } from '@/lib/search-pdf';
import { type AppClient, useTRPCClient } from '@/lib/trpc';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * PDF panel.
 *
 * - Generic panel (`pdf`): empty state with upload / URL / workspace-path
 *   openers, plus the browser handoff — it listens for
 *   `dockflow:open-pdf` ({url} | {path}).
 * - Per-file panel (`pdf:<path>`, component `pdf-file`): fixed workspace
 *   file, mirroring EditorPanel's `editor:<path>` pattern.
 *
 * Bytes come from `GET /api/pdf/file` / `GET /api/pdf/proxy`
 * (packages/server/src/pdf.ts `handlePdfRequest`) with tRPC/direct-fetch fallbacks
 * so the panel works before those routes are wired in server/index.ts.
 * Tools live in the global toolbar via toolbar contributions; the panel
 * is content-only (search bar is transient content UI).
 */

export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';
export const DEFAULT_PAGE = { width: 612, height: 792 };
export function clampScale(scale: number): number {
  return Math.min(8, Math.max(0.1, scale));
}

async function fetchBytes(source: PdfSource, client: PdfApi): Promise<Uint8Array> {
  if (source.kind === 'file') return new Uint8Array(source.data);
  if (source.kind === 'path') {
    try {
      const response = await fetch(
        endpointUrl(`/api/pdf/file?path=${encodeURIComponent(source.path)}`),
        {
          credentials: 'include',
        },
      );
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
      if (response.status !== 404) {
        const body = (await response.json().catch((error) => {
          ignoreCaughtError(
            'parse pdf error response',
            error,
            'a non-JSON error body falls back to the status message',
          );
          return null;
        })) as {
          error?: string | undefined;
        } | null;
        throw new Error(body?.error ?? `Could not open ${source.path} (${response.status})`);
      }
    } catch (error) {
      if (error instanceof Error && !/fetch|network/i.test(error.message)) throw error;
      // Route not wired / offline: fall through to the tRPC fallback.
    }
    const result = await client.readFile({ path: source.path });
    return base64ToBytes(result.dataBase64);
  }
  // URL: server proxy first (no CORS), direct fetch as fallback.
  let proxyError: Error | null = null;
  try {
    const response = await fetch(
      endpointUrl(`/api/pdf/proxy?url=${encodeURIComponent(source.url)}`),
      {
        credentials: 'include',
      },
    );
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
    if (response.status !== 404) {
      const body = (await response.json().catch((error) => {
        ignoreCaughtError(
          'parse pdf proxy error response',
          error,
          'a non-JSON error body falls back to the status message',
        );
        return null;
      })) as {
        error?: string | undefined;
      } | null;
      proxyError = new Error(body?.error ?? `Proxy returned ${response.status}`);
    }
  } catch {
    // fall through to direct
  }
  try {
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`Remote server returned ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw proxyError ?? (error instanceof Error ? error : new Error('Could not fetch PDF'));
  }
}
export interface NoteDraft {
  page: number;
  point: { x: number; y: number };
  text: string;
  /** Existing annotation being edited, when set. */
  annotation?: PdfAnnotation;
}

export function usePdfViewerCore({
  panelId,
  source,
  onOpenSource,
  onBytesChange,
  onDocReady,
  fileKeyOverride,
  pageOverlay,
}: {
  panelId: string;
  source: PdfSource;
  /** Generic panel only: swap the displayed document. */
  onOpenSource?: ((source: PdfSource) => void) | undefined;
  /** Document panel: current PDF bytes (tools drawer operates on them). */
  onBytesChange?: ((bytes: Uint8Array) => void) | undefined;
  /** Document panel: loaded pdf.js doc (text extraction). */
  onDocReady?: ((doc: PDFDocumentProxy | null) => void) | undefined;
  /** Keep annotations keyed to the original file after in-panel edits. */
  fileKeyOverride?: string | undefined;
  /** Per-page overlay (redact drawing) rendered above the text layer. */
  pageOverlay?: ((page: number) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  const host = getDocumentHost();
  const { data: session } = host.useSession();
  const pdfClient = host.usePdfApi();

  const defaultZoomSetting = useSetting<unknown>('document.pdfDefaultZoom');
  const invertSetting = useSetting<unknown>('document.pdfInvertInDarkMode');
  const resolvedTheme = useResolvedTheme();

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(
    defaultZoomSetting === 'fit-page' ? 'fit-page' : 'fit-width',
  );
  const [customScale, setCustomScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [invertOverride, setInvertOverride] = useState<boolean | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => readScopedMirror('dockflow-pdf-sidebar') !== 'closed',
  );
  const [sidebarTab, setSidebarTab] = useState<PdfSidebarTab>('thumbnails');
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });
  const [sizesVersion, setSizesVersion] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PdfSearchMatch[]>([]);
  const [activeMatch, setActiveMatch] = useState(0);
  const [searching, setSearching] = useState(false);
  const [highlightColor, setHighlightColor] = useState('yellow');
  const [notePlacement, setNotePlacement] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<{
    submit: (password: string) => void;
    incorrect: boolean;
  } | null>(null);
  const [passwordValue, setPasswordValue] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null);
  const pageElements = useRef(new Map<number, HTMLDivElement>());
  const pageSizes = useRef(new Map<string, { width: number; height: number }>());
  const searchToken = useRef(0);
  const tempId = useRef(-1);

  const invert = invertOverride ?? (invertSetting === true && resolvedTheme === 'dark');
  const title = pdfSourceTitle(source);

  // ---- document loading ---------------------------------------------------
  // An Effect Event: reloads are triggered by the source only; the
  // client/callbacks read at load time are the latest without their
  // identity (inline callbacks from the document panel) reloading it.
  const loadDocument = useEffectEvent(() => {
    let cancelled = false;
    let destroy: (() => Promise<void>) | null = null;
    setLoading(true);
    setLoadError(null);
    setDoc(null);
    setCurrentPage(1);
    setRotation(0);
    setSearchMatches([]);
    setSearchQuery('');
    pageSizes.current.clear();
    void (async () => {
      try {
        const [bytes, computedKey] = await Promise.all([
          fetchBytes(source, pdfClient),
          pdfFileKey(source),
        ]);
        const key = fileKeyOverride ?? computedKey;
        if (cancelled) return;
        bytesRef.current = bytes;
        onBytesChange?.(bytes);
        setFileKey(key);
        setAnnotations(loadAnnotationMirror(key));
        const loaded = await loadPdfDocument(bytes, (submit, reason) => {
          // reason 1 = need password, 2 = incorrect password.
          setPasswordValue('');
          setPasswordPrompt({ submit, incorrect: reason === 2 });
        });
        destroy = loaded.destroy;
        if (cancelled) {
          await loaded.destroy();
          return;
        }
        setPasswordPrompt(null);
        setDoc(loaded.doc);
        onDocReady?.(loaded.doc);
        setNumPages(loaded.doc.numPages);
        const first = await pageSize(loaded.doc, 1, 0);
        pageSizes.current.set('1:0', first);
        setSizesVersion((version) => version + 1);
        setLoading(false);
        fireAndForget(
          'load pdf outline',
          loadOutline(loaded.doc).then((items) => {
            if (!cancelled) setOutline(items);
          }),
        );
        // Annotations: Postgres is source of truth, mirror is the fallback.
        try {
          const rows = await pdfClient.annotationsList({ fileKey: key });
          if (!cancelled) {
            setAnnotations(rows);
            saveAnnotationMirror(key, rows);
          }
        } catch {
          // Router/DB not wired yet: keep the localStorage mirror.
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error : new Error('Could not open PDF'));
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      fireAndForget('destroy pdf document', destroy?.());
    };
  });
  useEffect(() => {
    void source; // trigger only: the event reads the latest source
    return loadDocument();
  }, [source]);

  // ---- sizing / zoom ------------------------------------------------------
  useEffect(() => {
    void [doc]; // trigger only: doc dep re-attaches observer once the scroll container mounts
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setContainerSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    setContainerSize({ width: element.clientWidth, height: element.clientHeight });
    return () => observer.disconnect();
  }, [doc]);

  const sizeFor = useCallback(
    (page: number): { width: number; height: number } => {
      void sizesVersion;
      return (
        pageSizes.current.get(`${page}:${rotation}`) ??
        pageSizes.current.get(`1:${rotation}`) ??
        pageSizes.current.get('1:0') ??
        DEFAULT_PAGE
      );
    },
    [rotation, sizesVersion],
  );

  const referenceSize = sizeFor(currentPage);
  const fitWidthScale = clampScale((containerSize.width - 48) / referenceSize.width);
  const fitPageScale = clampScale(
    Math.min(
      (containerSize.width - 48) / referenceSize.width,
      (containerSize.height - 32) / referenceSize.height,
    ),
  );
  const scale =
    zoomMode === 'fit-width' ? fitWidthScale : zoomMode === 'fit-page' ? fitPageScale : customScale;

  const setZoom = useCallback((next: number) => {
    setCustomScale(clampScale(next));
    setZoomMode('custom');
  }, []);

  // Ctrl/cmd-wheel zoom (also trackpad pinch, which reports ctrlKey).
  useEffect(() => {
    void [doc]; // trigger only: doc dep re-attaches listener once the scroll container mounts
    const element = scrollRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom(scale * Math.exp(-event.deltaY * 0.002));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [scale, setZoom, doc]);

  const onPageSize = useCallback(
    (page: number, width: number, height: number) => {
      const key = `${page}:${rotation}`;
      const existing = pageSizes.current.get(key);
      if (
        !existing ||
        Math.abs(existing.width - width) > 0.5 ||
        Math.abs(existing.height - height) > 0.5
      ) {
        pageSizes.current.set(key, { width, height });
        setSizesVersion((version) => version + 1);
      }
    },
    [rotation],
  );

  // ---- navigation ---------------------------------------------------------
  const jumpToPage = useCallback(
    (page: number) => {
      const target = Math.min(Math.max(1, page), Math.max(1, numPages));
      setCurrentPage(target);
      pageElements.current.get(target)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    [numPages],
  );

  const onScroll = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const probe = container.scrollTop + 140;
    let current = 1;
    for (const [page, element] of pageElements.current) {
      if (element.offsetTop <= probe) current = Math.max(current, page);
    }
    setCurrentPage(current);
  }, []);

  const registerElement = useCallback((page: number, element: HTMLDivElement | null) => {
    if (element) pageElements.current.set(page, element);
    else pageElements.current.delete(page);
  }, []);

  // ---- annotations --------------------------------------------------------
  const persistAnnotations = useCallback(
    (next: PdfAnnotation[]) => {
      setAnnotations(next);
      if (fileKey) saveAnnotationMirror(fileKey, next);
    },
    [fileKey],
  );

  const createAnnotation = useCallback(
    async (input: { page: number; type: 'highlight' | 'note'; rects: PdfRect[]; text: string }) => {
      if (!fileKey) return;
      const optimistic: PdfAnnotation = {
        id: tempId.current--,
        fileKey,
        page: input.page,
        type: input.type,
        rects: input.rects,
        rotation,
        color: highlightColor,
        text: input.text,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      persistAnnotations([...annotations, optimistic]);
      try {
        const saved = await pdfClient.annotationsCreate({
          fileKey,
          page: input.page,
          type: input.type,
          rects: input.rects,
          rotation: rotation as 0 | 90 | 180 | 270,
          color: highlightColor,
          text: input.text,
        });
        setAnnotations((prev) => {
          const next = prev.map((entry) => (entry.id === optimistic.id ? saved : entry));
          saveAnnotationMirror(fileKey, next);
          return next;
        });
      } catch {
        // Local-only until the router/DB is wired; mirror keeps it.
        toast.add({
          title: t('pdf.annotationLocalOnly', 'Annotation saved locally'),
          description: t(
            'pdf.annotationLocalOnlyHint',
            'Server storage unavailable; kept in this browser.',
          ),
        });
      }
    },
    [annotations, fileKey, highlightColor, pdfClient, persistAnnotations, rotation, t],
  );

  const deleteAnnotation = useCallback(
    async (annotation: PdfAnnotation) => {
      persistAnnotations(annotations.filter((entry) => entry.id !== annotation.id));
      if (annotation.id > 0) {
        try {
          await pdfClient.annotationsDelete({ id: annotation.id });
        } catch {
          // Already removed locally; server copy will resurface on reload.
        }
      }
    },
    [annotations, pdfClient, persistAnnotations],
  );

  /** Highlight the current text selection (one annotation per page touched). */
  const highlightSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      toast.add({ title: t('pdf.selectTextFirst', 'Select some text first') });
      return;
    }
    const range = selection.getRangeAt(0);
    const root = rootRef.current;
    if (!root?.contains(range.commonAncestorContainer)) return;
    const pageElementsList = [...root.querySelectorAll<HTMLElement>('[data-pdf-page]')];
    const byPage = new Map<number, PdfRect[]>();
    for (const clientRect of range.getClientRects()) {
      if (clientRect.width < 1 || clientRect.height < 1) continue;
      const centerX = clientRect.left + clientRect.width / 2;
      const centerY = clientRect.top + clientRect.height / 2;
      const pageElement = pageElementsList.find((element) => {
        const bounds = element.getBoundingClientRect();
        return (
          centerX >= bounds.left &&
          centerX <= bounds.right &&
          centerY >= bounds.top &&
          centerY <= bounds.bottom
        );
      });
      if (!pageElement) continue;
      const bounds = pageElement.getBoundingClientRect();
      const page = Number(pageElement.dataset.pdfPage);
      const rect: PdfRect = {
        x: (clientRect.left - bounds.left) / bounds.width,
        y: (clientRect.top - bounds.top) / bounds.height,
        w: clientRect.width / bounds.width,
        h: clientRect.height / bounds.height,
      };
      byPage.set(page, [...(byPage.get(page) ?? []), rect]);
    }
    if (byPage.size === 0) return;
    const text = selection.toString().trim();
    for (const [page, rects] of byPage) {
      fireAndForget(
        'create pdf annotation',
        createAnnotation({ page, type: 'highlight', rects, text }),
      );
    }
    selection.removeAllRanges();
  }, [createAnnotation, t]);

  const saveNoteDraft = useCallback(async () => {
    if (!noteDraft) return;
    const draft = noteDraft;
    setNoteDraft(null);
    if (draft.annotation) {
      const updated = { ...draft.annotation, text: draft.text };
      persistAnnotations(annotations.map((entry) => (entry.id === updated.id ? updated : entry)));
      if (updated.id > 0) {
        try {
          await pdfClient.annotationsUpdate({ id: updated.id, text: draft.text });
        } catch {
          // local mirror stands
        }
      }
      return;
    }
    await createAnnotation({
      page: draft.page,
      type: 'note',
      rects: [{ x: draft.point.x, y: draft.point.y, w: 0, h: 0 }],
      text: draft.text,
    });
  }, [annotations, createAnnotation, noteDraft, pdfClient, persistAnnotations]);

  // ---- search -------------------------------------------------------------
  const runSearch = useCallback(
    async (query: string) => {
      if (!doc) return;
      const token = ++searchToken.current;
      if (!query.trim()) {
        setSearchMatches([]);
        setSearching(false);
        return;
      }
      setSearching(true);
      const matches = await searchPdf(
        doc,
        query.trim(),
        rotation,
        () => searchToken.current !== token,
      );
      if (searchToken.current !== token) return;
      setSearchMatches(matches);
      setActiveMatch(0);
      setSearching(false);
      const firstMatch = matches[0];
      if (firstMatch) jumpToPage(firstMatch.page);
    },
    [doc, jumpToPage, rotation],
  );

  useEffect(() => {
    if (!searchOpen) return;
    const timer = setTimeout(() => void runSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen, runSearch]);

  const stepMatch = useCallback(
    (direction: 1 | -1) => {
      if (searchMatches.length === 0) return;
      const next = (activeMatch + direction + searchMatches.length) % searchMatches.length;
      setActiveMatch(next);
      const match = searchMatches[next];
      if (match) jumpToPage(match.page);
    },
    [activeMatch, jumpToPage, searchMatches],
  );

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    // Prefer the shell omnibar (PDF contribution below); fall back to the
    // in-panel search input when the omnibar placement is hidden.
    if (!focusOmnibar()) {
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      });
    }
  }, []);

  // Omnibar contribution: while a PDF tab is active the shell omnibar is
  // the document search box. Typing highlights matches live (same state
  // as the in-panel bar, which keeps the match count + prev/next), Enter
  // finds next, suggestions jump to a match or outline entry.
  useOmnibarContribution(
    panelId,
    doc
      ? {
          placeholder: t('omnibar.pdfPlaceholder', 'Search in document…'),
          modeLabel: t('pdf.title', 'PDF'),
          icon: wrappedAnimatedIcon(FileTextIcon),
          value: searchQuery,
          inputType: 'search',
          selectOnFocus: true,
          submitLabel: t('pdf.nextMatch', 'Next match'),
          emptySuggestionsLabel: t('pdf.noResults', 'No results'),
          onChange: (value) => {
            setSearchQuery(value);
            setSearchOpen(true);
          },
          onSubmit: (value) => {
            setSearchOpen(true);
            if (value.trim() && value.trim() === searchQuery.trim() && searchMatches.length > 0) {
              stepMatch(1);
            } else {
              setSearchQuery(value);
              fireAndForget('run pdf search', runSearch(value));
            }
          },
          suggestions: (query) => {
            const needle = query.trim().toLowerCase();
            if (!needle) return [];
            const matchSuggestions = searchMatches.slice(0, 8).map((match, index) => ({
              id: `pdf-match:${index}:${match.page}`,
              label: match.snippet || query,
              description: t('pdf.pageOf', {
                page: match.page,
                defaultValue: `Page ${match.page}`,
              }),
              group: t('pdf.matches', 'Matches'),
              onSelect: () => {
                setActiveMatch(index);
                jumpToPage(match.page);
              },
            }));
            const outlineSuggestions: Array<{
              id: string;
              label: string;
              description: string;
              group: string;
              onSelect: () => void;
            }> = [];
            const walk = (items: PdfOutlineItem[]) => {
              for (const item of items) {
                if (
                  item.page !== null &&
                  item.title.toLowerCase().includes(needle) &&
                  outlineSuggestions.length < 6
                ) {
                  const page = item.page;
                  outlineSuggestions.push({
                    id: `pdf-outline:${page}:${item.title}`,
                    label: item.title,
                    description: t('pdf.pageOf', { page, defaultValue: `Page ${page}` }),
                    group: t('pdf.outline', 'Outline'),
                    onSelect: () => jumpToPage(page),
                  });
                }
                walk(item.items);
              }
            };
            walk(outline);
            return [...matchSuggestions, ...outlineSuggestions];
          },
        }
      : null,
  );

  // ---- document actions ---------------------------------------------------
  const download = useCallback(() => {
    const bytes = bytesRef.current;
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = title.toLowerCase().endsWith('.pdf') ? title : `${title}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, [title]);

  const print = useCallback(() => {
    const bytes = bytesRef.current;
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
    const frame = document.createElement('iframe');
    frame.className = 'dockflow-pdf-printing';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.src = url;
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        window.open(url, '_blank', 'noopener');
      }
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(url);
      }, 60_000);
    };
    document.body.appendChild(frame);
  }, []);

  const presentation = useCallback(async () => {
    const root = rootRef.current;
    if (!root) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch((error) => {
        ignoreCaughtError(
          'exit pdf fullscreen',
          error,
          'a denied fullscreen exit leaves presentation mode as-is',
        );
        return undefined;
      });
      return;
    }
    setZoomMode('fit-page');
    await root.requestFullscreen().catch((error) => {
      ignoreCaughtError(
        'enter pdf fullscreen',
        error,
        'a denied fullscreen request leaves the panel windowed',
      );
      return undefined;
    });
    root.focus();
  }, []);
  return {
    t,
    session,
    pdfClient,
    doc,
    numPages,
    outline,
    loadError,
    loading,
    annotations,
    currentPage,
    zoomMode,
    setZoomMode,
    customScale,
    rotation,
    setRotation,
    setInvertOverride,
    sidebarOpen,
    setSidebarOpen,
    sidebarTab,
    setSidebarTab,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    searchMatches,
    activeMatch,
    searching,
    highlightColor,
    setHighlightColor,
    notePlacement,
    setNotePlacement,
    noteDraft,
    setNoteDraft,
    passwordPrompt,
    passwordValue,
    setPasswordValue,
    isFullscreen,
    setIsFullscreen,
    rootRef,
    scrollRef,
    searchInputRef,
    fileInputRef,
    invert,
    title,
    sizeFor,
    scale,
    setZoom,
    onPageSize,
    jumpToPage,
    onScroll,
    registerElement,
    deleteAnnotation,
    highlightSelection,
    saveNoteDraft,
    stepMatch,
    openSearch,
    download,
    print,
    presentation,
    panelId,
    onOpenSource,
    pageOverlay,
  };
}
