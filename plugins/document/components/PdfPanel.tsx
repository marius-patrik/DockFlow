import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/hover-animated-icon';
import { PdfPage } from '@dockflow/plugin-document/components/pdf/PdfPage';
import { PdfSidebar } from '@dockflow/plugin-document/components/pdf/PdfSidebar';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  LoaderCircleIcon,
  LockIcon,
  SearchIcon,
  XIcon,
} from 'lucide-animated';
import type { ReactNode } from 'react';
import './pdf/pdf.css';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { type PdfSource, pdfShortcutAction } from '../functions/pdf';
import type { PDFDocumentProxy } from '../functions/pdf-engine';
import { usePdfViewer } from './PdfPanel/use-pdf-viewer';
import { usePdfViewerCore } from './PdfPanel/use-pdf-viewer-core';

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
  const core = usePdfViewer(
    usePdfViewerCore({
      panelId,
      source,
      onOpenSource,
      onBytesChange,
      onDocReady,
      fileKeyOverride,
      pageOverlay,
    }),
  );
  // usePdfViewer returns a sign-in/error element instead of state.
  if (!('t' in core)) return core;
  const {
    t,
    doc,
    numPages,
    outline,
    loading,
    annotations,
    currentPage,
    rotation,
    sidebarOpen,
    sidebarTab,
    setSidebarTab,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    searchMatches,
    activeMatch,
    searching,
    notePlacement,
    setNotePlacement,
    noteDraft,
    setNoteDraft,
    passwordPrompt,
    passwordValue,
    setPasswordValue,
    isFullscreen,
    rootRef,
    scrollRef,
    searchInputRef,
    fileInputRef,
    invert,
    title,
    sizeFor,
    scale,
    onPageSize,
    jumpToPage,
    onScroll,
    registerElement,
    deleteAnnotation,
    saveNoteDraft,
    stepMatch,
    print,
    handleCommand,
    uploadFile,
    highlightsByPage,
    annotationsByPage,
  } = core;
  if (core.gate) return core.gate;
  return (
    // Application region: page-nav keys and file drop live on the
    // viewer root. tabIndex -1 keeps it click/programmatically
    // focusable (fullscreen focuses it) without a redundant tab stop —
    // its toolbar/sidebar controls are the tab stops and keys bubble.
    <div
      ref={rootRef}
      data-context="pdf"
      role="application"
      aria-label={t('pdf.viewer', { title, defaultValue: `PDF viewer: ${title}` })}
      tabIndex={-1}
      className="flex h-full flex-col bg-(--main-background) outline-none"
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, [contenteditable="true"]')) return;
        const pdfAction = pdfShortcutAction(event);
        if (pdfAction) {
          event.preventDefault();
          if (pdfAction === 'print') print();
          else handleCommand(pdfAction);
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
      {searchOpen ? (
        <div
          className="flex shrink-0 items-center gap-1 border-b border-border bg-(--shell-background) px-2 text-(--shell-foreground)"
          style={{ height: 'var(--density-control-height-lg)' }}
        >
          <HoverAnimatedIcon icon={SearchIcon} className="size-3.5" />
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
            <HoverAnimatedIcon icon={ChevronUpIcon} className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            disabled={searchMatches.length === 0}
            onClick={() => stepMatch(1)}
            aria-label={t('pdf.nextMatch', 'Next match')}
          >
            <HoverAnimatedIcon icon={ChevronDownIcon} className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7"
            onClick={() => setSearchOpen(false)}
            aria-label={t('close', 'Close')}
          >
            <HoverAnimatedIcon icon={XIcon} className="size-4" />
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
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <HoverAnimatedIcon icon={LoaderCircleIcon} className="size-4" />
                {t('pdf.loading', { title, defaultValue: `Loading ${title}…` })}
              </div>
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
              <HoverAnimatedIcon icon={LockIcon} className="size-4" />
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
