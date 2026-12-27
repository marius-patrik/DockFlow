import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ContrastIcon,
  CopyIcon,
  DownloadIcon,
  ExpandIcon,
  FileTextIcon,
  FolderOpenIcon,
  LinkIcon,
  LoaderCircleIcon,
  LockIcon,
  MessageSquareIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PenToolIcon,
  RotateCwIcon,
  SearchIcon,
  UploadIcon,
  XIcon,
} from 'lucide-animated';
import { Printer, ZoomIn, ZoomOut } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  HoverAnimatedIcon,
  toolbarAnimatedIcon,
  wrappedAnimatedIcon,
} from '@/components/pdf/animated-icon';
import { type PageSearchHighlight, PdfPage } from '@/components/pdf/PdfPage';
import { PdfSidebar, type PdfSidebarTab } from '@/components/pdf/PdfSidebar';
import '@/components/pdf/pdf.css';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { writeClipboardText } from '@/lib/clipboard';
import { runDocumentCommand } from '@/lib/document';
import { useKeyCommand } from '@/lib/keybindings';
import { focusOmnibar, useOmnibarContribution } from '@/lib/omnibar';
import {
  asPdfClient,
  base64ToBytes,
  bytesToBase64,
  highlightColorCss,
  loadAnnotationMirror,
  OPEN_PDF_EVENT,
  type OpenPdfDetail,
  PDF_HIGHLIGHT_COLORS,
  PDF_PANEL_ID,
  type PdfAnnotation,
  type PdfCommandAction,
  type PdfRect,
  type PdfSource,
  pdfFileKey,
  pdfPanelId,
  pdfSourceTitle,
  registerPdfCommandHandler,
  runPdfCommand,
  saveAnnotationMirror,
  takePendingPdfSource,
} from '@/lib/pdf';
import {
  loadOutline,
  loadPdfDocument,
  type PDFDocumentProxy,
  type PdfOutlineItem,
  type PdfSearchMatch,
  pageSize,
  searchPdf,
} from '@/lib/pdf-engine';
import { useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * PDF panel.
 *
 * - Generic panel (`pdf`): empty state with upload / URL / workspace-path
 *   openers, plus the browser handoff — it listens for
 *   `dockflow:open-pdf` ({url} | {path}) and consumes the pending source
 *   stashed by `openPdf()` in `@/lib/pdf` on mount.
 * - Per-file panel (`pdf:<path>`, component `pdf-file`): fixed workspace
 *   file, mirroring EditorPanel's `editor:<path>` pattern.
 *
 * Bytes come from `GET /api/pdf/file` / `GET /api/pdf/proxy`
 * (src/server/pdf.ts `handlePdfRequest`) with tRPC/direct-fetch fallbacks
 * so the panel works before those routes are wired in server/index.ts.
 * Tools live in the titlebar via toolbar contributions; the slim in-panel
 * bar is viewer chrome (page/zoom), like ChatPanel's composer.
 */

type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

const DEFAULT_PAGE = { width: 612, height: 792 };
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

function clampScale(scale: number): number {
  return Math.min(8, Math.max(0.1, scale));
}

async function fetchBytes(
  source: PdfSource,
  client: ReturnType<typeof asPdfClient>,
): Promise<Uint8Array> {
  if (source.kind === 'file') return new Uint8Array(source.data);
  if (source.kind === 'path') {
    try {
      const response = await fetch(`/api/pdf/file?path=${encodeURIComponent(source.path)}`, {
        credentials: 'include',
      });
      if (response.ok) return new Uint8Array(await response.arrayBuffer());
      if (response.status !== 404) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Could not open ${source.path} (${response.status})`);
      }
    } catch (error) {
      if (error instanceof Error && !/fetch|network/i.test(error.message)) throw error;
      // Route not wired / offline: fall through to the tRPC fallback.
    }
    const result = await client.pdf.readFile.query({ path: source.path });
    return base64ToBytes(result.dataBase64);
  }
  // URL: server proxy first (no CORS), direct fetch as fallback.
  let proxyError: Error | null = null;
  try {
    const response = await fetch(`/api/pdf/proxy?url=${encodeURIComponent(source.url)}`, {
      credentials: 'include',
    });
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
    if (response.status !== 404) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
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

interface NoteDraft {
  page: number;
  point: { x: number; y: number };
  text: string;
  /** Existing annotation being edited, when set. */
  annotation?: PdfAnnotation;
}

export function PdfViewer({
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
  onOpenSource?: (source: PdfSource) => void;
  /** Document panel: current PDF bytes (tools drawer operates on them). */
  onBytesChange?: (bytes: Uint8Array) => void;
  /** Document panel: loaded pdf.js doc (text extraction). */
  onDocReady?: (doc: PDFDocumentProxy | null) => void;
  /** Keep annotations keyed to the original file after in-panel edits. */
  fileKeyOverride?: string;
  /** Per-page overlay (redact drawing) rendered above the text layer. */
  pageOverlay?: (page: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const trpcClient = useTRPCClient();
  const pdfClient = useMemo(() => asPdfClient(trpcClient), [trpcClient]);

  const defaultZoomSetting = useSetting<unknown>('document.pdfDefaultZoom');
  const invertSetting = useSetting<unknown>('document.pdfInvertInDarkMode');
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomMode, setZoomMode] = useState<ZoomMode>(
    defaultZoomSetting === 'fit-page' ? 'fit-page' : 'fit-width',
  );
  const [customScale, setCustomScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [invertOverride, setInvertOverride] = useState<boolean | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('dockflow-pdf-sidebar') !== 'closed',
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload per source only; pdfClient identity is not a real dependency
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => Promise<void>) | null = null;
    setLoading(true);
    setLoadError(null);
    setDoc(null);
    setCurrentPage(1);
    setPageInput('1');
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
        void loadOutline(loaded.doc).then((items) => {
          if (!cancelled) setOutline(items);
        });
        // Annotations: Postgres is source of truth, mirror is the fallback.
        try {
          const rows = await pdfClient.pdf.annotations.list.query({ fileKey: key });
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
      void destroy?.();
    };
  }, [source]);

  // ---- sizing / zoom ------------------------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: doc dep re-attaches observer once the scroll container mounts
  useEffect(() => {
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: doc dep re-attaches listener once the scroll container mounts
  useEffect(() => {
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
      setPageInput(String(target));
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
    setCurrentPage((prev) => {
      if (prev !== current) setPageInput(String(current));
      return current;
    });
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
        const saved = await pdfClient.pdf.annotations.create.mutate({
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
          await pdfClient.pdf.annotations.delete.mutate({ id: annotation.id });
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
      void createAnnotation({ page, type: 'highlight', rects, text });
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
          await pdfClient.pdf.annotations.update.mutate({ id: updated.id, text: draft.text });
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
      if (matches.length > 0) jumpToPage(matches[0].page);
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
      jumpToPage(searchMatches[next].page);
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
              void runSearch(value);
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
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    setZoomMode('fit-page');
    await root.requestFullscreen().catch(() => undefined);
    root.focus();
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const uploadFile = useCallback(
    async (file: File) => {
      const data = await file.arrayBuffer();
      const bytes = new Uint8Array(data);
      // Prefer storing into workspace uploads/ so the doc gets a stable
      // path (annotations keyed by path); object-URL-style in-memory
      // fallback when the router is not wired / upload fails.
      try {
        const result = await pdfClient.pdf.upload.mutate({
          name: file.name,
          dataBase64: bytesToBase64(bytes),
        });
        toast.add({ title: t('pdf.uploaded', 'Uploaded'), description: result.path });
        if (onOpenSource) onOpenSource({ kind: 'path', path: result.path });
        else
          window.dispatchEvent(new CustomEvent(OPEN_PDF_EVENT, { detail: { path: result.path } }));
      } catch {
        if (onOpenSource) onOpenSource({ kind: 'file', name: file.name, data });
        else toast.add({ title: t('pdf.uploadFailed', 'Upload failed') });
      }
    },
    [onOpenSource, pdfClient, t],
  );

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-pdf-sidebar', open ? 'closed' : 'open');
      return !open;
    });
  }, []);

  // ---- keybindings --------------------------------------------------------
  const handleCommand = useCallback(
    (action: PdfCommandAction) => {
      switch (action) {
        case 'search':
          openSearch();
          break;
        case 'zoom-in':
          setZoom(scale * 1.2);
          break;
        case 'zoom-out':
          setZoom(scale / 1.2);
          break;
        case 'zoom-reset':
          setZoomMode('fit-width');
          break;
        case 'rotate':
          setRotation((value) => (value + 90) % 360);
          break;
        case 'highlight':
          highlightSelection();
          break;
        case 'note':
          setNotePlacement(true);
          toast.add({ title: t('pdf.clickToPlaceNote', 'Click on the page to place a note') });
          break;
        case 'next-page':
          jumpToPage(currentPage + 1);
          break;
        case 'prev-page':
          jumpToPage(currentPage - 1);
          break;
        case 'presentation':
          void presentation();
          break;
      }
    },
    [currentPage, highlightSelection, jumpToPage, openSearch, presentation, scale, setZoom, t],
  );

  useEffect(() => registerPdfCommandHandler(panelId, handleCommand), [panelId, handleCommand]);

  useKeyCommand({
    id: 'pdf.search',
    label: 'Search in PDF',
    category: 'PDF',
    defaultBinding: 'mod+f',
    handler: () => {
      if (!runPdfCommand('search')) runDocumentCommand('find');
    },
  });
  useKeyCommand({
    id: 'pdf.zoom-in',
    label: 'PDF zoom in',
    category: 'PDF',
    defaultBinding: 'mod+=',
    handler: () => runPdfCommand('zoom-in'),
  });
  useKeyCommand({
    id: 'pdf.zoom-out',
    label: 'PDF zoom out',
    category: 'PDF',
    defaultBinding: 'mod+-',
    handler: () => runPdfCommand('zoom-out'),
  });
  useKeyCommand({
    id: 'pdf.zoom-fit',
    label: 'PDF fit width',
    category: 'PDF',
    defaultBinding: 'mod+0',
    handler: () => runPdfCommand('zoom-reset'),
  });
  useKeyCommand({
    id: 'pdf.rotate',
    label: 'Rotate PDF page',
    category: 'PDF',
    defaultBinding: 'mod+shift+r',
    handler: () => runPdfCommand('rotate'),
  });
  useKeyCommand({
    id: 'pdf.highlight',
    label: 'Highlight PDF selection',
    category: 'PDF',
    defaultBinding: 'mod+shift+h',
    handler: () => runPdfCommand('highlight'),
  });
  useKeyCommand({
    id: 'pdf.note',
    label: 'Add PDF note',
    category: 'PDF',
    defaultBinding: 'mod+shift+n',
    handler: () => runPdfCommand('note'),
  });
  useKeyCommand({
    id: 'pdf.presentation',
    label: 'PDF presentation mode',
    category: 'PDF',
    defaultBinding: 'mod+shift+p',
    handler: () => runPdfCommand('presentation'),
  });

  // ---- toolbar contributions ----------------------------------------------
  const zoomLabel = `${Math.round(scale * 100)}%`;
  useToolbarContributions(panelId, {
    menus: {
      file: [
        ...(onOpenSource
          ? [
              {
                id: 'pdf.open',
                label: t('pdf.open', 'Open PDF…'),
                icon: toolbarAnimatedIcon(FolderOpenIcon),
                onSelect: () => fileInputRef.current?.click(),
              },
            ]
          : []),
        {
          id: 'pdf.download',
          label: t('pdf.download', 'Download PDF'),
          icon: toolbarAnimatedIcon(DownloadIcon),
          disabled: !doc,
          separatorBefore: Boolean(onOpenSource),
          onSelect: download,
        },
        {
          id: 'pdf.print',
          label: t('pdf.print', 'Print PDF'),
          icon: Printer,
          disabled: !doc,
          shortcut: '⌘P',
          onSelect: print,
        },
      ],
      edit: [
        {
          id: 'pdf.highlight',
          label: t('pdf.highlightSelection', 'Highlight selection'),
          icon: toolbarAnimatedIcon(PenToolIcon),
          shortcut: '⇧⌘H',
          disabled: !doc,
          onSelect: highlightSelection,
        },
        {
          id: 'pdf.note',
          label: t('pdf.addNote', 'Add sticky note'),
          icon: toolbarAnimatedIcon(MessageSquareIcon),
          shortcut: '⇧⌘N',
          disabled: !doc,
          onSelect: () => handleCommand('note'),
        },
        {
          id: 'pdf.copy-selection',
          label: t('pdf.copySelection', 'Copy selection'),
          icon: toolbarAnimatedIcon(CopyIcon),
          disabled: !doc,
          onSelect: () => {
            const text = window.getSelection()?.toString();
            if (text) void writeClipboardText(text, { source: 'PDF selection' });
          },
        },
      ],
      view: [
        {
          id: 'pdf.zoom-in',
          label: t('pdf.zoomIn', 'Zoom in'),
          icon: ZoomIn,
          shortcut: '⌘=',
          disabled: !doc,
          onSelect: () => handleCommand('zoom-in'),
        },
        {
          id: 'pdf.zoom-out',
          label: t('pdf.zoomOut', 'Zoom out'),
          icon: ZoomOut,
          shortcut: '⌘-',
          disabled: !doc,
          onSelect: () => handleCommand('zoom-out'),
        },
        {
          id: 'pdf.fit-width',
          label: t('pdf.fitWidth', 'Fit width'),
          icon: toolbarAnimatedIcon(ExpandIcon),
          checked: zoomMode === 'fit-width',
          disabled: !doc,
          onSelect: () => setZoomMode('fit-width'),
        },
        {
          id: 'pdf.fit-page',
          label: t('pdf.fitPage', 'Fit page'),
          icon: toolbarAnimatedIcon(FileTextIcon),
          checked: zoomMode === 'fit-page',
          disabled: !doc,
          onSelect: () => setZoomMode('fit-page'),
        },
        {
          id: 'pdf.rotate',
          label: t('pdf.rotate', 'Rotate'),
          icon: toolbarAnimatedIcon(RotateCwIcon),
          shortcut: '⇧⌘R',
          disabled: !doc,
          separatorBefore: true,
          onSelect: () => handleCommand('rotate'),
        },
        {
          id: 'pdf.sidebar',
          label: sidebarOpen
            ? t('pdf.hideSidebar', 'Hide PDF sidebar')
            : t('pdf.showSidebar', 'Show PDF sidebar'),
          icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
          checked: sidebarOpen,
          onSelect: toggleSidebar,
        },
        {
          id: 'pdf.invert',
          label: t('pdf.invert', 'Invert page colours (dark mode)'),
          icon: toolbarAnimatedIcon(ContrastIcon),
          checked: invert,
          disabled: !doc,
          onSelect: () => setInvertOverride(!invert),
        },
        {
          id: 'pdf.presentation',
          label: t('pdf.presentation', 'Presentation mode'),
          icon: toolbarAnimatedIcon(ExpandIcon),
          shortcut: '⇧⌘P',
          disabled: !doc,
          onSelect: () => void presentation(),
        },
      ],
      panel: {
        label: 'PDF',
        items: [
          {
            id: 'pdf.search',
            label: t('pdf.search', 'Search in document'),
            icon: toolbarAnimatedIcon(SearchIcon),
            shortcut: '⌘F',
            disabled: !doc,
            onSelect: openSearch,
          },
          {
            id: 'pdf.prev-page',
            label: t('pdf.prevPage', 'Previous page'),
            icon: toolbarAnimatedIcon(ChevronLeftIcon),
            disabled: !doc || currentPage <= 1,
            onSelect: () => jumpToPage(currentPage - 1),
          },
          {
            id: 'pdf.next-page',
            label: t('pdf.nextPage', 'Next page'),
            icon: toolbarAnimatedIcon(ChevronRightIcon),
            disabled: !doc || currentPage >= numPages,
            onSelect: () => jumpToPage(currentPage + 1),
          },
          {
            id: 'pdf.annotations',
            label: t('pdf.annotations', 'Annotations'),
            icon: toolbarAnimatedIcon(MessageSquareIcon),
            disabled: !doc,
            separatorBefore: true,
            onSelect: () => {
              setSidebarTab('annotations');
              if (!sidebarOpen) toggleSidebar();
            },
          },
        ],
      },
    },
    actions: [
      {
        id: 'pdf.search',
        label: t('pdf.search', 'Search in document'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        disabled: !doc,
        onSelect: openSearch,
      },
      {
        id: 'pdf.zoom-out',
        label: t('pdf.zoomOut', 'Zoom out'),
        icon: ZoomOut,
        disabled: !doc,
        onSelect: () => handleCommand('zoom-out'),
      },
      {
        id: 'pdf.zoom-in',
        label: t('pdf.zoomIn', 'Zoom in'),
        icon: ZoomIn,
        disabled: !doc,
        onSelect: () => handleCommand('zoom-in'),
      },
      {
        id: 'pdf.highlight',
        label: t('pdf.highlightSelection', 'Highlight selection'),
        icon: toolbarAnimatedIcon(PenToolIcon),
        disabled: !doc,
        onSelect: highlightSelection,
      },
      {
        id: 'pdf.note',
        label: t('pdf.addNote', 'Add sticky note'),
        icon: toolbarAnimatedIcon(MessageSquareIcon),
        disabled: !doc,
        onSelect: () => handleCommand('note'),
      },
      {
        id: 'pdf.download',
        label: t('pdf.download', 'Download PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        disabled: !doc,
        onSelect: download,
      },
    ],
    context: [
      {
        id: 'pdf.highlight',
        label: t('pdf.highlightSelection', 'Highlight selection'),
        icon: toolbarAnimatedIcon(PenToolIcon),
        shortcut: '⇧⌘H',
        disabled: !doc,
        onSelect: highlightSelection,
      },
      {
        id: 'pdf.note',
        label: t('pdf.addNote', 'Add sticky note'),
        icon: toolbarAnimatedIcon(MessageSquareIcon),
        shortcut: '⇧⌘N',
        disabled: !doc,
        onSelect: () => handleCommand('note'),
      },
      {
        id: 'pdf.search',
        label: t('pdf.search', 'Search in document'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        disabled: !doc,
        separatorBefore: true,
        onSelect: openSearch,
      },
      {
        id: 'pdf.rotate',
        label: t('pdf.rotate', 'Rotate'),
        icon: toolbarAnimatedIcon(RotateCwIcon),
        disabled: !doc,
        onSelect: () => handleCommand('rotate'),
      },
      {
        id: 'pdf.download',
        label: t('pdf.download', 'Download PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        disabled: !doc,
        onSelect: download,
      },
      {
        id: 'pdf.print',
        label: t('pdf.print', 'Print PDF'),
        icon: Printer,
        disabled: !doc,
        onSelect: print,
      },
    ],
    status: doc
      ? [
          {
            id: 'pdf.status',
            label: `${title} · ${currentPage}/${numPages} · ${zoomLabel}`,
            icon: toolbarAnimatedIcon(FileTextIcon),
          },
        ]
      : [],
  });

  // ---- render ---------------------------------------------------------------
  if (!session) return <SignInRequired />;
  if (loadError) {
    if (isUnauthorized(loadError)) return <SignInRequired />;
    return (
      <PanelError
        title={t('pdf.openFailed', { title, defaultValue: `Could not open ${title}` })}
        error={loadError}
      />
    );
  }

  const highlightsByPage = new Map<number, PageSearchHighlight[]>();
  searchMatches.forEach((match, index) => {
    const entry = { rect: match.rect, rotation: match.rotation, active: index === activeMatch };
    highlightsByPage.set(match.page, [...(highlightsByPage.get(match.page) ?? []), entry]);
  });
  const annotationsByPage = new Map<number, PdfAnnotation[]>();
  for (const annotation of annotations) {
    annotationsByPage.set(annotation.page, [
      ...(annotationsByPage.get(annotation.page) ?? []),
      annotation,
    ]);
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: focusable viewer root handles page-nav keys and file drop
    <div
      ref={rootRef}
      data-context="pdf"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: viewer root takes keyboard focus for page nav / presentation
      tabIndex={0}
      className="flex h-full flex-col bg-(--main-background) outline-none"
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, [contenteditable="true"]')) return;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'p') {
          event.preventDefault();
          print();
          return;
        }
        switch (event.key) {
          case 'PageDown':
          case 'ArrowRight':
          case 'ArrowDown':
            if (isFullscreen || event.key === 'PageDown') {
              event.preventDefault();
              jumpToPage(currentPage + 1);
            }
            break;
          case 'PageUp':
          case 'ArrowLeft':
          case 'ArrowUp':
            if (isFullscreen || event.key === 'PageUp') {
              event.preventDefault();
              jumpToPage(currentPage - 1);
            }
            break;
          case ' ':
            if (isFullscreen) {
              event.preventDefault();
              jumpToPage(currentPage + (event.shiftKey ? -1 : 1));
            }
            break;
          case 'Home':
            jumpToPage(1);
            break;
          case 'End':
            jumpToPage(numPages);
            break;
          case 'Escape':
            setNotePlacement(false);
            setSearchOpen(false);
            break;
          default:
            break;
        }
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find(
          (entry) => entry.type === 'application/pdf' || entry.name.toLowerCase().endsWith('.pdf'),
        );
        if (file) void uploadFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void uploadFile(file);
          event.target.value = '';
        }}
      />
      {/* Viewer chrome: page / zoom / annotate controls. */}
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2 text-(--shell-foreground)">
        <Tip
          content={
            sidebarOpen
              ? t('pdf.hideSidebar', 'Hide PDF sidebar')
              : t('pdf.showSidebar', 'Show PDF sidebar')
          }
        >
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
          >
            <HoverAnimatedIcon
              icon={sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon}
              size={15}
            />
          </Button>
        </Tip>
        <span className="mx-1 h-4 w-px bg-border" />
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          disabled={!doc || currentPage <= 1}
          onClick={() => jumpToPage(currentPage - 1)}
          aria-label={t('pdf.prevPage', 'Previous page')}
        >
          <HoverAnimatedIcon icon={ChevronLeftIcon} size={15} />
        </Button>
        <Input
          value={pageInput}
          onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, ''))}
          onKeyDown={(event) => {
            if (event.key === 'Enter') jumpToPage(Number(pageInput) || 1);
          }}
          onBlur={() => setPageInput(String(currentPage))}
          className="h-7 w-12 px-1 text-center text-xs"
          aria-label={t('pdf.page', 'Page')}
        />
        <span className="text-xs text-muted-foreground">/ {numPages || '–'}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          disabled={!doc || currentPage >= numPages}
          onClick={() => jumpToPage(currentPage + 1)}
          aria-label={t('pdf.nextPage', 'Next page')}
        >
          <HoverAnimatedIcon icon={ChevronRightIcon} size={15} />
        </Button>
        <span className="mx-1 h-4 w-px bg-border" />
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          disabled={!doc}
          onClick={() => handleCommand('zoom-out')}
          aria-label={t('pdf.zoomOut', 'Zoom out')}
        >
          {/* ZoomOut: no lucide-animated equivalent. */}
          <ZoomOut className="size-4" />
        </Button>
        <select
          value={zoomMode === 'custom' ? String(customScale) : zoomMode}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'fit-width' || value === 'fit-page') setZoomMode(value);
            else setZoom(Number(value));
          }}
          className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
          aria-label={t('pdf.zoom', 'Zoom')}
        >
          <option value="fit-width">{t('pdf.fitWidth', 'Fit width')}</option>
          <option value="fit-page">{t('pdf.fitPage', 'Fit page')}</option>
          {ZOOM_STEPS.map((step) => (
            <option key={step} value={String(step)}>
              {Math.round(step * 100)}%
            </option>
          ))}
          {zoomMode === 'custom' && !ZOOM_STEPS.includes(customScale) ? (
            <option value={String(customScale)}>{zoomLabel}</option>
          ) : null}
        </select>
        <Button
          size="icon-sm"
          variant="ghost"
          className="size-7"
          disabled={!doc}
          onClick={() => handleCommand('zoom-in')}
          aria-label={t('pdf.zoomIn', 'Zoom in')}
        >
          <ZoomIn className="size-4" />
        </Button>
        <span className="mx-1 h-4 w-px bg-border" />
        <div
          className="flex items-center gap-0.5"
          role="radiogroup"
          aria-label={t('pdf.highlightColor', 'Highlight colour')}
        >
          {Object.keys(PDF_HIGHLIGHT_COLORS).map((color) => (
            <button
              key={color}
              type="button"
              aria-pressed={highlightColor === color}
              aria-label={color}
              className={`size-4 rounded-full ring-1 ring-black/15 ${highlightColor === color ? 'outline outline-2 outline-offset-1 outline-ring' : ''}`}
              style={{ backgroundColor: highlightColorCss(color) }}
              onClick={() => setHighlightColor(color)}
            />
          ))}
        </div>
        <Tip content={t('pdf.highlightSelection', 'Highlight selection')} shortcut="⇧⌘H">
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={highlightSelection}
            aria-label={t('pdf.highlightSelection', 'Highlight selection')}
          >
            <HoverAnimatedIcon icon={PenToolIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.addNote', 'Add sticky note')} shortcut="⇧⌘N">
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            aria-pressed={notePlacement}
            onClick={() => setNotePlacement((value) => !value)}
            aria-label={t('pdf.addNote', 'Add sticky note')}
          >
            <HoverAnimatedIcon icon={MessageSquareIcon} size={15} />
          </Button>
        </Tip>
        <span className="flex-1" />
        <Tip content={t('pdf.search', 'Search in document')} shortcut="⌘F">
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={openSearch}
            aria-label={t('pdf.search', 'Search in document')}
          >
            <HoverAnimatedIcon icon={SearchIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.rotate', 'Rotate')}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={() => handleCommand('rotate')}
            aria-label={t('pdf.rotate', 'Rotate')}
          >
            <HoverAnimatedIcon icon={RotateCwIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.invert', 'Invert page colours (dark mode)')}>
          <Button
            size="icon-sm"
            variant={invert ? 'secondary' : 'ghost'}
            className="size-7"
            disabled={!doc}
            onClick={() => setInvertOverride(!invert)}
            aria-label={t('pdf.invert', 'Invert page colours (dark mode)')}
          >
            <HoverAnimatedIcon icon={ContrastIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.presentation', 'Presentation mode')}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={() => void presentation()}
            aria-label={t('pdf.presentation', 'Presentation mode')}
          >
            <HoverAnimatedIcon icon={ExpandIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.download', 'Download PDF')}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={download}
            aria-label={t('pdf.download', 'Download PDF')}
          >
            <HoverAnimatedIcon icon={DownloadIcon} size={15} />
          </Button>
        </Tip>
        <Tip content={t('pdf.print', 'Print PDF')}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={!doc}
            onClick={print}
            aria-label={t('pdf.print', 'Print PDF')}
          >
            {/* Printer: no lucide-animated equivalent. */}
            <Printer className="size-4" />
          </Button>
        </Tip>
      </div>

      {searchOpen ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2 text-(--shell-foreground)">
          <HoverAnimatedIcon icon={SearchIcon} size={14} />
          <Input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') stepMatch(event.shiftKey ? -1 : 1);
              if (event.key === 'Escape') setSearchOpen(false);
            }}
            placeholder={t('pdf.searchPlaceholder', 'Search in document')}
            className="h-7 max-w-64 text-xs"
          />
          <span className="text-xs text-muted-foreground">
            {searching
              ? t('pdf.searching', 'Searching…')
              : searchQuery.trim()
                ? searchMatches.length > 0
                  ? `${activeMatch + 1} / ${searchMatches.length}`
                  : t('pdf.noResults', 'No results')
                : ''}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={searchMatches.length === 0}
            onClick={() => stepMatch(-1)}
            aria-label={t('pdf.prevMatch', 'Previous match')}
          >
            <HoverAnimatedIcon icon={ChevronUpIcon} size={15} />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={searchMatches.length === 0}
            onClick={() => stepMatch(1)}
            aria-label={t('pdf.nextMatch', 'Next match')}
          >
            <HoverAnimatedIcon icon={ChevronDownIcon} size={15} />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            onClick={() => setSearchOpen(false)}
            aria-label={t('close', 'Close')}
          >
            <HoverAnimatedIcon icon={XIcon} size={15} />
          </Button>
          {searchMatches[activeMatch] ? (
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {searchMatches[activeMatch].snippet}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && doc ? (
          <PdfSidebar
            doc={doc}
            numPages={numPages}
            currentPage={currentPage}
            rotation={rotation}
            outline={outline}
            annotations={annotations}
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            onJumpToPage={jumpToPage}
            onAnnotationJump={(annotation) => jumpToPage(annotation.page)}
            onAnnotationDelete={(annotation) => void deleteAnnotation(annotation)}
          />
        ) : null}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="min-w-0 flex-1 overflow-auto bg-muted/40"
        >
          {loading || !doc ? (
            <div className="grid gap-3 p-6">
              <Skeleton className="mx-auto h-[70vh] w-full max-w-2xl" />
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <HoverAnimatedIcon icon={LoaderCircleIcon} size={16} />
                {t('pdf.loading', { title, defaultValue: `Loading ${title}…` })}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 px-6 py-4">
              {Array.from({ length: numPages }, (_, index) => index + 1).map((page) => (
                <PdfPage
                  key={page}
                  doc={doc}
                  pageNumber={page}
                  scale={scale}
                  rotation={rotation}
                  size={sizeFor(page)}
                  invert={invert}
                  annotations={annotationsByPage.get(page) ?? []}
                  searchHighlights={highlightsByPage.get(page) ?? []}
                  notePlacement={notePlacement}
                  onSize={onPageSize}
                  onPlaceNote={(notePage, point) => {
                    setNotePlacement(false);
                    setNoteDraft({ page: notePage, point, text: '' });
                  }}
                  onAnnotationClick={(annotation) =>
                    setNoteDraft({
                      page: annotation.page,
                      point: annotation.rects[0] ?? { x: 0, y: 0 },
                      text: annotation.text,
                      annotation,
                    })
                  }
                  registerElement={registerElement}
                  overlay={pageOverlay?.(page)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={noteDraft !== null} onOpenChange={(open) => !open && setNoteDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {noteDraft?.annotation
                ? t('pdf.editNote', 'Edit note')
                : t('pdf.addNote', 'Add sticky note')}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={noteDraft?.text ?? ''}
            onChange={(event) =>
              setNoteDraft((draft) => (draft ? { ...draft, text: event.target.value } : draft))
            }
            placeholder={t('pdf.notePlaceholder', 'Write a note…')}
            rows={4}
            autoFocus
          />
          <DialogFooter>
            {noteDraft?.annotation ? (
              <Button
                variant="destructive"
                onClick={() => {
                  if (noteDraft.annotation) void deleteAnnotation(noteDraft.annotation);
                  setNoteDraft(null);
                }}
              >
                {t('delete', 'Delete')}
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setNoteDraft(null)}>
              {t('pdf.cancel', 'Cancel')}
            </Button>
            <Button onClick={() => void saveNoteDraft()}>{t('pdf.save', 'Save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordPrompt !== null} onOpenChange={() => undefined}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HoverAnimatedIcon icon={LockIcon} size={16} />
              {t('pdf.passwordTitle', 'Password required')}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="pdf-password">{t('pdf.password', 'Document password')}</Label>
            <Input
              id="pdf-password"
              type="password"
              value={passwordValue}
              autoFocus
              onChange={(event) => setPasswordValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && passwordPrompt) passwordPrompt.submit(passwordValue);
              }}
            />
            {passwordPrompt?.incorrect ? (
              <p className="text-xs text-destructive">
                {t('pdf.passwordIncorrect', 'Incorrect password, try again.')}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button onClick={() => passwordPrompt?.submit(passwordValue)}>
              {t('pdf.unlock', 'Unlock')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Empty state for the generic PDF panel: upload, URL, or workspace path. */
function PdfEmptyState({ onOpenSource }: { onOpenSource: (source: PdfSource) => void }) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const trpcClient = useTRPCClient();
  const pdfClient = useMemo(() => asPdfClient(trpcClient), [trpcClient]);
  const [url, setUrl] = useState('');
  const [path, setPath] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useToolbarContributions(PDF_PANEL_ID, {
    menus: {
      file: [
        {
          id: 'pdf.open',
          label: t('pdf.open', 'Open PDF…'),
          icon: toolbarAnimatedIcon(FolderOpenIcon),
          onSelect: () => fileInputRef.current?.click(),
        },
      ],
    },
    actions: [
      {
        id: 'pdf.open',
        label: t('pdf.open', 'Open PDF…'),
        icon: toolbarAnimatedIcon(FolderOpenIcon),
        onSelect: () => fileInputRef.current?.click(),
      },
    ],
    status: [
      { id: 'pdf.status', label: t('pdf.title', 'PDF'), icon: toolbarAnimatedIcon(FileTextIcon) },
    ],
  });

  if (!session) return <SignInRequired />;

  const upload = async (file: File) => {
    const data = await file.arrayBuffer();
    try {
      const result = await pdfClient.pdf.upload.mutate({
        name: file.name,
        dataBase64: bytesToBase64(new Uint8Array(data)),
      });
      onOpenSource({ kind: 'path', path: result.path });
    } catch {
      onOpenSource({ kind: 'file', name: file.name, data });
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target for PDF files
    <div
      data-context="pdf"
      className="h-full bg-(--main-background)"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find(
          (entry) => entry.type === 'application/pdf' || entry.name.toLowerCase().endsWith('.pdf'),
        );
        if (file) void upload(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = '';
        }}
      />
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HoverAnimatedIcon icon={FileTextIcon} size={28} />
          </EmptyMedia>
          <EmptyTitle>{t('pdf.title', 'PDF')}</EmptyTitle>
          <EmptyDescription>
            {t('pdf.emptyHint', 'Drop a PDF here, upload one, or open a workspace file or URL.')}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="grid w-full max-w-md gap-3">
            <Button onClick={() => fileInputRef.current?.click()}>
              <HoverAnimatedIcon icon={UploadIcon} size={16} />
              {t('pdf.upload', 'Upload PDF')}
            </Button>
            <div className="flex gap-2">
              <Input
                value={path}
                onChange={(event) => setPath(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && path.trim()) {
                    onOpenSource({ kind: 'path', path: path.trim() });
                  }
                }}
                placeholder={t('pdf.pathPlaceholder', 'Workspace path, e.g. docs/manual.pdf')}
                className="text-xs"
              />
              <Button
                variant="secondary"
                disabled={!path.trim()}
                onClick={() => onOpenSource({ kind: 'path', path: path.trim() })}
              >
                <HoverAnimatedIcon icon={FolderOpenIcon} size={15} />
                {t('pdf.openAction', 'Open')}
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && url.trim()) {
                    onOpenSource({ kind: 'url', url: url.trim() });
                  }
                }}
                placeholder={t('pdf.urlPlaceholder', 'https://example.com/document.pdf')}
                className="text-xs"
              />
              <Button
                variant="secondary"
                disabled={!url.trim()}
                onClick={() => onOpenSource({ kind: 'url', url: url.trim() })}
              >
                <HoverAnimatedIcon icon={LinkIcon} size={15} />
                {t('pdf.openAction', 'Open')}
              </Button>
            </div>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}

/**
 * Generic PDF panel (id `pdf`). Listens for the `dockflow:open-pdf`
 * handoff and consumes the pending source from `openPdf()` on mount, so
 * the browser panel can hand PDFs over whether or not this tab was open.
 */
export function PdfPanel() {
  const [source, setSource] = useState<PdfSource | null>(() => takePendingPdfSource());
  const activePanelId = useAppStore((state) => state.activePanelId);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const activeRef = useRef(activePanelId);
  activeRef.current = activePanelId;

  useEffect(() => {
    const onOpenPdf = (event: Event) => {
      const detail = (event as CustomEvent<OpenPdfDetail>).detail;
      if (!detail?.url && !detail?.path) return;
      // Only take over when this panel is active or still empty; when a
      // per-file tab will be opened by the layout listener instead, a
      // background generic panel must not steal the document.
      if (sourceRef.current && activeRef.current !== PDF_PANEL_ID) return;
      takePendingPdfSource();
      setSource(
        detail.path
          ? { kind: 'path', path: detail.path }
          : { kind: 'url', url: detail.url as string },
      );
    };
    window.addEventListener(OPEN_PDF_EVENT, onOpenPdf);
    return () => window.removeEventListener(OPEN_PDF_EVENT, onOpenPdf);
  }, []);

  if (!source) return <PdfEmptyState onOpenSource={setSource} />;
  return (
    <PdfViewer
      key={
        source.kind === 'path'
          ? `path:${source.path}`
          : source.kind === 'url'
            ? `url:${source.url}`
            : `file:${source.name}`
      }
      panelId={PDF_PANEL_ID}
      source={source}
      onOpenSource={setSource}
    />
  );
}

/** Per-file PDF panel (id `pdf:<path>`, path arrives via Dockview params). */
export function PdfFilePanel(props: { params: { path: string } }) {
  const path = props.params.path;
  return (
    <PdfViewer key={`path:${path}`} panelId={pdfPanelId(path)} source={{ kind: 'path', path }} />
  );
}
