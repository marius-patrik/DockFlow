import { handleRovingKeyDown } from '@dockflow/lib/accessibility/handle-roving-key-down';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  BookTextIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  GalleryThumbnailsIcon,
  MessageSquareIcon,
} from 'lucide-animated';
import { Trash2 } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { handleRovingKeyDown } from '@/lib/accessibility/handle-roving-key-down';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { highlightColorCss } from '@/lib/highlight-color-css';
import type { PdfAnnotation } from '@/lib/pdf';
import type { PDFDocumentProxy, PdfOutlineItem } from '@/lib/pdf-engine';

export type PdfSidebarTab = 'thumbnails' | 'outline' | 'annotations';

interface PdfSidebarProps {
  doc: PDFDocumentProxy;
  numPages: number;
  currentPage: number;
  rotation: number;
  outline: PdfOutlineItem[];
  annotations: PdfAnnotation[];
  tab: PdfSidebarTab;
  onTabChange: (tab: PdfSidebarTab) => void;
  onJumpToPage: (page: number) => void;
  onAnnotationJump: (annotation: PdfAnnotation) => void;
  onAnnotationDelete: (annotation: PdfAnnotation) => void;
}

const Thumbnail = memo(function Thumbnail({
  doc,
  pageNumber,
  rotation,
  active,
  onClick,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  rotation: number;
  active: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [near, setNear] = useState(false);
  const [aspect, setAspect] = useState(1.294); // A4-ish until known

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => setNear(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '400px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    fireAndForget(
      'render PDF sidebar thumbnail',
      (async () => {
        try {
          const page = await doc.getPage(pageNumber);
          if (cancelled) return;
          const viewport = page.getViewport({
            scale: 0.25,
            rotation: (page.rotate + rotation) % 360,
          });
          setAspect(viewport.height / viewport.width);
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const context = canvas.getContext('2d');
          if (!context) return;
          task = page.render({ canvas, canvasContext: context, viewport });
          await task.promise;
        } catch {
          // Cancelled / superseded thumbnail renders are fine.
        }
      })(),
    );
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, rotation, near]);

  return (
    <Button
      variant="ghost"
      size="none"
      aria-label={t('a11y.pdfPage', { page: pageNumber })}
      ref={rootRef}
      type="button"
      onClick={onClick}
      className={`flex w-full flex-col items-center gap-1 rounded-md p-1.5 hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
        active ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''
      }`}
    >
      <span
        aria-hidden="true"
        className="block w-full overflow-hidden rounded-sm bg-white shadow ring-(length:--border-width) ring-black/10"
        style={{ aspectRatio: `1 / ${aspect}` }}
      >
        <canvas ref={canvasRef} className="h-full w-full" />
      </span>
      <span className="text-caption text-(--shell-foreground)/70">{pageNumber}</span>
    </Button>
  );
});

function OutlineTree({
  items,
  depth,
  onJumpToPage,
}: {
  items: PdfOutlineItem[];
  depth: number;
  onJumpToPage: (page: number) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  return (
    <div className="flex flex-col">
      {items.map((item, index) => (
        <div key={`${depth}-${item.title}-${item.page ?? item.url ?? index}`}>
          <div
            className="group flex h-7 items-center gap-0.5 rounded-md pe-1 hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
            style={{ paddingInlineStart: 4 + depth * 14 }}
          >
            {item.items.length > 0 ? (
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={collapsed.has(index) ? 'Expand' : 'Collapse'}
                className="grid size-5 shrink-0 place-items-center rounded"
                onClick={() =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(index)) next.delete(index);
                    else next.add(index);
                    return next;
                  })
                }
              >
                <HoverAnimatedIcon
                  icon={collapsed.has(index) ? ChevronRightIcon : ChevronDownIcon}
                  className="size-3.5"
                />
              </Button>
            ) : (
              <span className="size-5 shrink-0" />
            )}
            <Button
              variant="plain"
              size="none"
              type="button"
              disabled={item.page === null && !item.url}
              className="min-w-0 flex-1 truncate text-start text-sm disabled:opacity-50"
              onClick={() => {
                if (item.page !== null) onJumpToPage(item.page);
                else if (item.url) window.open(item.url, '_blank', 'noopener');
              }}
            >
              {item.title}
            </Button>
            {item.page !== null ? (
              <span className="shrink-0 text-caption text-(--shell-foreground)/50">
                {item.page}
              </span>
            ) : null}
          </div>
          {item.items.length > 0 && !collapsed.has(index) ? (
            <OutlineTree items={item.items} depth={depth + 1} onJumpToPage={onJumpToPage} />
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * PDF sidebar, styled like the main/agent sidebars (shell surface vars):
 * thumbnails, outline/TOC, annotations. Collapsing is handled by the
 * panel (toolbar toggle), like AgentPanel's conversation sidebar.
 */
export function PdfSidebar({
  doc,
  numPages,
  currentPage,
  rotation,
  outline,
  annotations,
  tab,
  onTabChange,
  onJumpToPage,
  onAnnotationJump,
  onAnnotationDelete,
}: PdfSidebarProps) {
  const { t } = useTranslation();
  const tabs: Array<{ id: PdfSidebarTab; label: string; icon: typeof GalleryThumbnailsIcon }> = [
    { id: 'thumbnails', label: t('pdf.thumbnails', 'Pages'), icon: GalleryThumbnailsIcon },
    { id: 'outline', label: t('pdf.outline', 'Outline'), icon: BookTextIcon },
    { id: 'annotations', label: t('pdf.annotations', 'Annotations'), icon: MessageSquareIcon },
  ];
  const sortedAnnotations = [...annotations].sort(
    (a, b) => a.page - b.page || a.createdAt.localeCompare(b.createdAt),
  );

  return (
    <aside className="flex w-52 shrink-0 flex-col bg-(--shell-background) text-(--shell-foreground)">
      <div
        className="flex shrink-0 items-center gap-0.5 p-2 pb-1"
        role="tablist"
        aria-label={t('a11y.pdfSidebarTabs')}
        onKeyDown={(event) => handleRovingKeyDown(event, '[role="tab"]')}
      >
        {tabs.map(({ id, label, icon }) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'secondary' : 'ghost'}
            className="h-7 flex-1 px-1 text-xs"
            role="tab"
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => onTabChange(id)}
          >
            <HoverAnimatedIcon icon={icon} className="size-3.5" />
            <span className="truncate">{label}</span>
            {id === 'annotations' && annotations.length > 0 ? (
              <span className="text-mini opacity-60">{annotations.length}</span>
            ) : null}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {tab === 'thumbnails' ? (
          <div className="grid grid-cols-2 gap-1">
            {Array.from({ length: numPages }, (_, index) => index + 1).map((page) => (
              <Thumbnail
                key={page}
                doc={doc}
                pageNumber={page}
                rotation={rotation}
                active={page === currentPage}
                onClick={() => onJumpToPage(page)}
              />
            ))}
          </div>
        ) : tab === 'outline' ? (
          outline.length > 0 ? (
            <OutlineTree items={outline} depth={0} onJumpToPage={onJumpToPage} />
          ) : (
            <p className="px-2 py-3 text-xs text-(--shell-foreground)/60">
              {t('pdf.noOutline', 'This document has no outline.')}
            </p>
          )
        ) : sortedAnnotations.length > 0 ? (
          <div className="flex flex-col gap-0.5">
            {sortedAnnotations.map((annotation) => (
              <div
                key={annotation.id}
                className="group flex items-start gap-1.5 rounded-md px-1.5 py-1.5 hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)"
              >
                <span
                  className="mt-1 size-2.5 shrink-0 rounded-full ring-(length:--border-width) ring-black/15"
                  style={{ backgroundColor: highlightColorCss(annotation.color) }}
                />
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 text-start"
                  onClick={() => onAnnotationJump(annotation)}
                >
                  <span className="block truncate text-sm">
                    {annotation.text || t('pdf.untitledAnnotation', '(no text)')}
                  </span>
                  <span className="block text-caption text-(--shell-foreground)/55">
                    {t('pdf.pageOf', {
                      page: annotation.page,
                      defaultValue: `Page ${annotation.page}`,
                    })}
                    {' · '}
                    {annotation.type === 'note'
                      ? t('pdf.note', 'Note')
                      : t('pdf.highlight', 'Highlight')}
                  </span>
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="size-6 shrink-0 opacity-0 group-hover:opacity-100"
                  aria-label={t('delete', 'Delete')}
                  onClick={() => onAnnotationDelete(annotation)}
                >
                  {/* Trash2: no lucide-animated equivalent. */}
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-2 py-3 text-xs text-(--shell-foreground)/60">
            {t(
              'pdf.noAnnotations',
              'No annotations yet. Select text and highlight it, or add a note.',
            )}
          </p>
        )}
      </div>
    </aside>
  );
}
