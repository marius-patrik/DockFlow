import {
  BookTextIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FolderOpenIcon,
  LinkIcon,
  LoaderCircleIcon,
  MessageSquareIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  UploadIcon,
} from 'lucide-animated';
import { Code2, FilePlus2, FileText, Save } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadDefaultDesign } from '@/components/document/DocumentDesignBar';
import { DocumentSidebar, type DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import { PdfTools, RedactOverlay } from '@/components/document/PdfTools';
import { type SourceApi, SourceEditor } from '@/components/document/SourceEditor';
import { type WysiwygApi, WysiwygEditor } from '@/components/document/WysiwygEditor';
import { NumericInput } from '@/components/NumericInput';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import {
  HoverAnimatedIcon,
  toolbarAnimatedIcon,
  wrappedAnimatedIcon,
} from '@/components/pdf/animated-icon';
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
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  applyMarginPreset,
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
  MARGIN_PRESETS,
  type MarginPresetId,
  marginPresetFor,
  modeForPath,
  OPEN_DOCUMENT_EVENT,
  OPEN_PDF_EVENT,
  type OpenDocumentDetail,
  PAPER_SIZES,
  type PageSetup,
  type PandocFormat,
  type PandocInputFormat,
  type PaperSizeId,
  pageMargins,
  pandocFormatForExtension,
  registerDocumentCommandHandler,
  runDocumentCommand,
  takePendingDocumentSource,
  wirePageSetup,
  withPageMargins,
} from '@/lib/document';
import { applyPageSetupToTypstSource, normalizePageSetup } from '@/lib/document/page-setup';
import { normalizeStyleSets } from '@/lib/document/style-sets/normalize-style-sets';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import {
  type CapturedFormatting,
  type DocumentStyle,
  normalizeCustomStyles,
  styleCatalogue,
  stylesInUse,
} from '@/lib/document/styles';
import {
  DOCUMENT_TEMPLATES,
  type DocumentTemplateId,
  sourceStatistics,
  templatePreviewBlocks,
  tiptapStatistics,
} from '@/lib/document/templates';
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
import { PdfViewer } from './PdfPanel';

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

type SourceMode = 'typst' | 'latex' | 'markdown';
type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

const MODES: Array<{ id: DocumentMode; label: string }> = [
  { id: 'wysiwyg', label: 'Editor' },
  { id: 'typst', label: 'Typst' },
  { id: 'latex', label: 'LaTeX' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'pdf', label: 'PDF' },
];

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
    source.kind === 'untitled' ? 'wysiwyg' : modeForPath(title),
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
  const pandoc = useCallback(
    async (
      from: PandocInputFormat,
      to: PandocFormat,
      input: string,
      inputBase64 = false,
      standalone = false,
    ) => {
      const result = await client.document.convert.mutate({
        from,
        to,
        input,
        inputBase64,
        standalone,
      });
      return result;
    },
    [client],
  );

  const currentHtml = useCallback((): string => {
    return wysiwygRef.current?.editor.getHTML() ?? htmlRef.current;
  }, []);

  const currentDoc = useCallback((): unknown => {
    return wysiwygRef.current?.editor.getJSON() ?? stateRef.current.docJson;
  }, []);

  /** Typst body (no preamble) for the current content, any mode. */
  // biome-ignore lint/correctness/useExhaustiveDependencies: extractToDoc is stable via pdfDoc/t; declared below
  const toTypstBody = useCallback(async (): Promise<string> => {
    const current = stateRef.current;
    switch (current.mode) {
      case 'typst':
        return current.sources.typst;
      case 'wysiwyg': {
        const { source: body, unsupported } = await client.document.typst.serialize.mutate({
          doc: currentDoc(),
          styles: current.customStyles,
        });
        if (unsupported.length > 0) {
          toast.add({
            title: t('document.conversionLossy', 'Some content could not convert to Typst'),
            description: unsupported.join(', '),
          });
        }
        return body;
      }
      case 'markdown':
      case 'latex': {
        const result = await pandoc(current.mode, 'typst', current.sources[current.mode]);
        return result.text ?? '';
      }
      case 'pdf': {
        const doc = await extractToDoc();
        return (await client.document.typst.serialize.mutate({ doc, styles: current.customStyles }))
          .source;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, currentDoc, pandoc, t]);

  const extractToDoc = useCallback(async (): Promise<unknown> => {
    if (!pdfBytes) throw new Error(t('document.pdfNotLoaded', 'PDF is not loaded yet'));
    const result = await client.document.pdf.extractText.mutate({
      dataBase64: bytesToBase64(pdfBytes),
    });
    return result.doc;
  }, [client, pdfBytes, t]);

  /**
   * Typst source with the page-setup preamble applied. The server
   * preamble takes the contract page setup; the full paper size and
   * per-side margins are then written into its `#set page(…)` clause.
   * A body carrying its own `#set page(…)` is left untouched.
   */
  const withPageSetupSource = useCallback(
    async (body: string, setup: DocumentPageSetup): Promise<string> => {
      if (/^\s*#set page\(/m.test(body)) return body;
      const { source } = await client.document.typst.applyPreamble.mutate({
        body,
        pageSetup: wirePageSetup(setup),
      });
      return applyPageSetupToTypstSource(source, setup);
    },
    [client],
  );

  const compileCurrentToPdf = useCallback(async (): Promise<Uint8Array> => {
    const current = stateRef.current;
    if (current.mode === 'pdf' && pdfBytes) return pdfBytes;
    const body = await toTypstBody();
    const result = await client.document.compileTypst.mutate({
      source: await withPageSetupSource(body, current.pageSetup),
    });
    return base64ToBytes(result.dataBase64);
  }, [client, pdfBytes, toTypstBody, withPageSetupSource]);

  const seedEditor = useCallback((seed: unknown) => {
    setEditorSeed(seed);
    setEditorKey((key) => key + 1);
    if (typeof seed === 'object' && seed !== null) setDocJson(seed);
  }, []);

  const switchMode = useCallback(
    async (next: DocumentMode) => {
      const current = stateRef.current;
      if (next === current.mode || converting) return;
      setConverting(true);
      try {
        if (next === 'wysiwyg') {
          if (current.mode === 'typst') {
            const { doc, unsupported, styles } = await client.document.typst.parse.mutate({
              source: current.sources.typst,
            });
            if (styles?.length) setCustomStyles(normalizeCustomStyles(styles));
            if (unsupported.length > 0) {
              toast.add({
                title: t('document.conversionLossy', 'Some Typst could not convert to the editor'),
                description: unsupported.join(', '),
              });
            }
            seedEditor(doc);
          } else if (current.mode === 'markdown' || current.mode === 'latex') {
            const result = await pandoc(current.mode, 'html', current.sources[current.mode]);
            seedEditor(result.text ?? '');
          } else if (current.mode === 'pdf') {
            seedEditor(await extractToDoc());
            toast.add({
              title: t('document.extracted', 'Text extracted to editor'),
              description: t(
                'document.extractedHint',
                'Layout is approximated; check headings and tables.',
              ),
            });
          }
        } else if (next === 'pdf') {
          const bytes = await compileCurrentToPdf();
          setPdfOverride({
            kind: 'file',
            name: title.toLowerCase().endsWith('.pdf') ? title : `${title}.pdf`,
            data: bytes.buffer.slice(
              bytes.byteOffset,
              bytes.byteOffset + bytes.byteLength,
            ) as ArrayBuffer,
          });
          setPdfVersion((version) => version + 1);
          setPdfDirty(false);
        } else {
          // Source modes.
          let text: string;
          if (current.mode === next) {
            text = current.sources[next];
          } else if (next === 'typst') {
            text = await toTypstBody();
          } else if (current.mode === 'wysiwyg') {
            const result = await pandoc('html', next, currentHtml());
            text = result.text ?? '';
          } else if (current.mode === 'pdf') {
            const doc = await extractToDoc();
            const typst = (
              await client.document.typst.serialize.mutate({ doc, styles: current.customStyles })
            ).source;
            const result = await pandoc('typst', next, typst);
            text = result.text ?? '';
          } else {
            const result = await pandoc(
              current.mode,
              next,
              current.sources[current.mode as SourceMode],
            );
            text = result.text ?? '';
          }
          setSources((previous) => ({ ...previous, [next]: text }));
        }
        setMode(next);
        dirtyRef.current = true;
        setSaveStatus('unsaved');
      } catch (error) {
        toast.add({
          title: t('document.convertFailed', 'Conversion failed'),
          description: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setConverting(false);
      }
    },
    [
      client,
      compileCurrentToPdf,
      converting,
      currentHtml,
      extractToDoc,
      pandoc,
      seedEditor,
      t,
      title,
      toTypstBody,
    ],
  );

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
          } else if (initialMode === 'wysiwyg' && format && format !== 'plain') {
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: content deps are the autosave trigger
  useEffect(() => {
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
  const exportItems = (
    [
      ['pdf', 'PDF'],
      ['docx', 'Word (.docx)'],
      ['odt', 'OpenDocument (.odt)'],
      ['md', 'Markdown'],
      ['tex', 'LaTeX'],
      ['typ', 'Typst'],
      ['html', 'HTML'],
      ['txt', 'Plain text'],
    ] as const
  ).map(([format, label]) => ({
    id: `document.export.${format}`,
    label,
    onSelect: () => void exportAs(format),
  }));

  useToolbarContributions(panelId, {
    menus: {
      file: [
        ...(onOpenSource
          ? [
              {
                id: 'document.open',
                label: t('document.open', 'Open document…'),
                icon: toolbarAnimatedIcon(FolderOpenIcon),
                onSelect: () => fileInputRef.current?.click(),
              },
              {
                id: 'document.new',
                label: t('document.new', 'New document'),
                icon: FilePlus2,
                submenu: (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map(
                  (template) => ({
                    id: `document.new.${template}`,
                    label: t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label),
                    onSelect: () =>
                      onOpenSource({
                        kind: 'untitled',
                        id: crypto.randomUUID(),
                        template,
                      }),
                  }),
                ),
              },
            ]
          : []),
        {
          id: 'file.save',
          label: t('document.save', 'Save'),
          icon: Save,
          shortcut: '⌘S',
          separatorBefore: Boolean(onOpenSource),
          onSelect: () => void saveRef.current(true),
        },
        {
          id: 'document.save-as',
          label: t('document.saveAs', 'Save as…'),
          icon: Save,
          onSelect: () => {
            setSaveAsPath(sourcePath ?? `documents/${title.replace(/\.[^.]+$/, '')}.md`);
            setSaveAsOpen(true);
          },
        },
        {
          id: 'document.export',
          label: t('document.export', 'Export'),
          icon: toolbarAnimatedIcon(DownloadIcon),
          submenu: exportItems,
        },
      ],
      edit: [
        {
          id: 'document.find',
          label: t('document.find', 'Find & replace'),
          icon: toolbarAnimatedIcon(SearchIcon),
          shortcut: '⌘F',
          onSelect: () => handleCommand('find'),
        },
        {
          id: 'document.comment',
          label: t('document.addComment', 'Add comment'),
          icon: toolbarAnimatedIcon(MessageSquareIcon),
          disabled: mode !== 'wysiwyg',
          onSelect: () => {
            setPendingQuote('');
            setSidebarTab('comments');
            setSidebarOpen(true);
          },
        },
      ],
      view: [
        ...MODES.map((entry) => ({
          id: `document.mode.${entry.id}`,
          label: t(`document.mode.${entry.id}`, entry.label),
          checked: mode === entry.id,
          onSelect: () => void switchMode(entry.id),
        })),
        {
          id: 'document.sidebar',
          label: sidebarOpen
            ? t('document.hideSidebar', 'Hide sidebar')
            : t('document.showSidebar', 'Show sidebar'),
          icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
          checked: sidebarOpen,
          separatorBefore: true,
          onSelect: () => setSidebarOpen((open) => !open),
        },
        {
          id: 'document.pdf-tools',
          label: t('document.pdfTools', 'PDF tools'),
          icon: toolbarAnimatedIcon(FileTextIcon),
          checked: pdfToolsOpen,
          disabled: mode !== 'pdf',
          onSelect: () => setPdfToolsOpen((open) => !open),
        },
      ],
      panel: {
        label: t('document.title', 'Document'),
        items: [
          {
            id: 'document.cycle-mode',
            label: t('document.cycleMode', 'Cycle mode'),
            shortcut: '⌥⌘M',
            onSelect: () => handleCommand('cycle-mode'),
          },
          {
            id: 'document.export-pdf',
            label: t('document.exportPdf', 'Export as PDF'),
            icon: toolbarAnimatedIcon(DownloadIcon),
            shortcut: '⇧⌘E',
            onSelect: () => void exportAs('pdf'),
          },
          {
            id: 'document.outline',
            label: t('document.outline', 'Outline'),
            icon: toolbarAnimatedIcon(BookTextIcon),
            shortcut: '⇧⌘O',
            separatorBefore: true,
            onSelect: () => handleCommand('toggle-outline'),
          },
          {
            id: 'document.comments',
            label: t('document.comments', 'Comments'),
            icon: toolbarAnimatedIcon(MessageSquareIcon),
            onSelect: () => handleCommand('toggle-comments'),
          },
          {
            id: 'document.page-setup',
            label: t('document.pageSetupMenu', 'Page setup…'),
            icon: toolbarAnimatedIcon(FileTextIcon),
            separatorBefore: true,
            onSelect: () => setPageSetupOpen(true),
          },
          {
            id: 'document.margins',
            label: t('document.marginsMenu', 'Margins'),
            submenu: (Object.keys(MARGIN_PRESETS) as MarginPresetId[]).map((preset) => ({
              id: `document.margins.${preset}`,
              label: t(`document.marginPreset.${preset}`, MARGIN_PRESETS[preset].label),
              checked: marginPresetFor(pageSetup) === preset,
              onSelect: () => applyPageSetup(applyMarginPreset(pageSetup, preset)),
            })),
          },
          {
            id: 'document.paper-size',
            label: t('document.paperSizeMenu', 'Paper size'),
            submenu: (Object.keys(PAPER_SIZES) as PaperSizeId[]).map((paper) => ({
              id: `document.paper.${paper}`,
              label: `${PAPER_SIZES[paper].label} (${PAPER_SIZES[paper].widthCm} × ${PAPER_SIZES[paper].heightCm} cm)`,
              checked: pageSetup.paper === paper,
              onSelect: () => applyPageSetup({ ...pageSetup, paper }),
            })),
          },
          {
            id: 'document.word-count',
            label: t('document.wordCount', 'Word count…'),
            icon: toolbarAnimatedIcon(BookTextIcon),
            onSelect: () => setWordCountOpen(true),
          },
          ...(mode === 'pdf'
            ? [
                {
                  id: 'document.extract',
                  label: t('document.extractToEditor', 'Extract text to editor'),
                  icon: toolbarAnimatedIcon(FileTextIcon),
                  onSelect: () => void switchMode('wysiwyg'),
                },
              ]
            : []),
        ],
      },
    },
    actions: [
      {
        id: 'file.save',
        label:
          saveStatus === 'unsaved'
            ? t('document.saveDirty', 'Save (unsaved changes)')
            : t('document.save', 'Save'),
        icon: Save,
        shortcut: '⌘S',
        onSelect: () => void saveRef.current(true),
      },
      {
        id: 'document.export-pdf',
        label: t('document.exportPdf', 'Export as PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        onSelect: () => void exportAs('pdf'),
      },
      {
        id: 'document.find',
        label: t('document.find', 'Find & replace'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        onSelect: () => handleCommand('find'),
      },
      {
        id: 'document.mode',
        label: `${t('document.mode', 'Mode')}: ${t(
          `document.mode.${mode}`,
          MODES.find((entry) => entry.id === mode)?.label ?? mode,
        )}`,
        icon: toolbarAnimatedIcon(FileTextIcon),
        disabled: converting || loading,
        submenu: MODES.map((entry) => ({
          id: `document.mode.${entry.id}`,
          label: t(`document.mode.${entry.id}`, entry.label),
          checked: mode === entry.id,
          onSelect: () => void switchMode(entry.id),
        })),
      },
      {
        id: 'document.sidebar',
        label: sidebarOpen
          ? t('document.hideSidebar', 'Hide sidebar')
          : t('document.showSidebar', 'Show sidebar'),
        icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
        checked: sidebarOpen,
        onSelect: () => {
          setSidebarOpen((open) => {
            localStorage.setItem('dockflow-document-sidebar', open ? 'closed' : 'open');
            return !open;
          });
        },
      },
      ...(mode === 'pdf'
        ? [
            {
              id: 'document.pdf-tools',
              label: t('document.pdfTools', 'PDF tools'),
              icon: toolbarAnimatedIcon(EyeIcon),
              checked: pdfToolsOpen,
              onSelect: () => setPdfToolsOpen((open) => !open),
            },
          ]
        : []),
    ],
    context: [
      {
        id: 'file.save',
        label: t('document.save', 'Save'),
        icon: Save,
        shortcut: '⌘S',
        onSelect: () => void saveRef.current(true),
      },
      {
        id: 'document.export',
        label: t('document.export', 'Export'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        submenu: exportItems,
      },
      {
        id: 'document.find',
        label: t('document.find', 'Find & replace'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        separatorBefore: true,
        onSelect: () => handleCommand('find'),
      },
      {
        id: 'document.page-setup',
        label: t('document.pageSetupMenu', 'Page setup…'),
        icon: toolbarAnimatedIcon(FileTextIcon),
        onSelect: () => setPageSetupOpen(true),
      },
      {
        id: 'document.word-count',
        label: t('document.wordCount', 'Word count…'),
        icon: toolbarAnimatedIcon(BookTextIcon),
        onSelect: () => setWordCountOpen(true),
      },
    ],
    status: [
      {
        id: 'document.status',
        label: [
          sourcePath ?? title,
          converting ? t('document.converting', 'Converting…') : null,
          t(`document.mode.${mode}`, mode),
          saveStatus === 'saving'
            ? t('document.saving', 'Saving…')
            : saveStatus === 'unsaved'
              ? t('document.unsaved', 'Unsaved')
              : saveStatus === 'error'
                ? t('document.saveError', 'Save error (kept locally)')
                : t('document.saved', 'Saved'),
          tools && (tools.pandoc === null || tools.typst === null)
            ? t('document.toolsMissing', 'pandoc/typst binary missing')
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        icon: toolbarAnimatedIcon(FileTextIcon),
      },
      ...(mode !== 'pdf'
        ? [
            {
              id: 'document.word-count',
              label: t('document.counts', {
                words: statistics.words,
                characters: statistics.characters,
                defaultValue: `${statistics.words} words · ${statistics.characters} characters`,
              }),
              icon: toolbarAnimatedIcon(BookTextIcon),
            },
          ]
        : []),
    ],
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
      <div className="flex min-h-0 flex-1">
        {sidebarOpen && mode !== 'pdf' ? (
          <DocumentSidebar
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            outline={outline}
            onOutlineJump={outlineJump}
            comments={comments}
            pendingQuote={pendingQuote}
            author={session.user?.name ?? session.user?.email ?? ''}
            onAddComment={addComment}
            onCancelPendingComment={() => setPendingQuote(null)}
            onCommentJump={(comment) => {
              if (comment.quote) wysiwygRef.current?.selectQuote(comment.quote);
            }}
            onCommentResolve={(id) => {
              setComments((previous) =>
                previous.map((entry) =>
                  entry.id === id ? { ...entry, resolved: !entry.resolved } : entry,
                ),
              );
              markDirty();
            }}
            onCommentDelete={(id) => {
              setComments((previous) => previous.filter((entry) => entry.id !== id));
              markDirty();
            }}
            // Sidebar/editor still type the contract page setup; the
            // runtime object carries the full paper/margins through.
            pageSetup={pageSetup as PageSetup}
            onPageSetup={(setup) => applyPageSetup(setup as DocumentPageSetup)}
            stylesInUse={stylesInUse(docJson, styleCatalogue(customStyles))}
            currentStyleId={wysiwygRef.current?.currentParagraphStyleId() ?? 'normal'}
            onApplyStyle={(styleId, kind) => {
              if (kind === 'paragraph') wysiwygRef.current?.applyParagraphStyle(styleId);
              else wysiwygRef.current?.applyCharacterStyle(styleId);
            }}
            customStyles={customStyles}
            onCustomStylesChange={(styles) => {
              setCustomStyles(styles);
              markDirty();
            }}
            capturedFormatting={capturedFormatting}
            savedStyleSets={savedStyleSets}
            activeStyleSetId={activeStyleSetId}
            onStyleSetStateChange={(sets, activeId) => {
              setSavedStyleSets(sets);
              setActiveStyleSetId(activeId);
              markDirty();
            }}
            onClearDirectFormatting={() => wysiwygRef.current?.clearDirectFormatting()}
            onClearStyleKeepingDirect={() => wysiwygRef.current?.clearStyleKeepingDirect()}
            onInsertStyleSeparator={() => wysiwygRef.current?.insertStyleSeparator()}
          />
        ) : null}
        {loading ? (
          <div className="grid flex-1 gap-3 p-6">
            <Skeleton className="mx-auto h-[70vh] w-full max-w-2xl" />
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <HoverAnimatedIcon icon={LoaderCircleIcon} size={16} className="animate-spin" />
              {t('document.loading', { title, defaultValue: `Loading ${title}…` })}
            </p>
          </div>
        ) : mode === 'wysiwyg' ? (
          <WysiwygEditor
            key={editorKey}
            panelId={panelId}
            initialDoc={editorSeed}
            pageSetup={pageSetup as PageSetup}
            onPageSetup={(setup) => applyPageSetup(setup as DocumentPageSetup)}
            documentTitle={title}
            findSignal={findSignal}
            onChange={(doc, html) => {
              setDocJson(doc);
              htmlRef.current = html;
              markDirty();
            }}
            onReady={(api) => {
              wysiwygRef.current = api;
              if (api) {
                setDocJson(api.editor.getJSON());
                htmlRef.current = api.editor.getHTML();
              }
            }}
            onAddComment={(quote) => {
              setPendingQuote(quote);
              setSidebarTab('comments');
              setSidebarOpen(true);
            }}
            // Word count derives from docJson (statistics) so the
            // status bar and dialog always agree.
            onCounts={() => undefined}
            customStyles={customStyles}
            onRevealFormatting={() => {
              setSidebarTab('styles');
              setSidebarOpen(true);
              setCapturedFormatting(wysiwygRef.current?.captureFormatting() ?? null);
            }}
            onSelectionChange={() => {
              const captured = wysiwygRef.current?.captureFormatting() ?? null;
              setCapturedFormatting((previous) =>
                JSON.stringify(previous) === JSON.stringify(captured) ? previous : captured,
              );
            }}
          />
        ) : mode === 'pdf' ? (
          <>
            <div className="min-w-0 flex-1">
              <PdfViewer
                key={`pdf-${pdfVersion}-${pdfSource.kind === 'path' ? pdfSource.path : pdfSource.kind === 'url' ? pdfSource.url : pdfSource.name}`}
                panelId={panelId}
                source={pdfSource}
                onOpenSource={
                  onOpenSource
                    ? (next) => {
                        if (next.kind === 'path') onOpenSource({ kind: 'path', path: next.path });
                        else if (next.kind === 'url') onOpenSource({ kind: 'url', url: next.url });
                        else onOpenSource({ kind: 'file', name: next.name, data: next.data });
                      }
                    : undefined
                }
                onBytesChange={(bytes) => setPdfBytes(bytes)}
                onDocReady={(doc) => setPdfDoc(doc)}
                fileKeyOverride={fileKey ?? undefined}
                pageOverlay={(page) => (
                  <RedactOverlay
                    page={page}
                    rects={redactRects}
                    active={redactMode}
                    onAddRect={(rect) => setRedactRects((previous) => [...previous, rect])}
                  />
                )}
              />
            </div>
            {pdfToolsOpen ? (
              <PdfTools
                bytes={pdfBytes}
                doc={pdfDoc}
                title={title}
                redactMode={redactMode}
                redactRects={redactRects}
                onRedactMode={setRedactMode}
                onRedactRects={setRedactRects}
                onReplaceBytes={(bytes, label) => {
                  if (pdfBytes) setPdfUndo((previous) => [...previous.slice(-9), pdfBytes]);
                  setPdfOverride({
                    kind: 'file',
                    name: title.toLowerCase().endsWith('.pdf') ? title : `${title}.pdf`,
                    data: bytes.buffer.slice(
                      bytes.byteOffset,
                      bytes.byteOffset + bytes.byteLength,
                    ) as ArrayBuffer,
                  });
                  setPdfVersion((version) => version + 1);
                  setPdfDirty(true);
                  markDirty();
                  toast.add({ title: label });
                }}
                onExtractToEditor={() => void switchMode('wysiwyg')}
                canUndo={pdfUndo.length > 0}
                onUndo={() => {
                  const previous = pdfUndo[pdfUndo.length - 1];
                  if (!previous) return;
                  setPdfUndo((stack) => stack.slice(0, -1));
                  setPdfOverride({
                    kind: 'file',
                    name: title.toLowerCase().endsWith('.pdf') ? title : `${title}.pdf`,
                    data: previous.buffer.slice(
                      previous.byteOffset,
                      previous.byteOffset + previous.byteLength,
                    ) as ArrayBuffer,
                  });
                  setPdfVersion((version) => version + 1);
                  setPdfDirty(true);
                  markDirty();
                }}
              />
            ) : null}
          </>
        ) : (
          <SourceEditor
            mode={mode}
            value={sources[mode]}
            path={
              sourcePath ?? `untitled.${mode === 'typst' ? 'typ' : mode === 'latex' ? 'tex' : 'md'}`
            }
            onChange={(value) => {
              setSources((previous) => ({ ...previous, [mode]: value }));
              markDirty();
            }}
            onReady={(api) => {
              sourceRef.current = api;
            }}
            compileTypst={async (sourceText) => {
              const result = await client.document.compileTypst.mutate({
                source: await withPageSetupSource(sourceText, pageSetup),
              });
              return base64ToBytes(result.dataBase64);
            }}
          />
        )}
      </div>

      <Dialog open={saveAsOpen} onOpenChange={setSaveAsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.saveAs', 'Save as…')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="document-save-as">
              {t('document.workspacePath', 'Workspace path')}
            </Label>
            <Input
              id="document-save-as"
              value={saveAsPath}
              autoFocus
              placeholder="documents/report.md"
              onChange={(event) => setSaveAsPath(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t(
                'document.saveAsHint',
                'Extension decides the format: .md, .typ, .tex, .docx, .odt, .html, .txt, .pdf.',
              )}
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSaveAsOpen(false)}>
              {t('document.cancel', 'Cancel')}
            </Button>
            <Button
              disabled={!isDocumentPath(saveAsPath.trim())}
              onClick={() => {
                const path = saveAsPath.trim();
                setSaveAsOpen(false);
                void (async () => {
                  try {
                    const targetExt = documentExtension(path);
                    if (targetExt === 'pdf') {
                      await client.document.writeFile.mutate({
                        path,
                        dataBase64: bytesToBase64(await compileCurrentToPdf()),
                      });
                    } else {
                      const format = pandocFormatForExtension(targetExt);
                      const current = stateRef.current;
                      const from: PandocInputFormat =
                        current.mode === 'wysiwyg'
                          ? 'html'
                          : current.mode === 'pdf'
                            ? 'typst'
                            : current.mode;
                      const input =
                        current.mode === 'wysiwyg'
                          ? currentHtml()
                          : current.mode === 'pdf'
                            ? (
                                await client.document.typst.serialize.mutate({
                                  doc: await extractToDoc(),
                                })
                              ).source
                            : current.sources[current.mode as SourceMode];
                      if (!format || from === format) {
                        await client.document.writeFile.mutate({ path, text: input });
                      } else {
                        const result = await pandoc(from, format, input, false, format === 'html');
                        await client.document.writeFile.mutate({
                          path,
                          ...(result.dataBase64
                            ? { dataBase64: result.dataBase64 }
                            : { text: result.text ?? '' }),
                        });
                      }
                    }
                    toast.add({ title: t('document.saved', 'Saved'), description: path });
                    if (onOpenSource) onOpenSource({ kind: 'path', path });
                    else {
                      window.dispatchEvent(
                        new CustomEvent(OPEN_DOCUMENT_EVENT, { detail: { path } }),
                      );
                    }
                  } catch (error) {
                    toast.add({
                      title: t('document.saveFailed', 'Save failed'),
                      description: error instanceof Error ? error.message : String(error),
                    });
                  }
                })();
              }}
            >
              {t('document.save', 'Save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pageSetupOpen} onOpenChange={setPageSetupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.pageSetupTitle', 'Page setup')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="document-paper-size">{t('document.paper', 'Paper size')}</Label>
              <select
                id="document-paper-size"
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                value={pageSetup.paper}
                onChange={(event) =>
                  applyPageSetup({ ...pageSetup, paper: event.target.value as PaperSizeId })
                }
              >
                {(Object.keys(PAPER_SIZES) as PaperSizeId[]).map((paper) => (
                  <option key={paper} value={paper}>
                    {PAPER_SIZES[paper].label} ({PAPER_SIZES[paper].widthCm} ×{' '}
                    {PAPER_SIZES[paper].heightCm} cm)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="document-margin-preset">
                {t('document.marginPreset', 'Margins preset')}
              </Label>
              <select
                id="document-margin-preset"
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                value={marginPresetFor(pageSetup)}
                onChange={(event) => {
                  const preset = event.target.value as MarginPresetId | 'custom';
                  if (preset !== 'custom') {
                    applyPageSetup(applyMarginPreset(pageSetup, preset));
                  }
                }}
              >
                {(Object.keys(MARGIN_PRESETS) as MarginPresetId[]).map((preset) => (
                  <option key={preset} value={preset}>
                    {t(`document.marginPreset.${preset}`, MARGIN_PRESETS[preset].label)}
                  </option>
                ))}
                <option value="custom">{t('document.marginPreset.custom', 'Custom')}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['topCm', t('document.marginTop', 'Top (cm)')],
                  ['bottomCm', t('document.marginBottom', 'Bottom (cm)')],
                  [
                    'leftCm',
                    pageSetup.mirroredMargins
                      ? t('document.marginInside', 'Inside (cm)')
                      : t('document.marginLeft', 'Left (cm)'),
                  ],
                  [
                    'rightCm',
                    pageSetup.mirroredMargins
                      ? t('document.marginOutside', 'Outside (cm)')
                      : t('document.marginRight', 'Right (cm)'),
                  ],
                ] as const
              ).map(([side, label]) => (
                <div key={side} className="grid gap-1">
                  <Label htmlFor={`document-margin-${side}`}>{label}</Label>
                  <NumericInput
                    id={`document-margin-${side}`}
                    min={0}
                    max={10}
                    step={0.1}
                    unit="cm"
                    value={pageMargins(pageSetup)[side]}
                    onChange={(value) =>
                      applyPageSetup(
                        withPageMargins(
                          pageSetup,
                          { ...pageMargins(pageSetup), [side]: value },
                          pageSetup.mirroredMargins ?? false,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pageSetup.mirroredMargins ?? false}
                onChange={(event) =>
                  applyPageSetup(
                    withPageMargins(pageSetup, pageMargins(pageSetup), event.target.checked),
                  )
                }
              />
              {t('document.mirroredMargins', 'Mirrored margins (inside / outside)')}
            </label>
            <p className="text-xs text-muted-foreground">
              {t(
                'document.pageSetupHint',
                'Page setup drives the Typst template for PDF export and the editor page shape.',
              )}
            </p>
          </div>
          <DialogFooter>
            <Button onClick={() => setPageSetupOpen(false)}>{t('document.done', 'Done')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={wordCountOpen} onOpenChange={setWordCountOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('document.wordCountTitle', 'Word count')}</DialogTitle>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 text-sm">
            {mode === 'pdf' && pdfDoc ? (
              <>
                <dt className="text-muted-foreground">{t('document.pages', 'Pages')}</dt>
                <dd className="text-right tabular-nums">{pdfDoc.numPages}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">{t('document.words', 'Words')}</dt>
            <dd className="text-right tabular-nums">{statistics.words}</dd>
            <dt className="text-muted-foreground">
              {t('document.charactersWithSpaces', 'Characters (with spaces)')}
            </dt>
            <dd className="text-right tabular-nums">{statistics.characters}</dd>
            <dt className="text-muted-foreground">
              {t('document.charactersNoSpaces', 'Characters (no spaces)')}
            </dt>
            <dd className="text-right tabular-nums">{statistics.charactersNoSpaces}</dd>
            <dt className="text-muted-foreground">{t('document.paragraphs', 'Paragraphs')}</dt>
            <dd className="text-right tabular-nums">{statistics.paragraphs}</dd>
            <dt className="text-muted-foreground">{t('document.lines', 'Lines')}</dt>
            <dd className="text-right tabular-nums">{statistics.lines}</dd>
          </dl>
          <DialogFooter>
            <Button onClick={() => setWordCountOpen(false)}>{t('document.done', 'Done')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Rendered mini preview of a template document for gallery cards. */
function TemplatePreview({ doc }: { doc: unknown }) {
  const blocks = templatePreviewBlocks(doc);
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none block aspect-[3/4] w-full overflow-hidden rounded-sm border border-black/10 bg-white px-2.5 py-2 text-left text-black/80 shadow-sm"
    >
      {blocks.map((block, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: static preview lines
          key={index}
          className={
            block.kind === 'heading'
              ? `block truncate font-semibold ${block.level === 1 ? 'mb-1 text-[9px]' : 'mt-1 text-[7.5px]'}`
              : 'block truncate text-[6.5px] leading-[1.5] text-black/60'
          }
        >
          {block.kind === 'listItem' ? `• ${block.text}` : block.text || '\u00a0'}
        </span>
      ))}
    </span>
  );
}

/** Empty state for the generic Document panel. */
function DocumentEmptyState({
  panelId,
  onOpenSource,
}: {
  panelId: string;
  onOpenSource: (source: DocumentSource) => void;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const trpcClient = useTRPCClient();
  const client = trpcClient;
  const [url, setUrl] = useState('');
  const [path, setPath] = useState('');
  const [templateQuery, setTemplateQuery] = useState('');
  const [templateCategory, setTemplateCategory] = useState<string>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useToolbarContributions(panelId, {
    menus: {
      file: [
        {
          id: 'document.open',
          label: t('document.open', 'Open document…'),
          icon: toolbarAnimatedIcon(FolderOpenIcon),
          onSelect: () => fileInputRef.current?.click(),
        },
        {
          id: 'document.new',
          label: t('document.new', 'New document'),
          icon: FilePlus2,
          submenu: (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map((template) => ({
            id: `document.new.${template}`,
            label: t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label),
            onSelect: () => onOpenSource({ kind: 'untitled', id: crypto.randomUUID(), template }),
          })),
        },
      ],
    },
    actions: [
      {
        id: 'document.open',
        label: t('document.open', 'Open document…'),
        icon: toolbarAnimatedIcon(FolderOpenIcon),
        onSelect: () => fileInputRef.current?.click(),
      },
    ],
    status: [
      {
        id: 'document.status',
        label: t('document.title', 'Document'),
        icon: toolbarAnimatedIcon(FileTextIcon),
      },
    ],
  });

  if (!session) return <SignInRequired />;

  const templateCategories = [
    ...new Set(
      (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).map(
        (template) => DOCUMENT_TEMPLATES[template].category,
      ),
    ),
  ];
  const filteredTemplates = (Object.keys(DOCUMENT_TEMPLATES) as DocumentTemplateId[]).filter(
    (template) => {
      const entry = DOCUMENT_TEMPLATES[template];
      if (templateCategory !== 'all' && entry.category !== templateCategory) return false;
      const needle = templateQuery.trim().toLowerCase();
      if (!needle) return true;
      return [entry.label, entry.description, entry.category]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    },
  );

  const upload = async (file: File) => {
    const data = await file.arrayBuffer();
    try {
      const result = await client.document.upload.mutate({
        name: file.name,
        dataBase64: bytesToBase64(new Uint8Array(data)),
      });
      onOpenSource({ kind: 'path', path: result.path });
    } catch {
      onOpenSource({ kind: 'file', name: file.name, data });
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target for document files
    <div
      data-context="document"
      className="h-full min-w-0 overflow-y-auto bg-(--main-background)"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = [...event.dataTransfer.files].find((entry) => isDocumentPath(entry.name));
        if (file) void upload(file);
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
          if (file) void upload(file);
        }}
      />
      <Empty className="min-h-full min-w-0">
        <EmptyHeader className="min-w-0">
          <EmptyMedia variant="icon">
            <HoverAnimatedIcon icon={FileTextIcon} size={20} />
          </EmptyMedia>
          <EmptyTitle>{t('document.title', 'Document')}</EmptyTitle>
          <EmptyDescription>
            {t(
              'document.emptyHint',
              'Write in the editor, Typst, LaTeX or Markdown — or open a DOCX, PDF, HTML or text file. Drop a file here to start.',
            )}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="w-full max-w-3xl">
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <div className="grid gap-2">
              <Input
                value={templateQuery}
                onChange={(event) => setTemplateQuery(event.target.value)}
                placeholder={t('document.templateSearch', 'Search templates…')}
                aria-label={t('document.templateSearch', 'Search templates…')}
                className="min-w-0 text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {['all', ...templateCategories].map((category) => (
                  <Button
                    key={category}
                    size="sm"
                    variant={templateCategory === category ? 'default' : 'secondary'}
                    aria-pressed={templateCategory === category}
                    onClick={() => setTemplateCategory(category)}
                  >
                    {category === 'all'
                      ? t('document.templateCategoryAll', 'All')
                      : t(`document.templateCategory.${category}`, category)}
                  </Button>
                ))}
              </div>
            </div>
            {/* auto-fill + min(100%,…) stacks cards in narrow panels instead
                of squeezing them; Button's base whitespace-nowrap/shrink-0
                must be overridden or card text spills over neighbours. */}
            <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-2">
              {filteredTemplates.map((template) => (
                <Button
                  key={template}
                  variant="secondary"
                  className="h-auto w-full min-w-0 shrink flex-col items-stretch justify-start gap-1.5 overflow-hidden px-2.5 py-2.5 text-left whitespace-normal"
                  onClick={() =>
                    onOpenSource({ kind: 'untitled', id: crypto.randomUUID(), template })
                  }
                >
                  <TemplatePreview doc={DOCUMENT_TEMPLATES[template].doc} />
                  <span className="line-clamp-2 w-full min-w-0 text-xs font-medium [overflow-wrap:anywhere]">
                    {t(`document.template.${template}`, DOCUMENT_TEMPLATES[template].label)}
                  </span>
                  <span className="w-full min-w-0 text-[10px] font-normal tracking-wide uppercase opacity-50">
                    {t(
                      `document.templateCategory.${DOCUMENT_TEMPLATES[template].category}`,
                      DOCUMENT_TEMPLATES[template].category,
                    )}
                  </span>
                  <span className="line-clamp-3 w-full min-w-0 text-[11px] font-normal opacity-60 [overflow-wrap:anywhere]">
                    {t(
                      `document.template.${template}Hint`,
                      DOCUMENT_TEMPLATES[template].description,
                    )}
                  </span>
                </Button>
              ))}
            </div>
            {filteredTemplates.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground">
                {t('document.templateNoResults', 'No templates match your search.')}
              </p>
            ) : null}
            <Button
              className="mx-auto h-auto min-h-8 w-full max-w-md min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
              onClick={() => fileInputRef.current?.click()}
            >
              <HoverAnimatedIcon icon={UploadIcon} size={16} />
              {t('document.upload', 'Upload document')}
            </Button>
            <div className="mx-auto flex w-full max-w-md min-w-0 gap-2">
              <Input
                value={path}
                onChange={(event) => setPath(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && path.trim()) {
                    onOpenSource({ kind: 'path', path: path.trim() });
                  }
                }}
                placeholder={t('document.pathPlaceholder', 'Workspace path, e.g. docs/report.md')}
                className="min-w-0 flex-1 text-xs"
              />
              <Button
                variant="secondary"
                className="h-auto min-h-8 min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
                disabled={!path.trim()}
                onClick={() => onOpenSource({ kind: 'path', path: path.trim() })}
              >
                <HoverAnimatedIcon icon={FolderOpenIcon} size={16} />
                {t('document.openAction', 'Open')}
              </Button>
            </div>
            <div className="mx-auto flex w-full max-w-md min-w-0 gap-2">
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && url.trim()) {
                    onOpenSource({ kind: 'url', url: url.trim() });
                  }
                }}
                placeholder="https://example.com/document.pdf"
                className="min-w-0 flex-1 text-xs"
              />
              <Button
                variant="secondary"
                className="h-auto min-h-8 min-w-0 shrink whitespace-normal [overflow-wrap:anywhere]"
                disabled={!url.trim()}
                onClick={() => onOpenSource({ kind: 'url', url: url.trim() })}
              >
                <HoverAnimatedIcon icon={LinkIcon} size={16} />
                {t('document.openAction', 'Open')}
              </Button>
            </div>
          </div>
        </EmptyContent>
      </Empty>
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
    setAppMode(next);
    try {
      localStorage.setItem(DOCUMENT_APP_MODE_KEY, next);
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
  applyPageSetupToTypstSource,
  normalizePageSetup,
              <HoverAnimatedIcon icon={LoaderCircleIcon} size={16} className="animate-spin" />
      className="pointer-events-none block aspect-[3/4] w-full overflow-hidden rounded-sm border border-zinc-200 bg-white px-2.5 py-2 text-left text-zinc-800 shadow-sm"
              : 'block truncate text-[6.5px] leading-[1.5] text-zinc-600'
            <HoverAnimatedIcon icon={FileTextIcon} size={20} />
                <HoverAnimatedIcon icon={FolderOpenIcon} size={16} />
                <HoverAnimatedIcon icon={LinkIcon} size={16} />
            // Design > Set as default: new documents seed from the
            // stored template design (docs/plans/document-design.md).
            const defaultDesign = loadDefaultDesign();
            if (defaultDesign) {
              setPageSetup({
                ...DEFAULT_DOCUMENT_PAGE_SETUP,
                design: defaultDesign,
                fontFamily: defaultDesign.defaults.fontFamily,
                fontSizePt: defaultDesign.defaults.fontSizePt,
 * Generic Document panel (id `document`, legacy alias `pdf`). Listens
 * for `dockflow:open-document` and the legacy browser handoff
 * `dockflow:open-pdf`, consuming pending sources on mount.
            <HoverAnimatedIcon icon={FileTextIcon} size={20} />
                <HoverAnimatedIcon icon={FolderOpenIcon} size={16} />
                <HoverAnimatedIcon icon={LinkIcon} size={16} />
