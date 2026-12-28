import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { VectorDocument, VectorNode } from '@/lib/illustrator/model';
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
            onClick={() =>
              run('Batch export', async () => {
                const result = await client.illustrator.batchExport.mutate({
                  document: doc,
                  rows,
                  template: '{name}-{format}',
                });
                downloadBase64(result.filename, result.base64);
                onDoc(result.document as VectorDocument);
                onStatus(`Batch exported ${result.files.length} file(s)`);
              })
            }
          >
            Batch (artboards + assets)
          </Button>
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
        {doc.slices.map((slice) => (
          <p key={slice.id} className="text-xs text-muted-foreground">
            {slice.name} · {Math.round(slice.width)}×{Math.round(slice.height)}
            {slice.url ? ` · ${slice.url}` : ''}
          </p>
        ))}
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
              });
              downloadBase64(
                result.filename,
                result.base64,
                webFormat === 'svg' ? 'image/svg+xml' : `image/${webFormat}`,
              );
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
                const result = await client.illustrator.webDepthOp.mutate({
                  op: 'slice-from-drag',
                  document: doc,
                  from: { x: selected.x, y: selected.y },
                  to: { x: selected.x + selected.width, y: selected.y + selected.height },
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
