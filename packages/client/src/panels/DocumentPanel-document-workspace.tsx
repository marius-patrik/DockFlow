import type { SaveStatus, SourceMode } from '@dockflow/plugin-document/components/DocumentPanel';
import { DocumentWorkspaceDialogs } from '@dockflow/plugin-document/components/DocumentWorkspaceDialogs';
import { DocumentWorkspaceMain } from '@dockflow/plugin-document/components/DocumentWorkspaceMain';
import type { DocumentSidebarTab } from '@dockflow/plugin-document/components/document/DocumentSidebar';
import type { SourceApi } from '@dockflow/plugin-document/components/document/SourceEditor';
import type { WysiwygApi } from '@dockflow/plugin-document/components/document/WysiwygEditor';
import { useDocumentCommands } from '@dockflow/plugin-document/components/document-commands';
import { useDocumentConversion } from '@dockflow/plugin-document/components/document-conversion';
import { useDocumentExport } from '@dockflow/plugin-document/components/document-export';
import { getDocumentHost } from '@dockflow/plugin-document/components/document-host/get-document-host';
import { useDocumentLoading } from '@dockflow/plugin-document/components/document-loading';
import { useDocumentPanelToolbar } from '@dockflow/plugin-document/components/document-panel-toolbar';
import { useDocumentSave } from '@dockflow/plugin-document/components/document-save';
import { wrappedAnimatedIcon } from '@dockflow/plugin-document/components/pdf/wrapped-animated-icon';
import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  DOCUMENT_EXTENSIONS,
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  documentExtension,
  documentSourceTitle,
  isDocumentPath,
  modeForPath,
  withPageMargins,
} from '@dockflow/plugin-document/functions/document';
import {
  outlineFromDoc,
  outlineFromSource,
} from '@dockflow/plugin-document/functions/document-outline';
import { normalizePageSetup } from '@dockflow/plugin-document/functions/normalize-page-setup';
import type { PdfSource } from '@dockflow/plugin-document/functions/pdf';
import type { PDFDocumentProxy } from '@dockflow/plugin-document/functions/pdf-engine';
import { sourceStatistics } from '@dockflow/plugin-document/functions/source-statistics';
import type { DocumentStyleSet } from '@dockflow/plugin-document/functions/style-sets/style-set-types';
import type { CapturedFormatting, DocumentStyle } from '@dockflow/plugin-document/functions/styles';
import { tiptapStatistics } from '@dockflow/plugin-document/functions/tiptap-statistics';
import { FileTextIcon } from 'lucide-animated';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelError } from '@/components/panel-error';
import { SignInRequired } from '@/components/sign-in-required';
import { HonestProgress } from '@/components/ui/progress';
import { toast } from '@/components/ui/toast';
import { VersionHistoryDialog } from '@/components/version-history-dialog';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useSetting } from '@/lib/use-setting';
import { emptyDoc } from './DocumentPanel-empty-doc';

export function DocumentWorkspace({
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
  const client = getDocumentHost().useDocumentApi();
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
  // for the latest revision (.agents/requirements/async-ownership.md).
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
