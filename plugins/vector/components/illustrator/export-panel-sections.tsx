import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { loadVectorPreferences } from '../../functions/illustrator/load-vector-preferences';
import type { VectorDocument } from '../../functions/illustrator/model';
import { vectorClipboardPlan } from '../../functions/illustrator/vector-clipboard-plan';
import { downloadBase64 } from './download-base64';
import type { ExportPanelCtx } from './export-panel-state';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/** Export panel middle sections. Split from ExportPanel.tsx (ratchet
 * god-file split). */
export function ExportPanelSections({ ctx }: { ctx: ExportPanelCtx }) {
  const {
    doc,
    selection,
    onDoc,
    onStatus,
    client,
    t,
    webFormat,
    setWebFormat,
    quality,
    setQuality,
    compare,
    setCompare,
    paletteColors,
    setPaletteColors,
    paletteMethod,
    setPaletteMethod,
    iconPreset,
    setIconPreset,
    vision,
    setVision,
    setReport,
    colourEdits,
    lockedColours,
    colourRows,
    setColourRows,
    persistEdits,
    persistLocks,
    selected,
    run,
  } = ctx;
  return (
    <>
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
              <Button
                variant="plain"
                size="none"
                type="button"
                className="underline"
                onClick={() => {
                  persistEdits({});
                  persistLocks([]);
                }}
              >
                {t('vectorWeb.resetColourTable')}
              </Button>
            </p>
            <div className="mt-1 grid grid-cols-2 gap-1">
              {colourRows.map((row) => {
                const current = colourEdits[row.colour] ?? row.editedTo ?? row.colour;
                const locked = lockedColours.includes(row.colour);
                return (
                  <div key={row.colour} className="flex items-center gap-1 rounded border p-1">
                    <ColorPicker
                      compact
                      label={`${t('vectorWeb.editColour')} ${row.colour}`}
                      value={/^#[0-9a-f]{6}$/i.test(current) ? current : row.colour}
                      disabled={locked}
                      onChange={(value) => persistEdits({ ...colourEdits, [row.colour]: value })}
                    />
                    <span className="min-w-0 flex-1 truncate text-caption">
                      {row.colour}
                      {current !== row.colour ? ` → ${current}` : ''} · {row.sources}
                    </span>
                    <label className="flex items-center gap-0.5 text-caption">
                      <Checkbox
                        checked={locked}
                        aria-label={`${t('vectorWeb.lockColour')} ${row.colour}`}
                        onCheckedChange={(e) =>
                          persistLocks(
                            e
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
            <p className="mt-1 text-caption text-muted-foreground">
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
              run('Copy', async () => {
                const plan = vectorClipboardPlan(loadVectorPreferences());
                const copySvgCode = async () => {
                  const result = await client.illustrator.copyAsSvg.mutate({
                    document: doc,
                    nodeIds: selection.length ? selection.map((n) => n.id) : undefined,
                  });
                  return result.svg;
                };
                if (plan.format === 'pdf') {
                  const result = await client.illustrator.exportPdf.mutate({
                    document: doc as never,
                  });
                  const bytes = Uint8Array.from(atob(result.base64), (c) => c.charCodeAt(0));
                  const items: Record<string, Blob> = {
                    'application/pdf': new Blob([bytes], { type: 'application/pdf' }),
                  };
                  if (plan.includeSvgCode) {
                    items['text/plain'] = new Blob([await copySvgCode()], {
                      type: 'text/plain',
                    });
                  }
                  try {
                    await navigator.clipboard.write([new ClipboardItem(items)]);
                    onStatus(plan.includeSvgCode ? 'Copied as PDF + SVG code' : 'Copied as PDF');
                  } catch {
                    downloadBase64(result.filename, result.base64, 'application/pdf');
                    onStatus('PDF clipboard write refused by the browser; PDF downloaded');
                  }
                  return;
                }
                if (plan.refusal && !plan.includeSvgCode) {
                  onStatus(`${plan.refusal}; enable Copy as SVG or choose another format`);
                  return;
                }
                await navigator.clipboard.writeText(await copySvgCode());
                onStatus(plan.refusal ? `${plan.refusal}; SVG code copied` : 'Copied as SVG');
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
              <Input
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
              <Input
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
              <Checkbox
                checked={selected.decorative ?? false}
                onCheckedChange={(e) =>
                  run('Decorative', async () => {
                    const result = await client.illustrator.setWebAttributes.mutate({
                      document: doc,
                      nodeId: selected.id,
                      decorative: e,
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
                ...result.simulation.map(
                  (s: { from: string; to: string }) => `${s.from} → ${s.to}`,
                ),
                ...result.contrast.map(
                  (c: { label: string; ratio: number; passesAA: boolean }) =>
                    `${c.label} on white: ${c.ratio.toFixed(2)}:1 ${c.passesAA ? 'AA' : 'below AA'}`,
                ),
                ...result.tree.map(
                  (n: { depth: number; role: string; label: string }) =>
                    `${'  '.repeat(n.depth)}${n.role}: ${n.label || '(decorative)'}`,
                ),
              ]);
              onStatus('Accessibility report ready');
            })
          }
        >
          Vision + contrast + tree
        </Button>
      </section>
    </>
  );
}
