/** Extracted from DocumentPanel (ratchet split); behaviour unchanged. */

import { PdfViewer } from '@dockflow/plugin-document/components/PdfPanel';
import { PdfTools, RedactOverlay } from '@dockflow/plugin-document/components/PdfTools';
import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { base64ToBytes, type PdfSource } from '@dockflow/plugin-document/functions/pdf';
import type { PDFDocumentProxy } from '@dockflow/plugin-document/functions/pdf-engine';
import { LoaderCircleIcon } from 'lucide-animated';
import { DocumentSidebar, type DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import { type SourceApi, SourceEditor } from '@/components/document/SourceEditor';
import { type WysiwygApi, WysiwygEditor } from '@/components/document/WysiwygEditor';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import type { useSession } from '@/lib/auth-client';
import { base64ToBytes } from '@/lib/base64-to-bytes';
import type {
  DocumentComment,
  DocumentMode,
  DocumentPageSetup,
  DocumentSource,
  PageSetup,
} from '@/lib/document';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import {
  type CapturedFormatting,
  type DocumentStyle,
  styleCatalogue,
  stylesInUse,
} from '@/lib/document/styles';
import type { outlineFromDoc } from '@/lib/document-outline';
import type { PdfSource } from '@/lib/pdf';
import type { PDFDocumentProxy } from '@/lib/pdf-engine';
import type { useTRPCClient } from '@/lib/trpc';
import type { SourceMode } from './DocumentPanel';

interface DocumentWorkspaceMainProps {
  panelId: string;
  onOpenSource: ((source: DocumentSource) => void) | undefined;
  t: import('i18next').TFunction<'translation', undefined>;
  session: NonNullable<ReturnType<typeof useSession>['data']>;
  client: ReturnType<typeof useTRPCClient>;
  title: string;
  sourcePath: string | null;
  mode: DocumentMode;
  loading: boolean;
  fileKey: string | null;
  docJson: unknown;
  setDocJson: import('react').Dispatch<import('react').SetStateAction<unknown>>;
  editorSeed: unknown;
  editorKey: number;
  sources: Record<SourceMode, string>;
  setSources: import('react').Dispatch<import('react').SetStateAction<Record<SourceMode, string>>>;
  pageSetup: DocumentPageSetup;
  comments: DocumentComment[];
  setComments: import('react').Dispatch<import('react').SetStateAction<DocumentComment[]>>;
  customStyles: DocumentStyle[];
  setCustomStyles: import('react').Dispatch<import('react').SetStateAction<DocumentStyle[]>>;
  savedStyleSets: DocumentStyleSet[];
  setSavedStyleSets: import('react').Dispatch<import('react').SetStateAction<DocumentStyleSet[]>>;
  activeStyleSetId: string | null;
  setActiveStyleSetId: import('react').Dispatch<import('react').SetStateAction<string | null>>;
  capturedFormatting: CapturedFormatting | null;
  setCapturedFormatting: import('react').Dispatch<
    import('react').SetStateAction<CapturedFormatting | null>
  >;
  pendingQuote: string | null;
  setPendingQuote: import('react').Dispatch<import('react').SetStateAction<string | null>>;
  sidebarOpen: boolean;
  setSidebarOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  sidebarTab: DocumentSidebarTab;
  setSidebarTab: import('react').Dispatch<import('react').SetStateAction<DocumentSidebarTab>>;
  pdfToolsOpen: boolean;
  pdfBytes: Uint8Array | null;
  setPdfBytes: import('react').Dispatch<import('react').SetStateAction<Uint8Array | null>>;
  pdfDoc: PDFDocumentProxy | null;
  setPdfDoc: import('react').Dispatch<import('react').SetStateAction<PDFDocumentProxy | null>>;
  setPdfOverride: import('react').Dispatch<import('react').SetStateAction<PdfSource | null>>;
  pdfVersion: number;
  setPdfVersion: import('react').Dispatch<import('react').SetStateAction<number>>;
  pdfUndo: Uint8Array[];
  setPdfUndo: import('react').Dispatch<import('react').SetStateAction<Uint8Array[]>>;
  setPdfDirty: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  redactMode: boolean;
  setRedactMode: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  redactRects: Array<{ page: number; x: number; y: number; w: number; h: number }>;
  setRedactRects: import('react').Dispatch<
    import('react').SetStateAction<
      Array<{ page: number; x: number; y: number; w: number; h: number }>
    >
  >;
  findSignal: number;
  wysiwygRef: import('react').RefObject<WysiwygApi | null>;
  sourceRef: import('react').RefObject<SourceApi | null>;
  htmlRef: import('react').RefObject<string>;
  withPageSetupSource: (body: string, setup: DocumentPageSetup) => Promise<string>;
  switchMode: (next: DocumentMode) => Promise<void>;
  markDirty: () => void;
  outline: ReturnType<typeof outlineFromDoc>;
  outlineJump: (entry: { blockIndex: number }) => void;
  addComment: (text: string) => void;
  applyPageSetup: (setup: DocumentPageSetup) => void;
  pdfSource: PdfSource;
}

export function DocumentWorkspaceMain({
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
}: DocumentWorkspaceMainProps) {
  return (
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
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <HoverAnimatedIcon icon={LoaderCircleIcon} className="size-4 animate-spin" />
            {t('document.loading', { title, defaultValue: `Loading ${title}…` })}
          </div>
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
            if (result.unavailable || !result.dataBase64) {
              throw new Error(result.unavailable ?? 'Typst compilation unavailable');
            }
            return base64ToBytes(result.dataBase64);
          }}
        />
      )}
    </div>
  );
}
