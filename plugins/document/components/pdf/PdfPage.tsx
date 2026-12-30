import { Button } from '@dockflow/lib/components/ui/button';
import { highlightColorCss } from '@dockflow/lib/highlight-color-css';
import { rotateRect } from '@dockflow/lib/rotate-rect';
import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/hover-animated-icon';
import type { PdfAnnotation, PdfRect } from '@dockflow/plugin-document/functions/pdf';
import { type PDFDocumentProxy, TextLayer } from '@dockflow/plugin-document/functions/pdf-engine';
import { MessageSquareIcon } from 'lucide-animated';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface PageSearchHighlight {
  rect: PdfRect;
  rotation: number;
  active: boolean;
}

interface PdfPageProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  /** Display scale (CSS px per PDF point). */
  scale: number;
  /** Extra clockwise rotation applied on top of the page's own rotation. */
  rotation: number;
  /** Page box at scale 1 for the current rotation (placeholder sizing). */
  size: { width: number; height: number };
  invert: boolean;
  annotations: PdfAnnotation[];
  searchHighlights: PageSearchHighlight[];
  /** When true, the next click places a sticky note. */
  notePlacement: boolean;
  onSize: (page: number, width: number, height: number) => void;
  onPlaceNote: (page: number, point: { x: number; y: number }) => void;
  onAnnotationClick: (annotation: PdfAnnotation) => void;
  registerElement: (page: number, element: HTMLDivElement | null) => void;
  /** Extra overlay (Document panel redact boxes); above text layer. */
  overlay?: ReactNode;
}

function rectStyle(rect: PdfRect): React.CSSProperties {
  return {
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.w * 100}%`,
    height: `${rect.h * 100}%`,
  };
}

/**
 * One PDF page: canvas + selectable text layer + annotation/search
 * overlays. Rendering is lazy — an IntersectionObserver renders pages
 * near the viewport and releases canvas/text DOM for far-away pages
 * (virtualised scrolling for large documents).
 */
export const PdfPage = memo(function PdfPage({
  doc,
  pageNumber,
  scale,
  rotation,
  size,
  invert,
  annotations,
  searchHighlights,
  notePlacement,
  onSize,
  onPlaceNote,
  onAnnotationClick,
  registerElement,
  overlay,
}: PdfPageProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => setNearViewport(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '800px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!nearViewport) {
      setRendered(false);
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (textRef.current) textRef.current.replaceChildren();
      return;
    }
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let textLayer: TextLayer | null = null;
    void (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const totalRotation = (page.rotate + rotation) % 360;
        const base = page.getViewport({ scale: 1, rotation: totalRotation });
        onSize(pageNumber, base.width, base.height);
        const viewport = page.getViewport({ scale, rotation: totalRotation });
        const canvas = canvasRef.current;
        const textContainer = textRef.current;
        if (!canvas || !textContainer) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const context = canvas.getContext('2d');
        if (!context) return;
        renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        textContainer.replaceChildren();
        textLayer = new TextLayer({
          textContentSource: await page.getTextContent(),
          container: textContainer,
          viewport,
        });
        await Promise.all([renderTask.promise, textLayer.render()]);
        if (!cancelled) setRendered(true);
      } catch (error) {
        // RenderingCancelledException on zoom/scroll churn is expected.
        if (
          !cancelled &&
          (error as { name?: string | undefined })?.name !== 'RenderingCancelledException'
        ) {
          console.warn(`PDF page ${pageNumber} render failed`, error);
        }
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [doc, pageNumber, scale, rotation, nearViewport, onSize]);

  const width = Math.round(size.width * scale);
  const height = Math.round(size.height * scale);

  return (
    <div
      ref={(element) => {
        rootRef.current = element;
        registerElement(pageNumber, element);
      }}
      data-pdf-page={pageNumber}
      role="document"
      aria-label={t('a11y.pdfPage', { page: pageNumber })}
      className={`dockflow-pdf-page relative shrink-0 bg-white shadow-md ring-(length:--border-width) ring-black/10 ${
        invert ? 'dockflow-pdf-invert' : ''
      } ${notePlacement ? 'cursor-crosshair' : ''}`}
      style={
        {
          width,
          height,
          '--total-scale-factor': scale,
        } as React.CSSProperties
      }
    >
      {/* Canvas is a visual duplicate of the text layer, which is the
          accessible alternative; hide the (non-focusable) canvas subtree. */}
      <div aria-hidden="true" className="absolute inset-0">
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>
      {!rendered ? (
        <div className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
          {pageNumber}
        </div>
      ) : null}
      {/* Annotation + search overlays sit under the text layer so text
          selection keeps working; note pins re-enable pointer events. */}
      <div className="pointer-events-none absolute inset-0 z-[1]">
        {annotations
          .filter((annotation) => annotation.type === 'highlight')
          .flatMap((annotation) =>
            annotation.rects.map((rect) => (
              <div
                key={`${annotation.id}-${rect.x}-${rect.y}-${rect.w}-${rect.h}`}
                className="absolute rounded-xs mix-blend-multiply"
                style={{
                  ...rectStyle(rotateRect(rect, annotation.rotation, rotation)),
                  backgroundColor: highlightColorCss(annotation.color),
                }}
              />
            )),
          )}
        {searchHighlights.map((highlight) => (
          <div
            key={`search-${highlight.rect.x}-${highlight.rect.y}-${highlight.active}`}
            className={`absolute rounded-xs ${
              highlight.active
                ? 'bg-warning/60 outline outline-(length:--border-width) outline-warning'
                : 'bg-warning/50'
            }`}
            style={rectStyle(rotateRect(highlight.rect, highlight.rotation, rotation))}
          />
        ))}
      </div>
      <div ref={textRef} className="textLayer" />
      {notePlacement ? (
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('pdf.clickToPlaceNote', 'Click on the page to place a note')}
          className="absolute inset-0 z-[2] cursor-crosshair"
          onClick={(event) => {
            if (event.detail === 0) return; // keyboard handled below
            const bounds = event.currentTarget.getBoundingClientRect();
            onPlaceNote(pageNumber, {
              x: (event.clientX - bounds.left) / bounds.width,
              y: (event.clientY - bounds.top) / bounds.height,
            });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onPlaceNote(pageNumber, { x: 0.5, y: 0.5 });
            }
          }}
        />
      ) : null}
      <div className="pointer-events-none absolute inset-0 z-[3]">
        {annotations
          .filter((annotation) => annotation.type === 'note')
          .map((annotation) => {
            const anchor = annotation.rects[0] ?? { x: 0, y: 0, w: 0, h: 0 };
            const point = rotateRect(anchor, annotation.rotation, rotation);
            return (
              <Button
                variant="plain"
                size="none"
                key={annotation.id}
                type="button"
                aria-label={annotation.text || 'Note'}
                className="pointer-events-auto absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow ring-(length:--border-width) ring-black/20"
                style={{
                  left: `${point.x * 100}%`,
                  top: `${point.y * 100}%`,
                  backgroundColor: highlightColorCss(annotation.color),
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onAnnotationClick(annotation);
                }}
              >
                <HoverAnimatedIcon icon={MessageSquareIcon} className="size-3.5 text-black/80" />
              </Button>
            );
          })}
      </div>
      {overlay ? <div className="absolute inset-0 z-[4]">{overlay}</div> : null}
    </div>
  );
});
