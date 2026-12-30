import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { PdfFormField, RedactRect } from '@dockflow/lib/document-types';
import { downloadBytes } from '@dockflow/lib/download';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  FileTextIcon,
  PenToolIcon,
  RotateCwIcon,
  UploadIcon,
} from 'lucide-animated';
import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelSidebar } from '@/components/panel-sidebar';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { base64ToBytes } from '@/lib/base64-to-bytes';
import { bytesToBase64 } from '@/lib/bytes-to-base64';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { downloadBytes } from '@/lib/document';
import type { PdfFormField, RedactRect } from '@/lib/document-types';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { PDFDocumentProxy } from '@/lib/pdf-engine';
import { useTRPCClient } from '@/lib/trpc';
import { withContentKeys } from '@/lib/with-content-keys';

/**
 * PDF tools drawer for the Document panel: page management
 * (reorder/delete/rotate/split/merge), AcroForm fill, redaction and
 * text extraction. Operations run server-side (document.pdf.* tRPC,
 * .agents/notes/requirements/server-processing-phase-1.md): the client sends the
 * current bytes + edits and receives result bytes, which replace the
 * viewer bytes (panel keeps an undo stack). Redaction defaults to
 * rasterising affected pages (canvas, client rendering) so text is
 * genuinely removed — assembly is server-side.
 */

export function RedactOverlay({
  page,
  rects,
  active,
  onAddRect,
}: {
  page: number;
  rects: RedactRect[];
  active: boolean;
  onAddRect: (rect: RedactRect) => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<RedactRect | null>(null);
  const fraction = (event: React.PointerEvent) => {
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    };
  };
  return (
    <div
      className={`absolute inset-0 ${active ? 'cursor-crosshair' : 'pointer-events-none'}`}
      onPointerDown={(event) => {
        if (!active) return;
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        start.current = fraction(event);
      }}
      onPointerMove={(event) => {
        if (!active || !start.current) return;
        const point = fraction(event);
        setDraft({
          page,
          x: Math.min(start.current.x, point.x),
          y: Math.min(start.current.y, point.y),
          w: Math.abs(point.x - start.current.x),
          h: Math.abs(point.y - start.current.y),
        });
      }}
      onPointerUp={() => {
        if (draft && draft.w > 0.005 && draft.h > 0.005) onAddRect(draft);
        start.current = null;
        setDraft(null);
      }}
    >
      {withContentKeys(
        [...rects.filter((rect) => rect.page === page), ...(draft ? [draft] : [])],
        (rect) => `${rect.x}:${rect.y}:${rect.w}:${rect.h}`,
      ).map(({ key, item: rect }) => (
        <div
          key={key}
          className="absolute bg-black/85 outline outline-(length:--border-width) outline-destructive"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.w * 100}%`,
            height: `${rect.h * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

interface Props {
  bytes: Uint8Array | null;
  doc: PDFDocumentProxy | null;
  title: string;
  redactMode: boolean;
  redactRects: RedactRect[];
  onRedactMode: (active: boolean) => void;
  onRedactRects: (rects: RedactRect[]) => void;
  onReplaceBytes: (bytes: Uint8Array, label: string) => void;
  onExtractToEditor: () => void;
  canUndo: boolean;
  onUndo: () => void;
}

export function PdfTools({
  bytes,
  doc,
  title,
  redactMode,
  redactRects,
  onRedactMode,
  onRedactRects,
  onReplaceBytes,
  onExtractToEditor,
  canUndo,
  onUndo,
}: Props) {
  const { t } = useTranslation();
  const pdf = getDocumentHost().usePdfApi();
  const [pageCount, setPageCount] = useState(0);
  const [splitRange, setSplitRange] = useState('');
  const [splitSubmitted, setSplitSubmitted] = useState(false);
  const splitErrors = splitSubmitted
    ? collectFormErrors([
        {
          fieldId: 'pdf-split-range',
          label: t('document.splitPages'),
          message: splitRange.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [fields, setFields] = useState<PdfFormField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!bytes) {
      setPageCount(0);
      setFields([]);
      return;
    }
    fireAndForget(
      'inspect pdf document',
      (async () => {
        try {
          const { pageCount: count, fields: formFields } = await pdf.toolsInspect({
            dataBase64: bytesToBase64(bytes),
          });
          if (cancelled) return;
          setPageCount(count);
          setFields(formFields);
          setValues(Object.fromEntries(formFields.map((field) => [field.name, field.value])));
        } catch {
          if (!cancelled) setPageCount(doc?.numPages ?? 0);
        }
      })(),
    );
    return () => {
      cancelled = true;
    };
  }, [bytes, doc, pdf]);

  const run = useCallback(
    async (label: string, operation: () => Promise<{ dataBase64: string }>) => {
      setBusy(true);
      try {
        onReplaceBytes(base64ToBytes((await operation()).dataBase64), label);
      } catch (error) {
        toast.add({
          title: t('document.pdfToolFailed', 'PDF operation failed'),
          description: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setBusy(false);
      }
    },
    [onReplaceBytes, t],
  );

  const movePage = (page: number, delta: number) => {
    if (!bytes) return;
    const order = Array.from({ length: pageCount }, (_, index) => index + 1);
    const target = page - 1 + delta;
    if (target < 0 || target >= order.length) return;
    const currentItem = order[page - 1];
    const nextItem = order[target];
    if (currentItem === undefined || nextItem === undefined) return;
    order[page - 1] = nextItem;
    order[target] = currentItem;
    fireAndForget(
      'reorder pdf pages',
      run(t('document.reordered', 'Pages reordered'), () =>
        pdf.toolsReorder({ dataBase64: bytesToBase64(bytes), order }),
      ),
    );
  };

  const deletePage = (page: number) => {
    if (!bytes || pageCount <= 1) return;
    const order = Array.from({ length: pageCount }, (_, index) => index + 1).filter(
      (entry) => entry !== page,
    );
    fireAndForget(
      'delete pdf page',
      run(t('document.pageDeleted', 'Page deleted'), () =>
        pdf.toolsReorder({ dataBase64: bytesToBase64(bytes), order }),
      ),
    );
  };

  const applyRedaction = async (rasterize: boolean) => {
    if (!bytes || redactRects.length === 0) return;
    if (!rasterize) {
      await run(t('document.redactedCover', 'Cover boxes applied (text still in file)'), () =>
        pdf.toolsRedactCover({ dataBase64: bytesToBase64(bytes), rects: redactRects }),
      );
      onRedactRects([]);
      onRedactMode(false);
      return;
    }
    if (!doc) return;
    setBusy(true);
    try {
      const pages = [...new Set(redactRects.map((rect) => rect.page))];
      const replacements = [];
      for (const pageNumber of pages) {
        const page = await doc.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const scale = 2;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        context.fillStyle = '#000';
        for (const rect of redactRects.filter((entry) => entry.page === pageNumber)) {
          context.fillRect(
            rect.x * canvas.width,
            rect.y * canvas.height,
            rect.w * canvas.width,
            rect.h * canvas.height,
          );
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png'),
        );
        if (!blob) throw new Error('Could not rasterise page');
        replacements.push({
          page: pageNumber,
          pngBase64: bytesToBase64(new Uint8Array(await blob.arrayBuffer())),
          width: base.width,
          height: base.height,
        });
      }
      const result = await pdf.toolsRedactRasterized({
        dataBase64: bytesToBase64(bytes),
        replacements,
      });
      onReplaceBytes(
        base64ToBytes(result.dataBase64),
        t('document.redacted', 'Redaction applied (pages rasterised)'),
      );
      onRedactRects([]);
      onRedactMode(false);
    } catch (error) {
      toast.add({
        title: t('document.pdfToolFailed', 'PDF operation failed'),
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  };

  const sectionTitle = 'px-1 pt-3 text-caption font-semibold uppercase tracking-wide opacity-60';

  return (
    <PanelSidebar
      id="pdf-tools"
      side="right"
      defaultWidth={256}
      className="flex flex-col overflow-y-auto border-s border-border bg-(--shell-background) p-2 text-(--shell-foreground)"
    >
      <div className="flex items-center gap-1 px-1">
        <span className="text-sm font-medium">{t('document.pdfTools', 'PDF tools')}</span>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          disabled={!canUndo || busy}
          onClick={onUndo}
        >
          {t('document.undo', 'Undo')}
        </Button>
      </div>

      <div className={sectionTitle}>{t('document.extract', 'Extract')}</div>
      <Button
        size="sm"
        variant="secondary"
        className="mt-1 justify-start text-xs"
        disabled={!doc || busy}
        onClick={onExtractToEditor}
      >
        <HoverAnimatedIcon icon={FileTextIcon} className="size-3.5" />
        {t('document.extractToEditor', 'Extract text to editor')}
      </Button>

      <div className={sectionTitle}>
        {t('document.pages', 'Pages')} ({pageCount})
      </div>
      <div className="mt-1 grid gap-0.5">
        {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
          <div
            key={page}
            className="group flex h-7 items-center gap-0.5 rounded-md px-1.5 text-xs hover:bg-(--shell-accent)"
          >
            <span className="flex-1">
              {t('pdf.pageOf', { page, defaultValue: `Page ${page}` })}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="size-6 p-0"
              aria-label={t('document.moveUp', 'Move up')}
              disabled={busy || page === 1}
              onClick={() => movePage(page, -1)}
            >
              <HoverAnimatedIcon icon={ChevronUpIcon} className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-6 p-0"
              aria-label={t('document.moveDown', 'Move down')}
              disabled={busy || page === pageCount}
              onClick={() => movePage(page, 1)}
            >
              <HoverAnimatedIcon icon={ChevronDownIcon} className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-6 p-0"
              aria-label={t('pdf.rotate', 'Rotate')}
              disabled={busy}
              onClick={() =>
                bytes &&
                void run(t('document.rotated', 'Page rotated'), () =>
                  pdf.toolsRotate({
                    dataBase64: bytesToBase64(bytes),
                    page,
                    deltaDegrees: 90,
                  }),
                )
              }
            >
              <HoverAnimatedIcon icon={RotateCwIcon} className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="size-6 p-0"
              aria-label={t('document.deletePage', 'Delete page')}
              disabled={busy || pageCount <= 1}
              onClick={() => deletePage(page)}
            >
              <Trash2 className="size-(--icon-size-sm)" />
            </Button>
          </div>
        ))}
      </div>
      <div className="mt-2 grid gap-1">
        <Label htmlFor="pdf-split-range" className="text-xs">
          {t('document.splitPages')}
          <RequiredMark />
        </Label>
        <FormErrorSummary errors={splitErrors} />
        <div className="flex gap-1">
          <Input
            id="pdf-split-range"
            value={splitRange}
            onChange={(event) => setSplitRange(event.target.value)}
            placeholder={t('document.splitPlaceholder', 'Pages, e.g. 1-3,5')}
            className="h-7 text-xs"
            aria-required="true"
            aria-invalid={splitErrors.length > 0}
            aria-describedby={splitErrors.length > 0 ? 'pdf-split-range-error' : undefined}
          />
          <Button
            size="sm"
            variant="secondary"
            className="h-7 shrink-0 text-xs"
            disabled={!bytes || busy}
            onClick={() => {
              if (!splitRange.trim()) {
                setSplitSubmitted(true);
                focusFormField('pdf-split-range');
                return;
              }
              setSplitSubmitted(false);
              return (
                bytes &&
                void (async () => {
                  try {
                    const part = await pdf.toolsSplit({
                      dataBase64: bytesToBase64(bytes),
                      range: splitRange.trim(),
                    });
                    downloadBytes(
                      base64ToBytes(part.dataBase64),
                      `${title.replace(/\.pdf$/i, '')}-pages.pdf`,
                      'application/pdf',
                    );
                  } catch (error) {
                    toast.add({
                      title: t('document.pdfToolFailed', 'PDF operation failed'),
                      description: error instanceof Error ? error.message : String(error),
                    });
                  }
                })()
              );
            }}
          >
            <HoverAnimatedIcon icon={DownloadIcon} className="size-3.5" />
            {t('document.split', 'Split')}
          </Button>
        </div>
        {splitErrors.length > 0 ? (
          <p id="pdf-split-range-error" className="text-xs text-destructive">
            {splitErrors[0]?.message}
          </p>
        ) : null}
      </div>
      <Button
        size="sm"
        variant="secondary"
        className="mt-1 justify-start text-xs"
        disabled={!bytes || busy}
        onClick={() => mergeInputRef.current?.click()}
      >
        <HoverAnimatedIcon icon={UploadIcon} className="size-3.5" />
        {t('document.merge', 'Merge PDFs…')}
      </Button>
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (!bytes || files.length === 0) return;
          fireAndForget(
            'merge pdf files',
            run(t('document.merged', 'PDFs merged'), async () => {
              const partsBase64 = [bytesToBase64(bytes)];
              for (const file of files) {
                partsBase64.push(bytesToBase64(new Uint8Array(await file.arrayBuffer())));
              }
              return pdf.toolsMerge({ partsBase64 });
            }),
          );
        }}
      />

      <div className={sectionTitle}>{t('document.form', 'Form fields')}</div>
      {fields.length === 0 ? (
        <p className="px-1 py-1 text-xs opacity-60">
          {t('document.noFormFields', 'This PDF has no fillable form fields.')}
        </p>
      ) : (
        <div className="mt-1 grid gap-2">
          {fields.map((field) => (
            <div key={field.name} className="grid gap-1 px-1">
              <Tip content={field.name}>
                <Label className="truncate text-caption">{field.name}</Label>
              </Tip>
              {field.type === 'checkbox' ? (
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={values[field.name] === 'true'}
                    disabled={field.readOnly}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.name]: event.target.checked ? 'true' : 'false',
                      }))
                    }
                  />
                  {t('document.checked', 'Checked')}
                </label>
              ) : field.options ? (
                <select
                  aria-label={field.name}
                  className="h-7 rounded-md border border-input bg-transparent px-1 text-xs"
                  value={values[field.name] ?? ''}
                  disabled={field.readOnly}
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                >
                  <option value="" />
                  {field.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  aria-label={field.name}
                  value={values[field.name] ?? ''}
                  disabled={field.readOnly || field.type === 'other'}
                  className="h-7 text-xs"
                  onChange={(event) =>
                    setValues((current) => ({ ...current, [field.name]: event.target.value }))
                  }
                />
              )}
            </div>
          ))}
          <div className="flex gap-1 px-1">
            <Button
              size="sm"
              className="h-7 flex-1 text-xs"
              disabled={!bytes || busy}
              onClick={() =>
                bytes &&
                void run(t('document.formFilled', 'Form filled'), () =>
                  pdf.toolsFillForm({ dataBase64: bytesToBase64(bytes), values, flatten: false }),
                )
              }
            >
              {t('document.fillForm', 'Fill form')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 flex-1 text-xs"
              disabled={!bytes || busy}
              onClick={() =>
                bytes &&
                void run(t('document.formFlattened', 'Form filled & flattened'), () =>
                  pdf.toolsFillForm({ dataBase64: bytesToBase64(bytes), values, flatten: true }),
                )
              }
            >
              {t('document.flattenForm', 'Fill & flatten')}
            </Button>
          </div>
        </div>
      )}

      <div className={sectionTitle}>{t('document.redact', 'Redact')}</div>
      <p className="px-1 py-1 text-caption leading-ui opacity-70">
        {t(
          'document.redactHint',
          'Draw boxes over sensitive content. Applying rasterises those pages, so the text is genuinely removed (the page becomes an image).',
        )}
      </p>
      <Button
        size="sm"
        variant={redactMode ? 'default' : 'secondary'}
        className="justify-start text-xs"
        disabled={!bytes || busy}
        onClick={() => onRedactMode(!redactMode)}
      >
        <HoverAnimatedIcon icon={PenToolIcon} className="size-3.5" />
        {redactMode
          ? t('document.redactDrawing', 'Drawing… click to stop')
          : t('document.redactDraw', 'Draw redaction boxes')}
      </Button>
      {redactRects.length > 0 ? (
        <div className="mt-1 grid gap-1">
          <span className="px-1 text-xs opacity-70">
            {t('document.redactCount', {
              count: redactRects.length,
              defaultValue: `${redactRects.length} box(es)`,
            })}
          </span>
          <Button
            size="sm"
            className="text-xs"
            disabled={busy}
            onClick={() => void applyRedaction(true)}
          >
            {t('document.redactApply', 'Apply redaction (rasterise)')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-xs"
            disabled={busy}
            onClick={() => void applyRedaction(false)}
          >
            {t('document.redactCoverOnly', 'Cover only (text remains!)')}
          </Button>
          <Button size="sm" variant="ghost" className="text-xs" onClick={() => onRedactRects([])}>
            {t('document.clear', 'Clear boxes')}
          </Button>
        </div>
      ) : null}
    </PanelSidebar>
  );
}
