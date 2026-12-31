import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { resolveProgress } from '@dockflow/lib/perf/resolve-progress';
import { nodeBounds, type VectorDocument } from '../../functions/illustrator/model';
import { downloadBase64 } from './download-base64';
import { ExportPanelSections } from './export-panel-sections';
import type { ExportPanelProps } from './export-panel-state';
import { panelHeading, panelSection } from './panel-controls';
import { Sel } from './panel-controls-sel';
import { useExportPanel } from './use-export-panel';

/**
 * Export sidebar (slice 9, parity §22/§24): Export for Screens, Asset
 * Export, slices + image maps, Save for Web with compare variants,
 * icon presets, batch export + history/re-export, copy/paste SVG,
 * animated SVG, alt text/hyperlinks, colour-vision + contrast.
 * Rendering runs server-side; this panel sends plans and downloads.
 */
export function ExportPanel(props: ExportPanelProps) {
  const ctx = useExportPanel(props);
  const {
    doc,
    selection,
    onDoc,
    onStatus,
    client,
    t,
    format,
    setFormat,
    scale,
    setScale,
    template,
    setTemplate,
    report,
    setReport,
    showBatchFile,
    setShowBatchFile,
    batch,
    setBatch,
    batchTimer,
    selected,
    run,
    rows,
  } = ctx;
  return (
    <div>
      <section className={panelSection}>
        <h3 className={panelHeading}>Export for Screens</h3>
        <Sel
          label="Format"
          value={format}
          options={[
            ['png', 'PNG'],
            ['jpeg', 'JPEG'],
            ['svg', 'SVG'],
            ['pdf', 'PDF'],
            ['webp', 'WebP (Dockflow)'],
            ['avif', 'AVIF (Dockflow)'],
            ['gif', 'GIF'],
          ]}
          onCommit={setFormat}
        />
        <Sel
          label="Scale"
          value={String(scale)}
          options={[
            ['0.5', '0.5x'],
            ['1', '1x'],
            ['2', '2x'],
            ['3', '3x'],
          ]}
          onCommit={(v) => setScale(Number(v))}
        />
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Naming template</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() =>
              run('Export for Screens', async () => {
                const result = await client.illustrator.exportForScreens.mutate({
                  document: doc,
                  rows,
                  template: template.replace('{name}', '{artboard}'),
                });
                downloadBase64(result.filename, result.base64);
                onDoc(result.document as VectorDocument);
                onStatus(`Exported ${result.files.length} artboard file(s)`);
              })
            }
          >
            Export artboards
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={batch !== null && batch.phase !== 'done' && batch.phase !== 'failed'}
            onClick={() =>
              run('Batch export', async () => {
                const started = await client.illustrator.batchExportStart.mutate({
                  document: doc,
                  rows,
                  template: '{name}-{format}',
                });
                setBatch({
                  jobId: started.jobId,
                  percent: started.progress.percent,
                  phase: started.progress.phase,
                  completed: started.progress.completed,
                  total: started.progress.total,
                  currentFile: started.progress.currentFile,
                });
                if (batchTimer.current) clearInterval(batchTimer.current);
                batchTimer.current = setInterval(() => {
                  void client.illustrator.batchExportStatus
                    .mutate({ jobId: started.jobId })
                    .then((status) => {
                      setBatch({
                        jobId: started.jobId,
                        percent: status.progress.percent,
                        phase: status.progress.phase,
                        completed: status.progress.completed,
                        total: status.progress.total,
                        currentFile: status.progress.currentFile,
                      });
                      if (status.progress.phase === 'done' && status.base64 && status.filename) {
                        if (batchTimer.current) clearInterval(batchTimer.current);
                        downloadBase64(status.filename, status.base64);
                        if (status.document) onDoc(status.document as VectorDocument);
                        onStatus(`Batch exported ${status.files.length} file(s)`);
                      } else if (
                        status.progress.phase === 'failed' ||
                        status.progress.phase === 'cancelled'
                      ) {
                        if (batchTimer.current) clearInterval(batchTimer.current);
                        onStatus(
                          `Batch ${status.progress.phase}${status.progress.error ? `: ${status.progress.error}` : ''}`,
                        );
                      }
                    })
                    .catch(() => {
                      if (batchTimer.current) clearInterval(batchTimer.current);
                    });
                }, 400);
              })
            }
          >
            {t('vectorWeb.batchExport')}
          </Button>
          {batch &&
            (() => {
              // Honest progress (§10): percent derives from measured
              // completed/total; an unmeasured total shows the phase
              // stage with an indeterminate bar, not the server guess.
              const progress = resolveProgress({
                done: batch.completed,
                total: batch.total > 0 ? batch.total : null,
                complete: batch.phase === 'done' || batch.phase === 'complete',
              });
              return (
                <div className="w-full">
                  <div
                    className="h-2 w-full overflow-hidden rounded border"
                    role="progressbar"
                    aria-valuenow={
                      progress.percent === null ? undefined : Math.round(progress.percent)
                    }
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t('vectorWeb.batchProgress')}
                  >
                    <div
                      className={
                        progress.percent === null
                          ? 'h-full w-1/3 animate-pulse bg-foreground'
                          : 'h-full bg-foreground transition-[width]'
                      }
                      style={
                        progress.percent === null ? undefined : { width: `${progress.percent}%` }
                      }
                    />
                  </div>
                  <p className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {batch.phase} · {batch.completed}/{batch.total}
                      {progress.percent === null ? '' : ` · ${progress.percent}%`}
                      {showBatchFile && batch.currentFile ? ` · ${batch.currentFile}` : ''}
                    </span>
                    <span className="flex gap-2">
                      <label className="flex items-center gap-1">
                        <Checkbox
                          checked={showBatchFile}
                          onCheckedChange={(e) => {
                            setShowBatchFile(e);
                            writeScopedMirror(
                              'dockflow:illustrator:batch-show-file',
                              e ? '1' : '0',
                            );
                          }}
                        />
                        {t('vectorWeb.showFile')}
                      </label>
                      {batch.phase !== 'done' && batch.phase !== 'failed' && (
                        <Button
                          variant="plain"
                          size="none"
                          type="button"
                          className="underline"
                          onClick={() =>
                            void client.illustrator.batchExportStatus.mutate({
                              jobId: batch.jobId,
                              cancel: true,
                            })
                          }
                        >
                          {t('vectorWeb.cancel')}
                        </Button>
                      )}
                    </span>
                  </p>
                </div>
              );
            })()}
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Asset Export</h3>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={selection.length === 0}
            onClick={() =>
              run('Collect asset', async () => {
                const result = await client.illustrator.collectAsset.mutate({
                  document: doc,
                  nodeIds: selection.map((n) => n.id),
                });
                onDoc(result.document as VectorDocument);
                onStatus('Asset collected');
              })
            }
          >
            Collect selection
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={doc.assets.length === 0}
            onClick={() =>
              run('Export assets', async () => {
                const result = await client.illustrator.exportAssets.mutate({ document: doc });
                downloadBase64(result.filename, result.base64);
                onDoc(result.document as VectorDocument);
                onStatus(`Exported ${result.files.length} asset file(s)`);
              })
            }
          >
            Export all assets
          </Button>
        </div>
        {doc.assets.map((asset) => (
          <p key={asset.id} className="text-xs text-muted-foreground">
            {asset.name} · {asset.rows.length} format row(s)
          </p>
        ))}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Slices</h3>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={selection.length === 0}
            onClick={() =>
              run('Make slices', async () => {
                const result = await client.illustrator.makeSlices.mutate({
                  document: doc,
                  source: 'selection',
                  nodeIds: selection.map((n) => n.id),
                });
                onDoc(result.document as VectorDocument);
                onStatus(`Made ${result.slices.length} slice(s)`);
              })
            }
          >
            From selection
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Make slices', async () => {
                const result = await client.illustrator.makeSlices.mutate({
                  document: doc,
                  source: 'guides',
                  nodeIds: [],
                });
                onDoc(result.document as VectorDocument);
                onStatus(`Made ${result.slices.length} slice(s) from guides`);
              })
            }
          >
            From guides
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={doc.slices.length === 0}
            onClick={() =>
              run('Export slices', async () => {
                const result = await client.illustrator.exportSlices.mutate({ document: doc });
                downloadBase64(result.filename, result.base64);
                onDoc(result.document as VectorDocument);
                setReport(result.imageMapHtml.split('\n'));
                onStatus(`Exported ${result.files.length} slice(s) + image map`);
              })
            }
          >
            Export slices + map
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('vectorWeb.sliceToolHint')}</p>
        {doc.slices.map((slice) => {
          const commitSlice = (patch: Record<string, unknown>) =>
            run('Slice options', async () => {
              const result = await client.illustrator.updateSlice.mutate({
                document: doc,
                sliceId: slice.id,
                ...patch,
              } as never);
              onDoc(result.document as VectorDocument);
            });
          const field = (
            label: string,
            value: string,
            key: string,
            type: 'text' | 'number' = 'text',
          ) => (
            <label className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{label}</span>
              <Input
                type={type}
                className="w-36 rounded border bg-transparent px-1 py-0.5"
                defaultValue={value}
                key={`${slice.id}-${key}-${value}`}
                onBlur={(e) =>
                  commitSlice({
                    [key]: type === 'number' ? Number(e.target.value) : e.target.value,
                  })
                }
              />
            </label>
          );
          return (
            <details key={slice.id} className="rounded border p-2">
              <summary className="cursor-pointer text-xs">
                {slice.name} · {Math.round(slice.width)}×{Math.round(slice.height)}
                {slice.url ? ` · ${slice.url}` : ''}
              </summary>
              <div className="mt-2 space-y-1">
                {field(t('vectorWeb.sliceName'), slice.name, 'name')}
                {field('URL', slice.url ?? '', 'url')}
                {field(t('vectorWeb.sliceTarget'), slice.target ?? '', 'target')}
                {field(t('vectorWeb.sliceAlt'), slice.altText ?? '', 'altText')}
                {field(t('vectorWeb.sliceBackground'), slice.background ?? '', 'background')}
                <Sel
                  label={t('vectorWeb.sliceType')}
                  value={slice.type}
                  options={[
                    ['image', t('vectorWeb.sliceTypeImage')],
                    ['no-image', t('vectorWeb.sliceTypeNoImage')],
                    ['html-text', t('vectorWeb.sliceTypeHtml')],
                  ]}
                  onCommit={(v) => commitSlice({ type: v })}
                />
                <div className="grid grid-cols-2 gap-1">
                  {field('X', String(Math.round(slice.x)), 'x', 'number')}
                  {field('Y', String(Math.round(slice.y)), 'y', 'number')}
                  {field('W', String(Math.round(slice.width)), 'width', 'number')}
                  {field('H', String(Math.round(slice.height)), 'height', 'number')}
                </div>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs underline"
                  onClick={() => commitSlice({ delete: true })}
                >
                  {t('vectorWeb.deleteSlice')}
                </Button>
              </div>
            </details>
          );
        })}
      </section>

      <ExportPanelSections ctx={ctx} />
      <section className={panelSection}>
        <h3 className={panelHeading}>Web depth</h3>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!selected}
            onClick={() =>
              run('Slice from selection', async () => {
                if (!selected) return;
                const bounds = nodeBounds(selected);
                const result = await client.illustrator.webDepthOp.mutate({
                  op: 'slice-from-drag',
                  document: doc,
                  from: { x: bounds.x, y: bounds.y },
                  to: { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
                });
                if ('document' in result && result.document)
                  onDoc(result.document as VectorDocument);
                onStatus(
                  'slice' in result && result.slice
                    ? `Slice ${result.slice.name} created`
                    : 'Slice too small',
                );
              })
            }
          >
            Slice selection
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Auto slices', async () => {
                const result = await client.illustrator.webDepthOp.mutate({
                  op: 'auto-slices',
                  document: doc,
                });
                setReport([
                  `${'slices' in result ? (result.slices?.length ?? 0) : 0} auto slice(s) complement user slices`,
                ]);
              })
            }
          >
            Auto slices
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('PDF links', async () => {
                const result = await client.illustrator.webDepthOp.mutate({
                  op: 'pdf-links',
                  document: doc,
                });
                const annotations = 'annotations' in result ? (result.annotations ?? []) : [];
                setReport(
                  annotations.map(
                    (a: { source: string; name: string; url: string; rect: number[] }) =>
                      `${a.source} ${a.name} → ${a.url} [${a.rect.join(', ')}]`,
                  ),
                );
                onStatus(`${annotations.length} PDF link annotation(s)`);
              })
            }
          >
            PDF link annotations
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Colour table', async () => {
                const result = await client.illustrator.webDepthOp.mutate({
                  op: 'colour-table',
                  palette: ['#ff0000', '#00ff00', '#0000ff'],
                });
                setReport(
                  ('table' in result ? (result.table ?? []) : []).map(
                    (e: { colour: string; count: number }) => `${e.colour} count ${e.count}`,
                  ),
                );
              })
            }
          >
            Colour table
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {doc.slices.length} slice(s) · slice tool, colour-table editing, PDF links and batch
          progress via webDepthOp.
        </p>
      </section>
      <section className={panelSection}>
        <h3 className={panelHeading}>Export history</h3>
        {doc.exportHistory.length === 0 && (
          <p className="text-xs text-muted-foreground">No exports yet.</p>
        )}
        {[...doc.exportHistory].reverse().map((entry) => (
          <p key={entry.id} className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {entry.kind} · {entry.filenames.length} file(s) ·{' '}
              {(entry.totalBytes / 1024).toFixed(1)} kB
            </span>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="underline"
              onClick={() =>
                run('Re-export', async () => {
                  const result = await client.illustrator.reExport.mutate({
                    document: doc,
                    historyId: entry.id,
                  });
                  downloadBase64(result.filename, result.base64);
                  onDoc(result.document as VectorDocument);
                  onStatus('Re-exported');
                })
              }
            >
              Re-export
            </Button>
          </p>
        ))}
        {report.length > 0 && (
          <pre className="max-h-48 overflow-auto rounded border p-2 text-caption whitespace-pre-wrap">
            {report.join('\n')}
          </pre>
        )}
      </section>
    </div>
  );
}
