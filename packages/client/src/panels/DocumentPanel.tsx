import { wrappedAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { PdfSource } from '@dockflow/plugin-document/functions/pdf';
import type { PDFDocumentProxy } from '@dockflow/plugin-document/functions/pdf-engine';
import { FileTextIcon } from 'lucide-animated';
import { Code2, FileText } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import type { SourceApi } from '@/components/document/SourceEditor';
import type { WysiwygApi } from '@/components/document/WysiwygEditor';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { wrappedAnimatedIcon } from '@/components/pdf/wrapped-animated-icon';
import { HonestProgress } from '@/components/ui/progress';
import { toast } from '@/components/ui/toast';
import { VersionHistoryDialog } from '@/components/version-history-dialog';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  DOCUMENT_EXTENSIONS,
  DOCUMENT_PANEL_ID,
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  documentExtension,
  documentPanelId,
  documentPathFromPanelId,
  documentSourceTitle,
  isDocumentPath,
  modeForPath,
  OPEN_DOCUMENT_EVENT,
  OPEN_PDF_EVENT,
  type OpenDocumentDetail,
  takePendingDocumentSource,
  withPageMargins,
} from '@/lib/document';
import { normalizePageSetup } from '@/lib/document/normalize-page-setup';
import { sourceStatistics } from '@/lib/document/source-statistics';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { CapturedFormatting, DocumentStyle } from '@/lib/document/styles';
import { tiptapStatistics } from '@/lib/document/tiptap-statistics';
import { outlineFromDoc, outlineFromSource } from '@/lib/document-outline';
import type { PdfSource } from '@/lib/pdf';
import type { PDFDocumentProxy } from '@/lib/pdf-engine';
import {
  DOCUMENT_APP_MODE_KEY,
  type DocumentAppMode,
  resolveDocumentAppMode,
} from '@/lib/resolve-document-app-mode';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { useTRPCClient } from '@/lib/trpc';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useSetting } from '@/lib/use-setting';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';
import { DocumentEmptyState } from './DocumentEmptyState';
import { DocumentWorkspaceDialogs } from './DocumentWorkspaceDialogs';
import { DocumentWorkspaceMain } from './DocumentWorkspaceMain';
import { useDocumentCommands } from './document-commands';
import { useDocumentConversion } from './document-conversion';
import { useDocumentExport } from './document-export';
import { useDocumentLoading } from './document-loading';
import { useDocumentPanelToolbar } from './document-panel-toolbar';
import { useDocumentSave } from './document-save';

/**
 * Document panel — one tab/editor for every document type, replacing
 * and merging the old PDF tab.
 *
 * Modes: WYSIWYG (Tiptap), Typst / LaTeX / Markdown source (Monaco,
 * Typst with live PDF preview), PDF (pdf.js viewer + annotations +
 * pdf-lib tools). Mode switches convert: WYSIWYG<->Typst via the local
 * serializer (server document.typst.*), everything else via server
 * pandoc, PDF->editor via text extraction, anything->PDF via Typst.
 *
 * Generic panel (`document`, legacy `pdf`): empty state (templates,
 * upload/drag-drop, workspace path, URL) + `dockflow:open-document`
 * and legacy `dockflow:open-pdf` handoffs. Per-file tabs are
 * `document:<path>`; `pdf:<path>` renders the same component (alias in
 * layout wiring, see /tmp/document-integration.md).
 *
 * Autosave: localStorage mirror + account document state + the
 * workspace file itself (converted back to its own format), debounced.
 */

export type SourceMode = 'typst' | 'latex' | 'markdown';
export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

function emptyDoc(): unknown {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

function DocumentWorkspace({
  panelId,
  source,
  onOpenSource,
}: {
  panelId: string;
  source: DocumentSource;
  onOpenSource?: ((source: DocumentSource) => void) | undefined;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const trpcClient = useTRPCClient();
  const client = trpcClient;
  const defaultModeSetting = useSetting<unknown>('document.defaultMode');
  const autosaveSetting = useSetting<unknown>('document.autosave');
  const autosaveIntervalSetting = useSetting<unknown>('document.autosaveInterval');
  // Seconds after the last edit before Autosave saves; 0 = immediately.
  const autosaveIntervalSeconds =
    typeof autosaveIntervalSetting === 'number' && Number.isFinite(autosaveIntervalSetting)
      ? Math.min(3600, Math.max(0, autosaveIntervalSetting))
      : 2;

  const title = documentSourceTitle(source);
  const sourcePath = source.kind === 'path' ? source.path : null;
  const ext = documentExtension(title);

  const [mode, setMode] = useState<DocumentMode>(() =>
    modeForPath(title) === 'pdf' ? 'pdf' : 'wysiwyg',
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [docJson, setDocJson] = useState<unknown>(emptyDoc());
  const [editorSeed, setEditorSeed] = useState<unknown>(emptyDoc());
  const [editorKey, setEditorKey] = useState(0);
  const [loadRetry, setLoadRetry] = useState(0);
  const [sources, setSources] = useState<Record<SourceMode, string>>({
    typst: '',
    latex: '',
    markdown: '',
  });
  const [pageSetup, setPageSetup] = useState<DocumentPageSetup>(DEFAULT_DOCUMENT_PAGE_SETUP);
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [customStyles, setCustomStyles] = useState<DocumentStyle[]>([]);
  const [savedStyleSets, setSavedStyleSets] = useState<DocumentStyleSet[]>([]);
  const [activeStyleSetId, setActiveStyleSetId] = useState<string | null>(null);
  const [capturedFormatting, setCapturedFormatting] = useState<CapturedFormatting | null>(null);
  const [pendingQuote, setPendingQuote] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => readScopedMirror('dockflow-document-sidebar') !== 'closed',
  );
  const [sidebarTab, setSidebarTab] = useState<DocumentSidebarTab>('outline');
  const [pdfToolsOpen, setPdfToolsOpen] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfOverride, setPdfOverride] = useState<PdfSource | null>(null);
  const [pdfVersion, setPdfVersion] = useState(0);
  const [pdfUndo, setPdfUndo] = useState<Uint8Array[]>([]);
  const [pdfDirty, setPdfDirty] = useState(false);
  const [redactMode, setRedactMode] = useState(false);
  const [redactRects, setRedactRects] = useState<
    Array<{ page: number; x: number; y: number; w: number; h: number }>
  >([]);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [wordCountOpen, setWordCountOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [findSignal, setFindSignal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [converting, setConverting] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsPath, setSaveAsPath] = useState('');
  const [tools, setTools] = useState<{ pandoc: string | null; typst: string | null } | null>(null);

  const wysiwygRef = useRef<WysiwygApi | null>(null);
  const sourceRef = useRef<SourceApi | null>(null);
  const htmlRef = useRef('');
  const loadedRef = useRef(false);
  const dirtyRef = useRef(false);
  // One revisioned save queue per open document: autosave/manual saves
  // sequence, only the newest queued snapshot runs, dirty clears only
  // for the latest revision (.agents/notes/requirements/async-ownership.md).
  const _saveQueueRef = useRef(createRevisionedSaveQueue());
  const serverBaseRef = useRef<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stateRef = useRef({
    mode,
    docJson,
    sources,
    pageSetup,
    comments,
    customStyles,
    savedStyleSets,
    activeStyleSetId,
    title,
  });
  stateRef.current = {
    mode,
    docJson,
    sources,
    pageSetup,
    comments,
    customStyles,
    savedStyleSets,
    activeStyleSetId,
    title,
  };

  // ---- conversion helpers -------------------------------------------------
  const {
    pandoc,
    currentHtml,
    currentDoc,
    toTypstBody,
    extractToDoc,
    withPageSetupSource,
    compileCurrentToPdf,
    seedEditor,
    switchMode,
  } = useDocumentConversion({
    t,
    client,
    title,
    setMode,
    setDocJson,
    setSources,
    setCustomStyles,
    pdfBytes,
    setPdfOverride,
    setPdfVersion,
    setPdfDirty,
    converting,
    wysiwygRef,
    htmlRef,
    stateRef,
    setSaveStatus,
    setEditorSeed,
    setEditorKey,
    dirtyRef,
    setConverting,
  });

  // ---- loading ------------------------------------------------------------
  useDocumentLoading({
    source,
    loadRetry,
    title,
    defaultModeSetting,
    client,
    pandoc,
    seedEditor,
    loadedRef,
    serverBaseRef,
    setLoading,
    setLoadError,
    setFileKey,
    setMode,
    setSources,
    setPageSetup,
    setComments,
    setCustomStyles,
    setSavedStyleSets,
    setActiveStyleSetId,
    setTools,
    setSaveStatus,
  });

  // ---- autosave -----------------------------------------------------------
  const { saveRef, markDirty } = useDocumentSave({
    t,
    client,
    title,
    ext,
    sourcePath,
    fileKey,
    pdfBytes,
    pdfDirty,
    saveStatus,
    autosaveSetting,
    autosaveIntervalSeconds,
    docJson,
    sources,
    pageSetup,
    comments,
    customStyles,
    savedStyleSets,
    activeStyleSetId,
    mode,
    currentDoc,
    currentHtml,
    pandoc,
    stateRef,
    loadedRef,
    dirtyRef,
    setSaveStatus,
    setPdfDirty,
  });

  // ---- export -------------------------------------------------------------
  const { exportAs, uploadAndOpen } = useDocumentExport({
    t,
    client,
    title,
    onOpenSource,
    compileCurrentToPdf,
    toTypstBody,
    withPageSetupSource,
    currentHtml,
    extractToDoc,
    pandoc,
    stateRef,
  });

  // ---- outline / comments ---------------------------------------------------
  const outline = useMemo(() => {
    if (mode === 'wysiwyg') return outlineFromDoc(docJson);
    if (mode === 'pdf') return [];
    return outlineFromSource(sources[mode], mode).map((entry) => ({
      level: entry.level,
      text: entry.text,
      blockIndex: entry.line,
    }));
  }, [docJson, mode, sources]);

  const outlineJump = useCallback((entry: { blockIndex: number }) => {
    if (stateRef.current.mode === 'wysiwyg') {
      wysiwygRef.current?.scrollToBlock(entry.blockIndex);
    } else {
      sourceRef.current?.revealLine(entry.blockIndex);
    }
  }, []);

  const addComment = useCallback(
    (text: string) => {
      const comment: DocumentComment = {
        id: crypto.randomUUID(),
        quote: pendingQuote ?? '',
        text,
        author: session?.user?.name ?? session?.user?.email ?? '',
        createdAt: new Date().toISOString(),
        resolved: false,
      };
      setComments((previous) => [comment, ...previous]);
      setPendingQuote(null);
      markDirty();
    },
    [markDirty, pendingQuote, session],
  );

  // ---- commands / keybindings ---------------------------------------------
  const { handleCommand } = useDocumentCommands({
    panelId,
    stateRef,
    sourceRef,
    saveRef,
    exportAs,
    switchMode,
    setFindSignal,
    setSidebarTab,
    setSidebarOpen,
  });

  // ---- omnibar --------------------------------------------------------------
  useOmnibarContribution(
    panelId,
    mode !== 'pdf' && !loading
      ? {
          placeholder: t('omnibar.documentPlaceholder', 'Search in document or jump to heading…'),
          modeLabel: t('document.title', 'Document'),
          icon: wrappedAnimatedIcon(FileTextIcon),
          value: searchQuery,
          inputType: 'search',
          selectOnFocus: true,
          submitLabel: t('document.findNext', 'Find next'),
          emptySuggestionsLabel: t('document.noResults', 'No results'),
          onChange: setSearchQuery,
          onSubmit: (value: string) => {
            const found =
              stateRef.current.mode === 'wysiwyg'
                ? wysiwygRef.current?.findNext(value)
                : sourceRef.current?.findNext(value);
            if (!found && value.trim()) {
              toast.add({ title: t('document.noResults', 'No results') });
            }
          },
          suggestions: (query: string) => {
            const needle = query.trim().toLowerCase();
            return outline
              .filter((entry) => !needle || entry.text.toLowerCase().includes(needle))
              .slice(0, 10)
              .map((entry) => ({
                id: `doc-outline:${entry.blockIndex}:${entry.text}`,
                label: entry.text,
                description: t('document.heading', {
                  level: entry.level,
                  defaultValue: `Heading ${entry.level}`,
                }),
                group: t('document.outline', 'Outline'),
                onSelect: () => outlineJump(entry),
              }));
          },
        }
      : null,
  );

  // ---- statistics / page setup ---------------------------------------------
  const statistics = useMemo(() => {
    if (mode === 'wysiwyg') return tiptapStatistics(docJson);
    if (mode === 'pdf') return tiptapStatistics(null);
    return sourceStatistics(sources[mode]);
  }, [docJson, mode, sources]);

  /**
   * Apply a page setup from the sidebar, menus or dialog. The sidebar
   * slider edits the uniform `marginCm` only; that resets per-side
   * margins to uniform so every surface stays in sync.
   */
  const applyPageSetup = useCallback(
    (setup: DocumentPageSetup) => {
      setPageSetup((previous) => {
        if (setup.marginCm !== previous.marginCm && setup.margins === previous.margins) {
          return withPageMargins(
            setup,
            {
              topCm: setup.marginCm,
              bottomCm: setup.marginCm,
              leftCm: setup.marginCm,
              rightCm: setup.marginCm,
            },
            false,
          );
        }
        return normalizePageSetup(setup);
      });
      markDirty();
    },
    [markDirty],
  );

  // ---- toolbar --------------------------------------------------------------
  useDocumentPanelToolbar({
    panelId,
    onOpenSource,
    t,
    title,
    sourcePath,
    mode,
    loading,
    pageSetup,
    setPendingQuote,
    sidebarOpen,
    setSidebarOpen,
    setSidebarTab,
    pdfToolsOpen,
    setPdfToolsOpen,
    setPageSetupOpen,
    setWordCountOpen,
    saveStatus,
    converting,
    setSaveAsOpen,
    setSaveAsPath,
    tools,
    fileInputRef,
    switchMode,
    saveRef,
    exportAs,
    handleCommand,
    statistics,
    applyPageSetup,
    setVersionHistoryOpen,
  });
  // ---- render ---------------------------------------------------------------
  if (!session) return <SignInRequired />;
  if (loadError) {
    if (isUnauthorized(loadError)) return <SignInRequired />;
    return (
      <PanelError
        title={t('document.openFailed', { title, defaultValue: `Could not open ${title}` })}
        error={loadError}
        onRetry={() => setLoadRetry((value) => value + 1)}
      />
    );
  }

  const pdfSource: PdfSource =
    pdfOverride ??
    (source.kind === 'path'
      ? { kind: 'path', path: source.path }
      : source.kind === 'url'
        ? { kind: 'url', url: source.url }
        : source.kind === 'file'
          ? { kind: 'file', name: source.name, data: source.data }
          : { kind: 'file', name: 'document.pdf', data: new ArrayBuffer(0) });

  return (
    <section
      aria-label={t('document.title', 'Document')}
      data-context="document"
      className="relative flex h-full flex-col bg-(--main-background)"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find((entry) => isDocumentPath(entry.name));
        if (file) void uploadAndOpen(file);
      }}
    >
      {converting ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-3">
          <HonestProgress stage={t('document.converting', 'Converting…')} />
        </div>
      ) : null}
      <input
        ref={fileInputRef}
        type="file"
        accept={DOCUMENT_EXTENSIONS.map((entry) => `.${entry}`).join(',')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void uploadAndOpen(file);
        }}
      />
      <DocumentWorkspaceMain
        {...{
          panelId,
          onOpenSource,
          t,
          session,
          client,
          title,
          sourcePath,
          mode,
          loading,
          fileKey,
          docJson,
          setDocJson,
          editorSeed,
          editorKey,
          sources,
          setSources,
          pageSetup,
          comments,
          setComments,
          customStyles,
          setCustomStyles,
          savedStyleSets,
          setSavedStyleSets,
          activeStyleSetId,
          setActiveStyleSetId,
          capturedFormatting,
          setCapturedFormatting,
          pendingQuote,
          setPendingQuote,
          sidebarOpen,
          setSidebarOpen,
          sidebarTab,
          setSidebarTab,
          pdfToolsOpen,
          pdfBytes,
          setPdfBytes,
          pdfDoc,
          setPdfDoc,
          setPdfOverride,
          pdfVersion,
          setPdfVersion,
          pdfUndo,
          setPdfUndo,
          setPdfDirty,
          redactMode,
          setRedactMode,
          redactRects,
          setRedactRects,
          findSignal,
          wysiwygRef,
          sourceRef,
          htmlRef,
          withPageSetupSource,
          switchMode,
          markDirty,
          outline,
          outlineJump,
          addComment,
          applyPageSetup,
          pdfSource,
        }}
      />

      <VersionHistoryDialog
        open={versionHistoryOpen}
        onOpenChange={setVersionHistoryOpen}
        surface="document"
        id={fileKey ?? ''}
        onRestore={(entry) => {
          const state = entry.payload as {
            doc?: unknown;
            source?: string | null;
            mode?: string;
            comments?: DocumentComment[];
            styles?: DocumentStyle[];
          };
          if (state.doc !== undefined) setDocJson(state.doc);
          if (typeof state.source === 'string' && state.mode && state.mode !== 'wysiwyg') {
            const sourceMode = state.mode as SourceMode;
            setSources((previous) => ({ ...previous, [sourceMode]: state.source as string }));
          }
          if (Array.isArray(state.comments)) setComments(state.comments);
          if (Array.isArray(state.styles)) setCustomStyles(state.styles);
          setEditorKey((key) => key + 1);
          markDirty();
        }}
      />
      <DocumentWorkspaceDialogs
        {...{
          onOpenSource,
          t,
          client,
          mode,
          pageSetup,
          pdfDoc,
          pageSetupOpen,
          setPageSetupOpen,
          wordCountOpen,
          setWordCountOpen,
          saveAsOpen,
          setSaveAsOpen,
          saveAsPath,
          setSaveAsPath,
          stateRef,
          pandoc,
          currentHtml,
          extractToDoc,
          compileCurrentToPdf,
          statistics,
          applyPageSetup,
        }}
      />
    </section>
  );
}

/**
 * Generic Document app (id `document`, legacy aliases `pdf` and the
 * former Code panel `editor`). Two app modes — rich document and code
 * buffer — switched from the titlebar; the legacy `editor` tab restores
 * in code mode. Listens for `dockflow:open-document` and the legacy
 * browser handoff `dockflow:open-pdf`, consuming pending sources.
 */
// Code mode (Monaco) loads on first switch, keeping rich Document fast.
const UntitledCodeEditor = lazy(() =>
  import('./EditorPanel').then((module) => ({ default: module.UntitledCodeEditor })),
);

/**
 * Generic Document app (id `document`, legacy aliases `pdf` and the
 * former Code panel `editor`). Two app modes — rich document and code
 * buffer — switched from the titlebar; the legacy `editor` tab restores
 * in code mode. Listens for `dockflow:open-document` and the legacy
 * browser handoff `dockflow:open-pdf`, consuming pending sources.
 */
export function DocumentPanel(props: { api?: { id: string } }) {
  const { t } = useTranslation();
  const panelId = props.api?.id ?? DOCUMENT_PANEL_ID;
  const [appMode, setAppMode] = useState<DocumentAppMode>(() => {
    let stored: string | null = null;
    try {
      stored = readScopedMirror(DOCUMENT_APP_MODE_KEY);
    } catch {
      // ignore
    }
    return resolveDocumentAppMode(panelId, stored);
  });
  const switchAppMode = (next: DocumentAppMode) => {
    // Code mode is an in-session choice only: never persist it, so
    // reopening Document always lands in the WYSIWYG editor.
    setAppMode(next);
    try {
      removeScopedMirror(DOCUMENT_APP_MODE_KEY);
    } catch {
      // ignore
    }
  };
  useToolbarContributions(panelId, {
    menus: {
      view: [
        {
          id: 'document.app-mode.rich',
          label: t('document.appModeRich', 'Document'),
          icon: FileText,
          checked: appMode === 'rich',
          separatorBefore: true,
          onSelect: () => switchAppMode('rich'),
        },
        {
          id: 'document.app-mode.code',
          label: t('document.appModeCode', 'Code'),
          icon: Code2,
          checked: appMode === 'code',
          onSelect: () => switchAppMode('code'),
        },
      ],
    },
    actions: [
      {
        id: 'document.app-mode.toggle',
        label:
          appMode === 'code'
            ? t('document.appModeRich', 'Document')
            : t('document.appModeCode', 'Code'),
        icon: appMode === 'code' ? FileText : Code2,
        onSelect: () => switchAppMode(appMode === 'code' ? 'rich' : 'code'),
      },
    ],
  });
  const [source, setSource] = useState<DocumentSource | null>(() => takePendingDocumentSource());
  const activePanelId = useAppStore((state) => state.activePanelId);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const activeRef = useRef(activePanelId);
  activeRef.current = activePanelId;

  useEffect(() => {
    const takeOver = (next: DocumentSource) => {
      // Only take over when active or empty; a per-file tab opened by
      // the layout listener must not be stolen by a background panel.
      if (
        sourceRef.current &&
        activeRef.current !== DOCUMENT_PANEL_ID &&
        activeRef.current !== 'pdf'
      ) {
        return;
      }
      takePendingDocumentSource();
      setSource(next);
      // An opened document always lands in rich mode.
      setAppMode('rich');
    };
    const onOpenDocument = (event: Event) => {
      const detail = (event as CustomEvent<OpenDocumentDetail>).detail;
      if (detail?.path) takeOver({ kind: 'path', path: detail.path });
      else if (detail?.url) takeOver({ kind: 'url', url: detail.url });
      else if (detail?.template) {
        takeOver({ kind: 'untitled', id: crypto.randomUUID(), template: detail.template });
      }
    };
    const onOpenPdf = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string; url?: string }>).detail;
      if (detail?.path) takeOver({ kind: 'path', path: detail.path });
      else if (detail?.url) takeOver({ kind: 'url', url: detail.url });
    };
    window.addEventListener(OPEN_DOCUMENT_EVENT, onOpenDocument);
    window.addEventListener(OPEN_PDF_EVENT, onOpenPdf);
    return () => {
      window.removeEventListener(OPEN_DOCUMENT_EVENT, onOpenDocument);
      window.removeEventListener(OPEN_PDF_EVENT, onOpenPdf);
    };
  }, []);

  if (appMode === 'code') {
    return (
      <Suspense
        fallback={
          <div className="flex h-full flex-col gap-3 p-4" role="status" aria-label="Loading code…">
            <div className="h-4 w-40 animate-pulse rounded-md bg-muted" />
            <div className="min-h-0 flex-1 animate-pulse rounded-md bg-muted" />
          </div>
        }
      >
        <UntitledCodeEditor panelId={panelId} />
      </Suspense>
    );
  }
  if (!source) return <DocumentEmptyState panelId={panelId} onOpenSource={setSource} />;
  return (
    <DocumentWorkspace
      key={
        source.kind === 'path'
          ? `path:${source.path}`
          : source.kind === 'url'
            ? `url:${source.url}`
            : source.kind === 'file'
              ? `file:${source.name}`
              : `untitled:${source.id}`
      }
      panelId={panelId}
      source={source}
      onOpenSource={setSource}
    />
  );
}

/** Per-file Document panel (`document:<path>`, legacy `pdf:<path>`). */
export function DocumentFilePanel(props: { params: { path: string }; api?: { id: string } }) {
  const path = props.params.path;
  return (
    <DocumentWorkspace
      key={`path:${path}`}
      // Legacy pdf:<path> tabs keep their id; contributions register
      // under the real Dockview id so toolbar/omnibar still match.
      panelId={props.api?.id ?? documentPanelId(path)}
      source={{ kind: 'path', path }}
    />
  );
}

export { documentPathFromPanelId };
