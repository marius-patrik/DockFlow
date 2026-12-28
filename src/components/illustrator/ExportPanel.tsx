import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { nodeBounds, type VectorDocument, type VectorNode } from '@/lib/illustrator/model';
import { useTRPCClient } from '@/lib/trpc';
import { Num, panelHeading, panelSection, Sel } from './panel-controls';

const downloadBase64 = (filename: string, base64: string, type = 'application/zip') => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * Export sidebar (slice 9, parity §22/§24): Export for Screens, Asset
 * Export, slices + image maps, Save for Web with compare variants,
 * icon presets, batch export + history/re-export, copy/paste SVG,
 * animated SVG, alt text/hyperlinks, colour-vision + contrast.
 * Rendering runs server-side; this panel sends plans and downloads.
 */
export function ExportPanel({
  doc,
  selection,
  onDoc,
  onStatus,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
}) {
  const client = useTRPCClient();
  const { t } = useTranslation();
  const [format, setFormat] = useState<'png' | 'jpeg' | 'svg' | 'pdf' | 'webp' | 'avif' | 'gif'>(
    'png',
  );
  const [scale, setScale] = useState(2);
  const [template, setTemplate] = useState('{name}');
  const [webFormat, setWebFormat] = useState<'png' | 'jpeg' | 'gif' | 'svg' | 'webp'>('jpeg');
  const [quality, setQuality] = useState(80);
  const [compare, setCompare] = useState<'1-up' | '2-up' | '4-up'>('4-up');
  const [paletteColors, setPaletteColors] = useState(128);
  const [paletteMethod, setPaletteMethod] = useState<
    'perceptual' | 'selective' | 'adaptive' | 'web'
  >('perceptual');
  const [iconPreset, setIconPreset] = useState<'favicon' | 'app-icon' | 'pwa'>('favicon');
  const [vision, setVision] = useState<
    'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia'
  >('deuteranopia');
  const [report, setReport] = useState<string[]>([]);
  // Colour-table editing (slice 36): edits + locks persist per account.
  const [colourEdits, setColourEdits] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('dockflow:illustrator:colour-table-edits') ?? '{}');
    } catch {
      return {};
    }
  });
  const [lockedColours, setLockedColours] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('dockflow:illustrator:colour-table-locks') ?? '[]');
    } catch {
      return [];
    }
  });
  const [colourRows, setColourRows] = useState<
    { colour: string; editedTo: string | null; locked: boolean; sources: number }[]
  >([]);
  const [showBatchFile, setShowBatchFile] = useState(
    () => localStorage.getItem('dockflow:illustrator:batch-show-file') !== '0',
  );
  const [batch, setBatch] = useState<{
    jobId: string;
    percent: number;
    phase: string;
    completed: number;
    total: number;
    currentFile: string | null;
  } | null>(null);
  const batchTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (batchTimer.current) clearInterval(batchTimer.current);
    },
    [],
  );
  const persistEdits = (next: Record<string, string>) => {
    setColourEdits(next);
    localStorage.setItem('dockflow:illustrator:colour-table-edits', JSON.stringify(next));
  };
  const persistLocks = (next: string[]) => {
    setLockedColours(next);
    localStorage.setItem('dockflow:illustrator:colour-table-locks', JSON.stringify(next));
  };
  const selected = selection[0];

  const run = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (error) {
      onStatus(`${label} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const rows = [
    { format, scaleMode: 'scale' as const, scale, suffix: scale === 1 ? '' : `@${scale}x` },
  ];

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
          <input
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
          {batch && (
            <div className="w-full">
              <div
                className="h-2 w-full overflow-hidden rounded border"
                role="progressbar"
                aria-valuenow={batch.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('vectorWeb.batchProgress')}
              >
                <div
                  className="h-full bg-foreground transition-[width]"
                  style={{ width: `${batch.percent}%` }}
                />
              </div>
              <p className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {batch.phase} · {batch.completed}/{batch.total} · {batch.percent}%
                  {showBatchFile && batch.currentFile ? ` · ${batch.currentFile}` : ''}
                </span>
                <span className="flex gap-2">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={showBatchFile}
                      onChange={(e) => {
                        setShowBatchFile(e.target.checked);
                        localStorage.setItem(
                          'dockflow:illustrator:batch-show-file',
                          e.target.checked ? '1' : '0',
                        );
                      }}
                    />
                    {t('vectorWeb.showFile')}
                  </label>
                  {batch.phase !== 'done' && batch.phase !== 'failed' && (
                    <button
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
                    </button>
                  )}
                </span>
              </p>
            </div>
          )}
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
              <input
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
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={() => commitSlice({ delete: true })}
                >
                  {t('vectorWeb.deleteSlice')}
                </button>
              </div>
            </details>
          );
        })}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Save for Web</h3>
        <Sel
          label="Format"
          value={webFormat}
          options={[
            ['png', 'PNG'],
            ['jpeg', 'JPEG'],
            ['gif', 'GIF'],
            ['svg', 'SVG'],
            ['webp', 'WebP'],
          ]}
          onCommit={setWebFormat}
        />
        <Num label="Quality" value={quality} onCommit={setQuality} />
        <Num label="Palette colours" value={paletteColors} onCommit={setPaletteColors} />
        <Sel
          label="Palette"
          value={paletteMethod}
          options={[
            ['perceptual', 'Perceptual'],
            ['selective', 'Selective'],
            ['adaptive', 'Adaptive'],
            ['web', 'Web'],
          ]}
          onCommit={setPaletteMethod}
        />
        <Sel
          label="Compare"
          value={compare}
          options={[
            ['1-up', '1-up'],
            ['2-up', '2-up'],
            ['4-up', '4-up'],
          ]}
          onCommit={setCompare}
        />
        <Button
          size="sm"
          onClick={() =>
            run('Save for Web', async () => {
              const result = await client.illustrator.saveForWeb.mutate({
                document: doc,
                format: webFormat,
                quality,
                paletteColors,
                paletteMethod,
                compare,
                colourTableEdits: colourEdits,
                lockedColours,
              });
              downloadBase64(
                result.filename,
                result.base64,
                webFormat === 'svg' ? 'image/svg+xml' : `image/${webFormat}`,
              );
              setColourRows(result.colourTableRows);
              setReport([
                `${result.filename}: ${(result.bytes / 1024).toFixed(1)} kB`,
                ...result.variants.map((v) => `${v.label}: ${(v.bytes / 1024).toFixed(1)} kB`),
                `Palette: ${result.palette.join(' ')}`,
              ]);
              onStatus('Saved for web');
            })
          }
        >
          Save for Web
        </Button>
        {colourRows.length > 0 && (
          <div>
            <p className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t('vectorWeb.colourTable')}</span>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  persistEdits({});
                  persistLocks([]);
                }}
              >
                {t('vectorWeb.resetColourTable')}
              </button>
            </p>
            <div className="mt-1 grid grid-cols-2 gap-1">
              {colourRows.map((row) => {
                const current = colourEdits[row.colour] ?? row.editedTo ?? row.colour;
                const locked = lockedColours.includes(row.colour);
                return (
                  <div key={row.colour} className="flex items-center gap-1 rounded border p-1">
                    <input
                      type="color"
                      aria-label={`${t('vectorWeb.editColour')} ${row.colour}`}
                      className="h-6 w-6 shrink-0 cursor-pointer bg-transparent"
                      value={/^#[0-9a-f]{6}$/i.test(current) ? current : row.colour}
                      disabled={locked}
                      onChange={(e) =>
                        persistEdits({ ...colourEdits, [row.colour]: e.target.value })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px]">
                      {row.colour}
                      {current !== row.colour ? ` → ${current}` : ''} · {row.sources}
                    </span>
                    <label className="flex items-center gap-0.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={locked}
                        aria-label={`${t('vectorWeb.lockColour')} ${row.colour}`}
                        onChange={(e) =>
                          persistLocks(
                            e.target.checked
                              ? [...lockedColours, row.colour]
                              : lockedColours.filter((c) => c !== row.colour),
                          )
                        }
                      />
                      {t('vectorWeb.lockColour')}
                    </label>
                  </div>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t('vectorWeb.colourTableHint')}
            </p>
          </div>
        )}
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Icons, clipboard, animation</h3>
        <Sel
          label="Icon preset"
          value={iconPreset}
          options={[
            ['favicon', 'Favicon set'],
            ['app-icon', 'App icon set'],
            ['pwa', 'PWA set'],
          ]}
          onCommit={setIconPreset}
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() =>
              run('Icon export', async () => {
                const result = await client.illustrator.exportIcons.mutate({
                  document: doc,
                  preset: iconPreset,
                });
                downloadBase64(result.filename, result.base64);
                onDoc(result.document as VectorDocument);
                onStatus(`Exported ${result.files.length} icon(s)`);
              })
            }
          >
            Export icons
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Copy as SVG', async () => {
                const result = await client.illustrator.copyAsSvg.mutate({
                  document: doc,
                  nodeIds: selection.length ? selection.map((n) => n.id) : undefined,
                });
                await navigator.clipboard.writeText(result.svg);
                onStatus('Copied as SVG');
              })
            }
          >
            Copy as SVG
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Paste SVG', async () => {
                const svg = await navigator.clipboard.readText();
                const result = await client.illustrator.pasteSvg.mutate({ document: doc, svg });
                onDoc(result.document as VectorDocument);
                onStatus(`Pasted ${result.added} editable object(s)`);
              })
            }
          >
            Paste SVG
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              run('Animated SVG', async () => {
                const result = await client.illustrator.exportAnimatedSvg.mutate({
                  document: doc,
                });
                downloadBase64(
                  result.filename,
                  btoa(unescape(encodeURIComponent(result.svg))),
                  'image/svg+xml',
                );
                onStatus(result.scope);
              })
            }
          >
            Animated SVG
          </Button>
        </div>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Alt text &amp; hyperlink</h3>
        {selected ? (
          <>
            <label className="block text-xs">
              <span className="text-muted-foreground">Alt text ({selected.name})</span>
              <input
                className="mt-0.5 w-full rounded border bg-transparent px-1 py-0.5"
                defaultValue={selected.altText ?? ''}
                key={selected.id}
                onBlur={(e) =>
                  run('Alt text', async () => {
                    const result = await client.illustrator.setWebAttributes.mutate({
                      document: doc,
                      nodeId: selected.id,
                      altText: e.target.value,
                    });
                    onDoc(result.document as VectorDocument);
                  })
                }
              />
            </label>
            <label className="block text-xs">
              <span className="text-muted-foreground">Hyperlink</span>
              <input
                className="mt-0.5 w-full rounded border bg-transparent px-1 py-0.5"
                defaultValue={selected.hyperlink ?? ''}
                key={`${selected.id}-link`}
                onBlur={(e) =>
                  run('Hyperlink', async () => {
                    const result = await client.illustrator.setWebAttributes.mutate({
                      document: doc,
                      nodeId: selected.id,
                      hyperlink: e.target.value,
                    });
                    onDoc(result.document as VectorDocument);
                  })
                }
              />
            </label>
            <label className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Decorative</span>
              <input
                type="checkbox"
                checked={selected.decorative ?? false}
                onChange={(e) =>
                  run('Decorative', async () => {
                    const result = await client.illustrator.setWebAttributes.mutate({
                      document: doc,
                      nodeId: selected.id,
                      decorative: e.target.checked,
                    });
                    onDoc(result.document as VectorDocument);
                  })
                }
              />
            </label>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">Select artwork to set alt text.</p>
        )}
        <Sel
          label="Colour vision"
          value={vision}
          options={[
            ['protanopia', 'Protanopia'],
            ['deuteranopia', 'Deuteranopia'],
            ['tritanopia', 'Tritanopia'],
            ['achromatopsia', 'Achromatopsia'],
          ]}
          onCommit={setVision}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            run('Accessibility report', async () => {
              const result = await client.illustrator.accessibility.mutate({
                document: doc,
                vision,
              });
              setReport([
                ...result.simulation.map((s) => `${s.from} → ${s.to}`),
                ...result.contrast.map(
                  (c) =>
                    `${c.label} on white: ${c.ratio.toFixed(2)}:1 ${c.passesAA ? 'AA' : 'below AA'}`,
                ),
                ...result.tree.map(
                  (n) => `${'  '.repeat(n.depth)}${n.role}: ${n.label || '(decorative)'}`,
                ),
              ]);
              onStatus('Accessibility report ready');
            })
          }
        >
          Vision + contrast + tree
        </Button>
      </section>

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
                if (result.document) onDoc(result.document as VectorDocument);
                onStatus(result.slice ? `Slice ${result.slice.name} created` : 'Slice too small');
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
                setReport([`${result.slices?.length ?? 0} auto slice(s) complement user slices`]);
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
                setReport(
                  (result.annotations ?? []).map(
                    (a) => `${a.source} ${a.name} → ${a.url} [${a.rect.join(', ')}]`,
                  ),
                );
                onStatus(`${result.annotations?.length ?? 0} PDF link annotation(s)`);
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
                setReport((result.table ?? []).map((e) => `${e.colour} count ${e.count}`));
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
            <button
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
            </button>
          </p>
        ))}
        {report.length > 0 && (
          <pre className="max-h-48 overflow-auto rounded border p-2 text-[11px] whitespace-pre-wrap">
            {report.join('\n')}
          </pre>
        )}
      </section>
    </div>
  );
}
