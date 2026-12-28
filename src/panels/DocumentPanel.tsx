import { FileTextIcon } from 'lucide-animated';
import { Code2, FileText } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadDefaultDesign } from '@/components/document/DocumentDesignBar';
import type { DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import type { SourceApi } from '@/components/document/SourceEditor';
import type { WysiwygApi } from '@/components/document/WysiwygEditor';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { wrappedAnimatedIcon } from '@/components/pdf/animated-icon';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  DEFAULT_DOCUMENT_PAGE_SETUP,
  DOCUMENT_EXTENSIONS,
  DOCUMENT_PANEL_ID,
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  type DocumentStateData,
  documentExtension,
  documentFileKey,
  documentPanelId,
  documentPathFromPanelId,
  documentSourceTitle,
  downloadBytes,
  downloadText,
  EXPORT_MIME,
  isDocumentPath,
  modeForPath,
  OPEN_DOCUMENT_EVENT,
  OPEN_PDF_EVENT,
  type OpenDocumentDetail,
  type PandocFormat,
  type PandocInputFormat,
  pandocFormatForExtension,
  registerDocumentCommandHandler,
  runDocumentCommand,
  takePendingDocumentSource,
  wirePageSetup,
  withPageMargins,
} from '@/lib/document';
import { normalizePageSetup } from '@/lib/document/page-setup';
import { normalizeStyleSets } from '@/lib/document/style-sets/normalize-style-sets';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import {
  type CapturedFormatting,
  type DocumentStyle,
  normalizeCustomStyles,
} from '@/lib/document/styles';
import { DOCUMENT_TEMPLATES, sourceStatistics, tiptapStatistics } from '@/lib/document/templates';
import { loadDocumentMirror, saveDocumentMirror } from '@/lib/document-mirror';
import { nodePlainText, outlineFromDoc, outlineFromSource } from '@/lib/document-outline';
import type { TiptapNode } from '@/lib/document-types';
import { useKeyCommand } from '@/lib/keybindings';
import { focusOmnibar, useOmnibarContribution } from '@/lib/omnibar';
import { base64ToBytes, bytesToBase64, type PdfSource } from '@/lib/pdf';
import type { PDFDocumentProxy } from '@/lib/pdf-engine';
import {
  DOCUMENT_APP_MODE_KEY,
  type DocumentAppMode,
  resolveDocumentAppMode,
} from '@/lib/resolve-document-app-mode';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import { DocumentEmptyState } from './DocumentEmptyState';
import { DocumentWorkspaceDialogs } from './DocumentWorkspaceDialogs';
import { DocumentWorkspaceMain } from './DocumentWorkspaceMain';
import { useDocumentConversion } from './document-conversion';
import { useDocumentPanelToolbar } from './document-panel-toolbar';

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
    () => localStorage.getItem('dockflow-document-sidebar') !== 'closed',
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
  // for the latest revision (docs/plans/async-ownership.md).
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once per source
  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;
    setLoading(true);
    setLoadError(null);
    void (async () => {
      try {
        const key = await documentFileKey(source);
        if (cancelled) return;
        setFileKey(key);
        // Restore settings/comments (and untitled content) from mirror +
        // account state; workspace file content wins for path sources.
        const mirror = loadDocumentMirror(key);
        let saved: DocumentStateData | null = mirror;
        try {
          const remote = await client.document.state.get.query({ fileKey: key });
          if (remote) serverBaseRef.current = remote.updatedAt;
          if (remote && (!saved || remote.updatedAt > saved.updatedAt)) saved = remote;
        } catch {
          // Router/DB not wired yet: mirror only.
        }
        if (cancelled) return;
        if (saved) {
          // The mirror holds the full page setup (paper sizes and
          // per-side margins the account contract does not carry yet).
          setPageSetup(normalizePageSetup(mirror?.pageSetup ?? saved.pageSetup));
          setComments(saved.comments ?? []);
          setCustomStyles(normalizeCustomStyles(saved.styles));
          setSavedStyleSets(normalizeStyleSets(saved.styleSets));
          setActiveStyleSetId(saved.activeStyleSetId ?? null);
        } else if (source.kind === 'untitled') {
          // Design > Set as default: new documents seed from the
          // stored template design (docs/plans/document-design.md).
          const defaultDesign = loadDefaultDesign();
          if (defaultDesign) {
            setPageSetup({
              ...DEFAULT_DOCUMENT_PAGE_SETUP,
              design: defaultDesign,
              fontFamily: defaultDesign.defaults.fontFamily,
              fontSizePt: defaultDesign.defaults.fontSizePt,
            });
          }
        }
        void client.document.tools
          .query()
          .then((result) => {
            if (!cancelled) setTools(result);
          })
          .catch(() => undefined);

        const applySavedContent = (): boolean => {
          if (!saved) return false;
          setMode(saved.mode);
          if (saved.doc) seedEditor(saved.doc);
          if (saved.source !== null && saved.mode !== 'wysiwyg' && saved.mode !== 'pdf') {
            setSources((previous) => ({
              ...previous,
              [saved.mode as SourceMode]: saved.source ?? '',
            }));
          }
          return true;
        };

        if (source.kind === 'untitled') {
          if (!applySavedContent()) {
            const template = DOCUMENT_TEMPLATES[source.template ?? 'blank'];
            seedEditor(structuredClone(template.doc));
            setMode('wysiwyg');
            // Design > Set as default: new documents seed from the
            // stored template design (docs/plans/document-design.md).
            const defaultDesign = loadDefaultDesign();
            if (defaultDesign) {
              setPageSetup({
                ...DEFAULT_DOCUMENT_PAGE_SETUP,
                design: defaultDesign,
                fontFamily: defaultDesign.defaults.fontFamily,
                fontSizePt: defaultDesign.defaults.fontSizePt,
              });
            }
          }
        } else if (source.kind === 'url' && modeForPath(title) === 'pdf') {
          setMode('pdf');
        } else if (source.kind === 'path' && ext === 'pdf') {
          setMode('pdf');
        } else {
          // Text/binary document: fetch bytes/text.
          let text: string | null = null;
          let dataBase64: string | null = null;
          if (source.kind === 'path') {
            const result = await client.document.readFile.query({ path: source.path });
            text = result.text;
            dataBase64 = result.dataBase64;
          } else if (source.kind === 'file') {
            const bytes = new Uint8Array(source.data);
            if (ext === 'docx' || ext === 'odt') dataBase64 = bytesToBase64(bytes);
            else text = new TextDecoder().decode(bytes);
          } else if (source.kind === 'url') {
            const response = await fetch(source.url);
            if (!response.ok) throw new Error(`Remote server returned ${response.status}`);
            text = await response.text();
          }
          if (cancelled) return;
          const format = pandocFormatForExtension(ext);
          const initialMode =
            defaultModeSetting === 'wysiwyg' && ext !== 'pdf' ? 'wysiwyg' : modeForPath(title);
          if (ext === 'docx' || ext === 'odt' || ext === 'html' || ext === 'htm') {
            const result = await pandoc(
              format ?? 'html',
              'html',
              dataBase64 ?? text ?? '',
              dataBase64 !== null,
            );
            if (cancelled) return;
            seedEditor(result.text ?? '');
            setMode('wysiwyg');
          } else if (initialMode === 'wysiwyg' && format) {
            const result = await pandoc(format, 'html', text ?? '');
            if (cancelled) return;
            seedEditor(result.text ?? '');
            if (format === 'typst' || format === 'latex' || format === 'markdown') {
              setSources((previous) => ({ ...previous, [format]: text ?? '' }));
            }
            setMode('wysiwyg');
          } else {
            const sourceMode: SourceMode =
              ext === 'typ' ? 'typst' : ext === 'tex' ? 'latex' : 'markdown';
            setSources((previous) => ({ ...previous, [sourceMode]: text ?? '' }));
            setMode(sourceMode);
            // Also seed the editor lazily on first switch; doc stays empty.
          }
        }
        if (!cancelled) {
          loadedRef.current = true;
          setLoading(false);
          setSaveStatus('saved');
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error : new Error(String(error)));
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, loadRetry]);

  // ---- autosave -----------------------------------------------------------
  const buildState = useCallback((): DocumentStateData => {
    const current = stateRef.current;
    return {
      mode: current.mode,
      doc: current.mode === 'wysiwyg' ? currentDoc() : current.docJson,
      source:
        current.mode === 'typst' || current.mode === 'latex' || current.mode === 'markdown'
          ? current.sources[current.mode]
          : null,
      pageSetup: current.pageSetup,
      comments: current.comments,
      styles: current.customStyles,
      styleSets: current.savedStyleSets,
      activeStyleSetId: current.activeStyleSetId,
      title: current.title,
      updatedAt: new Date().toISOString(),
    };
  }, [currentDoc]);

  const writeWorkspaceFile = useCallback(async () => {
    if (!sourcePath) return;
    const current = stateRef.current;
    if (ext === 'pdf') {
      if (pdfBytes && pdfDirty) {
        await client.document.writeFile.mutate({
          path: sourcePath,
          dataBase64: bytesToBase64(pdfBytes),
        });
        setPdfDirty(false);
      }
      return;
    }
    // Convert current content back to the file's own format.
    const format = pandocFormatForExtension(ext);
    if (!format) return;
    if (current.mode === 'pdf') return; // PDF view of a text file: don't clobber.
    const modeFormat: PandocInputFormat =
      current.mode === 'wysiwyg' ? 'html' : (current.mode as PandocInputFormat);
    const input =
      current.mode === 'wysiwyg' ? currentHtml() : current.sources[current.mode as SourceMode];
    if (modeFormat === format) {
      await client.document.writeFile.mutate({ path: sourcePath, text: input });
      return;
    }
    if (format === 'plain') {
      const text = current.mode === 'wysiwyg' ? nodePlainText(currentDoc() as TiptapNode) : input;
      await client.document.writeFile.mutate({ path: sourcePath, text });
      return;
    }
    const result = await pandoc(modeFormat, format, input, false, format === 'html');
    await client.document.writeFile.mutate({
      path: sourcePath,
      ...(result.dataBase64 ? { dataBase64: result.dataBase64 } : { text: result.text ?? '' }),
    });
  }, [client, currentDoc, currentHtml, ext, pandoc, pdfBytes, pdfDirty, sourcePath]);

  const save = useCallback(
    async (announce = false) => {
      if (!fileKey || !loadedRef.current) return;
      setSaveStatus('saving');
      try {
        const state = buildState();
        saveDocumentMirror(fileKey, state);
        const results = await Promise.allSettled([
          client.document.state.save.mutate({
            fileKey,
            state: { ...state, pageSetup: wirePageSetup(state.pageSetup) },
          }),
          writeWorkspaceFile(),
        ]);
        const failed = results.filter((result) => result.status === 'rejected');
        dirtyRef.current = false;
        setSaveStatus(failed.length > 0 ? 'error' : 'saved');
        if (announce) {
          toast.add({
            title:
              failed.length > 0
                ? t('document.savedLocally', 'Saved locally (server unavailable)')
                : t('document.saved', 'Saved'),
            description: sourcePath ?? title,
          });
        }
      } catch {
        setSaveStatus('error');
      }
    },
    [buildState, client, fileKey, sourcePath, t, title, writeWorkspaceFile],
  );
  const saveRef = useRef(save);
  saveRef.current = save;

  const markDirty = useCallback(() => {
    if (!loadedRef.current) return;
    dirtyRef.current = true;
    setSaveStatus('unsaved');
  }, []);

  useEffect(() => {
    void [
      docJson,
      sources,
      pageSetup,
      comments,
      customStyles,
      savedStyleSets,
      activeStyleSetId,
      mode,
    ]; // trigger only: content deps are the autosave trigger
    if (!loadedRef.current || autosaveSetting === false) return;
    if (saveStatus !== 'unsaved') return;
    const timer = setTimeout(() => void saveRef.current(false), autosaveIntervalSeconds * 1000);
    return () => clearTimeout(timer);
  }, [
    saveStatus,
    docJson,
    sources,
    pageSetup,
    comments,
    customStyles,
    savedStyleSets,
    activeStyleSetId,
    mode,
    autosaveSetting,
    autosaveIntervalSeconds,
  ]);

  // ---- export -------------------------------------------------------------
  const exportAs = useCallback(
    async (format: 'pdf' | 'docx' | 'odt' | 'md' | 'tex' | 'html' | 'typ' | 'txt') => {
      const base = title.replace(/\.[^.]+$/, '') || 'document';
      try {
        if (format === 'pdf') {
          downloadBytes(await compileCurrentToPdf(), `${base}.pdf`, EXPORT_MIME.pdf);
          return;
        }
        const current = stateRef.current;
        if (format === 'typ') {
          const source = await withPageSetupSource(await toTypstBody(), current.pageSetup);
          downloadText(source, `${base}.typ`);
          return;
        }
        const to: PandocFormat =
          format === 'md'
            ? 'markdown'
            : format === 'tex'
              ? 'latex'
              : format === 'txt'
                ? 'plain'
                : format;
        let from: PandocInputFormat;
        let input: string;
        if (current.mode === 'wysiwyg') {
          from = 'html';
          input = currentHtml();
        } else if (current.mode === 'pdf') {
          from = 'typst';
          input = (await client.document.typst.serialize.mutate({ doc: await extractToDoc() }))
            .source;
        } else {
          from = current.mode;
          input = current.sources[current.mode];
        }
        if (from === to) {
          downloadText(input, `${base}.${format}`, EXPORT_MIME[format]);
          return;
        }
        const result = await pandoc(from, to, input, false, to === 'html');
        if (result.dataBase64) {
          downloadBytes(base64ToBytes(result.dataBase64), `${base}.${format}`, EXPORT_MIME[format]);
        } else {
          downloadText(result.text ?? '', `${base}.${format}`, EXPORT_MIME[format]);
        }
      } catch (error) {
        toast.add({
          title: t('document.exportFailed', 'Export failed'),
          description: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [
      client,
      compileCurrentToPdf,
      currentHtml,
      extractToDoc,
      pandoc,
      t,
      title,
      toTypstBody,
      withPageSetupSource,
    ],
  );

  const uploadAndOpen = useCallback(
    async (file: File) => {
      if (!isDocumentPath(file.name)) {
        toast.add({ title: t('document.unsupportedType', 'Unsupported document type') });
        return;
      }
      const data = await file.arrayBuffer();
      try {
        const result = await client.document.upload.mutate({
          name: file.name,
          dataBase64: bytesToBase64(new Uint8Array(data)),
        });
        toast.add({ title: t('document.uploaded', 'Uploaded'), description: result.path });
        if (onOpenSource) onOpenSource({ kind: 'path', path: result.path });
        else {
          window.dispatchEvent(
            new CustomEvent(OPEN_DOCUMENT_EVENT, { detail: { path: result.path } }),
          );
        }
      } catch {
        if (onOpenSource) onOpenSource({ kind: 'file', name: file.name, data });
        else toast.add({ title: t('document.uploadFailed', 'Upload failed') });
      }
    },
    [client, onOpenSource, t],
  );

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
  const handleCommand = useCallback(
    (action: string) => {
      switch (action) {
        case 'find':
          if (stateRef.current.mode === 'wysiwyg') setFindSignal((n) => n + 1);
          else if (!focusOmnibar()) sourceRef.current?.focus();
          break;
        case 'save':
          void saveRef.current(true);
          break;
        case 'export-pdf':
          void exportAs('pdf');
          break;
        case 'cycle-mode': {
          const order: DocumentMode[] = ['wysiwyg', 'typst', 'latex', 'markdown', 'pdf'];
          const index = order.indexOf(stateRef.current.mode);
          void switchMode(order[(index + 1) % order.length]);
          break;
        }
        case 'toggle-outline':
          setSidebarTab('outline');
          setSidebarOpen((open) => !open);
          break;
        case 'toggle-comments':
          setSidebarTab('comments');
          setSidebarOpen(true);
          break;
      }
    },
    [exportAs, switchMode],
  );

  useEffect(() => registerDocumentCommandHandler(panelId, handleCommand), [panelId, handleCommand]);
  useKeyCommand({
    id: 'document.cycle-mode',
    label: 'Cycle document mode',
    category: 'Document',
    defaultBinding: 'mod+alt+m',
    handler: () => runDocumentCommand('cycle-mode'),
  });
  useKeyCommand({
    id: 'document.export-pdf',
    label: 'Export document as PDF',
    category: 'Document',
    defaultBinding: 'mod+shift+e',
    handler: () => runDocumentCommand('export-pdf'),
  });
  useKeyCommand({
    id: 'document.outline',
    label: 'Toggle document outline',
    category: 'Document',
    defaultBinding: 'mod+shift+o',
    handler: () => runDocumentCommand('toggle-outline'),
  });
  // Cmd+F is registered by PdfViewer (pdf.search) with a fallback to
  // runDocumentCommand('find'); Cmd+S goes through file.save below.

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
          onSubmit: (value) => {
            const found =
              stateRef.current.mode === 'wysiwyg'
                ? wysiwygRef.current?.findNext(value)
                : sourceRef.current?.findNext(value);
            if (!found && value.trim()) {
              toast.add({ title: t('document.noResults', 'No results') });
            }
          },
          suggestions: (query) => {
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
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target for document files
    <div
      data-context="document"
      className="flex h-full flex-col bg-(--main-background)"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find((entry) => isDocumentPath(entry.name));
        if (file) void uploadAndOpen(file);
      }}
    >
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
    </div>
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
      stored = localStorage.getItem(DOCUMENT_APP_MODE_KEY);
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
      localStorage.removeItem(DOCUMENT_APP_MODE_KEY);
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
