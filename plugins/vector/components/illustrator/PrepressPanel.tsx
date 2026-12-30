import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deletePrintPreset } from '../../functions/illustrator/delete-print-preset';
import { exportPrintPresets } from '../../functions/illustrator/export-print-presets';
import { importPrintPresets } from '../../functions/illustrator/import-print-presets';
import { loadVectorPreferences } from '../../functions/illustrator/load-vector-preferences';
import { normalizeDocument, type VectorDocument } from '../../functions/illustrator/model';
import { normalizePrintPresets } from '../../functions/illustrator/normalize-print-presets';
import {
  convertColorMode,
  defaultPrintSettings,
  documentStatistics,
  preflight,
  separations,
} from '../../functions/illustrator/prepress';
import { printSummary } from '../../functions/illustrator/print-summary';
import { MEDIA_PRESETS, type PrintPreset } from '../../functions/illustrator/print-system';
import { readAttributes } from '../../functions/illustrator/read-attributes';
import { resolveVectorBlackExport } from '../../functions/illustrator/resolve-vector-black-export';
import { setAttributes } from '../../functions/illustrator/set-attributes';
import { upsertPrintPreset } from '../../functions/illustrator/upsert-print-preset';
import { getVectorHost } from '../vector-host/get-vector-host';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/** Prepress panel (slice 7, parity §1/§21/§26): document setup,
 * separations preview, preflight, print, format export/import, package.
 * Server renders PDF/AI/raster/package; separations + preflight run the
 * same pure engine locally for instant feedback. */
const PRINT_PRESETS_KEY = 'dockflow-vector-print-presets-v1';

export function PrepressPanel({
  doc,
  onDoc,
  onStatus,
  selectedId,
}: {
  doc: VectorDocument;
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
  selectedId?: string | null | undefined;
}) {
  const { t } = useTranslation();
  const client = getVectorHost().useClient();
  const [hiddenPlates, setHiddenPlates] = useState<string[]>([]);
  const [preset, setPreset] = useState('press-quality');
  const [print, setPrint] = useState(defaultPrintSettings());
  const [printPresets, setPrintPresets] = useState<PrintPreset[]>(() => {
    try {
      return normalizePrintPresets(JSON.parse(readScopedMirror(PRINT_PRESETS_KEY) ?? '[]'));
    } catch (error) {
      ignoreCaughtError(
        'read illustrator print presets',
        error,
        'an unreadable print-preset list reads as empty',
      );
      return [];
    }
  });
  const [presetName, setPresetName] = useState('');
  useEffect(() => {
    try {
      writeScopedMirror(PRINT_PRESETS_KEY, JSON.stringify(printPresets));
    } catch {
      // Storage full/blocked: presets stay in memory for this session.
    }
  }, [printPresets]);
  const summary = useMemo(() => printSummary(doc, print), [doc, print]);
  const attributes = useMemo(
    () => (selectedId ? readAttributes(doc, selectedId) : null),
    [doc, selectedId],
  );
  const sep = useMemo(
    () => separations(doc, { convertSpotToProcess: print.convertSpotToProcess }),
    [doc, print.convertSpotToProcess],
  );
  const flight = useMemo(() => preflight(doc), [doc]);
  const stats = useMemo(() => documentStatistics(doc), [doc]);

  const download = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };
  const downloadBase64 = (filename: string, base64: string, type: string) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    download(filename, new Blob([bytes], { type }));
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      onStatus(label);
    } catch {
      onStatus(`${label} needs sign-in (server)`);
    }
  };
  const exportAs = (format: string) =>
    run(`Exported ${format.toUpperCase()}`, async () => {
      const document = doc as never;
      if (format === 'pdf') {
        const result = await client.illustrator.exportPdf.mutate({
          document,
          preset: preset as never,
          marks: print.marks,
          blackExport: resolveVectorBlackExport(loadVectorPreferences()),
        });
        downloadBase64(result.filename, result.base64, 'application/pdf');
      } else if (format === 'ai' || format === 'ait') {
        const result = await client.illustrator.exportAi.mutate({
          document,
          template: format === 'ait',
          pdfCompatible: loadVectorPreferences().fileHandling.pdfCompatibility,
          blackExport: resolveVectorBlackExport(loadVectorPreferences()),
        });
        downloadBase64(result.filename, result.base64, 'application/pdf');
      } else if (format === 'eps') {
        const result = await client.illustrator.exportEps.mutate({
          document,
          marks: print.marks,
          blackExport: resolveVectorBlackExport(loadVectorPreferences()),
        });
        download(result.filename, new Blob([result.text], { type: 'application/postscript' }));
      } else if (format === 'dxf') {
        const result = await client.illustrator.exportDxf.mutate({ document });
        download(result.filename, new Blob([result.text], { type: 'application/dxf' }));
      } else if (format === 'svgz') {
        const result = await client.illustrator.exportSvgz.mutate({ document });
        downloadBase64(result.filename, result.base64, 'image/svg+xml');
      } else if (format === 'package') {
        const result = await client.illustrator.packageDocument.mutate({ document });
        downloadBase64(result.filename, result.base64, 'application/zip');
      } else {
        const result = await client.illustrator.exportRaster.mutate({
          document,
          format: format as 'png' | 'jpeg' | 'tiff' | 'webp' | 'gif' | 'bmp' | 'tga' | 'psd',
          scale: 2,
        });
        downloadBase64(
          result.filename,
          result.base64,
          format === 'tga'
            ? 'image/x-tga'
            : format === 'psd'
              ? 'image/vnd.adobe.photoshop'
              : `image/${format}`,
        );
      }
    });
  const importFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ai,.ait,.pdf,.eps,.svg,.svgz,.dxf';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of buffer) binary += String.fromCharCode(byte);
      await run(`Imported ${file.name}`, async () => {
        const result = await client.illustrator.importFile.mutate({
          base64: btoa(binary),
          filename: file.name,
        });
        onDoc(normalizeDocument(result.document));
        onStatus(
          `Imported ${file.name}: ${result.report.conversions.join('; ') || 'no conversions'}`,
        );
      });
    };
    input.click();
  };

  return (
    <div className={panelSection}>
      <p className={panelHeading}>Document setup</p>
      <Sel
        label="Colour mode"
        value={doc.colorMode}
        options={[
          ['rgb', 'RGB'],
          ['cmyk', 'CMYK'],
        ]}
        onCommit={(mode) => {
          const converted = convertColorMode(doc, mode);
          onDoc(converted.document);
          onStatus(
            converted.shifts.length
              ? `${mode.toUpperCase()}: ${converted.shifts.length} colour(s) shifted in gamut conversion`
              : `Colour mode ${mode.toUpperCase()}`,
          );
        }}
      />
      <Num
        label="Bleed (pt, all sides)"
        value={doc.bleed.top}
        step={1}
        onCommit={(value) =>
          onDoc({ ...doc, bleed: { top: value, right: value, bottom: value, left: value } })
        }
      />
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Title</span>
        <input
          className="w-36 rounded border bg-transparent px-1 py-0.5"
          defaultValue={doc.metadata.title}
          key={doc.metadata.title}
          onBlur={(e) => onDoc({ ...doc, metadata: { ...doc.metadata, title: e.target.value } })}
        />
      </label>
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Author</span>
        <input
          className="w-36 rounded border bg-transparent px-1 py-0.5"
          defaultValue={doc.metadata.author}
          key={doc.metadata.author}
          onBlur={(e) => onDoc({ ...doc, metadata: { ...doc.metadata, author: e.target.value } })}
        />
      </label>
      <p className="text-caption text-muted-foreground">
        {String(stats.objects)} objects · {String(stats.paths)} paths · {String(stats.anchorPoints)}{' '}
        anchor points · fonts: {(stats.fonts as string[]).join(', ') || 'none'}
      </p>

      <p className={panelHeading}>Separations preview</p>
      {sep.plates.map((plate) => (
        <label key={plate.name} className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={!hiddenPlates.includes(plate.name)}
            onChange={(e) =>
              setHiddenPlates((hidden) =>
                e.target.checked
                  ? hidden.filter((name) => name !== plate.name)
                  : [...hidden, plate.name],
              )
            }
          />
          <span className="size-3 shrink-0 rounded-sm border" style={{ background: plate.color }} />
          <span className="w-20 truncate">
            {plate.name}
            {plate.kind === 'spot' ? ' (spot)' : ''}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded bg-muted">
            <span
              className="block h-full"
              style={{
                width: `${Math.round(plate.coverage * 100)}%`,
                background: plate.color,
                opacity: hiddenPlates.includes(plate.name) ? 0.15 : 1,
              }}
            />
          </span>
          <span className="w-16 text-end text-muted-foreground">
            {Math.round(plate.coverage * 100)}% · {plate.objects} obj
          </span>
        </label>
      ))}
      <p className="text-caption text-muted-foreground">
        Max total ink {Math.round(sep.totalInkMax * 100)}% (limit 300%)
      </p>

      <p className={panelHeading}>Preflight</p>
      {flight.issues.length === 0 ? (
        <p className="text-xs text-muted-foreground">No issues found.</p>
      ) : (
        flight.issues.map((issue) => (
          <p key={`${issue.code}-${issue.message}`} className="text-xs">
            <span
              className={
                issue.severity === 'error'
                  ? 'text-destructive'
                  : issue.severity === 'warning'
                    ? 'text-warning'
                    : 'text-muted-foreground'
              }
            >
              {issue.severity}
            </span>{' '}
            {issue.message}
          </p>
        ))
      )}

      <p className={panelHeading}>Print</p>
      <Num
        label="Copies"
        value={print.copies}
        onCommit={(copies) => setPrint({ ...print, copies: Math.max(1, copies) })}
      />
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Artboard range</span>
        <input
          className="w-24 rounded border bg-transparent px-1 py-0.5 text-end"
          defaultValue={print.range}
          onBlur={(e) => setPrint({ ...print, range: e.target.value })}
        />
      </label>
      <Sel
        label="Scaling"
        value={print.scaleMode}
        options={[
          ['fit', 'Fit to media'],
          ['custom', 'Custom %'],
          ['tile', 'Tile pages'],
        ]}
        onCommit={(scaleMode) => setPrint({ ...print, scaleMode })}
      />
      <Sel
        label="Output"
        value={print.output}
        options={[
          ['composite', 'Composite'],
          ['separations', 'Separations'],
        ]}
        onCommit={(output) => setPrint({ ...print, output })}
      />
      <Sel
        label="Media"
        value={
          MEDIA_PRESETS.find((m) => m.width === print.mediaWidth && m.height === print.mediaHeight)
            ?.id ?? 'custom'
        }
        options={[
          ...MEDIA_PRESETS.map(
            (m) => [m.id, `${m.label} ${m.width}×${m.height}pt`] as [string, string],
          ),
          ['custom', 'Custom'] as [string, string],
        ]}
        onCommit={(id) => {
          const media = MEDIA_PRESETS.find((m) => m.id === id);
          if (media) setPrint({ ...print, mediaWidth: media.width, mediaHeight: media.height });
        }}
      />
      <Num
        label="Media width (pt)"
        value={print.mediaWidth}
        onCommit={(mediaWidth) => setPrint({ ...print, mediaWidth: Math.max(50, mediaWidth) })}
      />
      <Num
        label="Media height (pt)"
        value={print.mediaHeight}
        onCommit={(mediaHeight) => setPrint({ ...print, mediaHeight: Math.max(50, mediaHeight) })}
      />
      <Sel
        label="Orientation"
        value={print.orientation}
        options={[
          ['portrait', 'Portrait'],
          ['landscape', 'Landscape'],
        ]}
        onCommit={(orientation) => setPrint({ ...print, orientation })}
      />
      <Num
        label="Custom scale %"
        value={print.scalePercent}
        onCommit={(scalePercent) =>
          setPrint({ ...print, scalePercent: Math.min(1000, Math.max(1, scalePercent)) })
        }
      />
      <Sel
        label={t('vectorPrint.placement')}
        value={print.placement}
        options={[
          ['top-left', 'Top left'],
          ['top-center', 'Top centre'],
          ['top-right', 'Top right'],
          ['middle-left', 'Middle left'],
          ['center', 'Centre'],
          ['middle-right', 'Middle right'],
          ['bottom-left', 'Bottom left'],
          ['bottom-center', 'Bottom centre'],
          ['bottom-right', 'Bottom right'],
        ]}
        onCommit={(placement) => setPrint({ ...print, placement })}
      />
      <Num
        label="Placement offset X (pt)"
        value={print.placementOffsetX}
        onCommit={(placementOffsetX) => setPrint({ ...print, placementOffsetX })}
      />
      <Num
        label="Placement offset Y (pt)"
        value={print.placementOffsetY}
        onCommit={(placementOffsetY) => setPrint({ ...print, placementOffsetY })}
      />
      <Sel
        label={t('vectorPrint.tileMode')}
        value={print.tileMode}
        options={[
          ['imageable', 'Tile imageable areas'],
          ['full', 'Tile full pages'],
        ]}
        onCommit={(tileMode) => setPrint({ ...print, tileMode })}
      />
      <Num
        label="Tile overlap (pt)"
        value={print.tileOverlap}
        onCommit={(tileOverlap) => setPrint({ ...print, tileOverlap: Math.max(0, tileOverlap) })}
      />
      <Num
        label="Imageable margin (pt)"
        value={print.imageableMargin}
        onCommit={(imageableMargin) =>
          setPrint({ ...print, imageableMargin: Math.max(0, imageableMargin) })
        }
      />
      <Sel
        label="Overprint"
        value={print.overprint}
        options={[
          ['preserve', 'Preserve'],
          ['discard', 'Discard'],
          ['simulate', 'Simulate'],
        ]}
        onCommit={(overprint) => setPrint({ ...print, overprint })}
      />
      <Sel
        label="Transparency flattener"
        value={print.flattener}
        options={[
          ['high', 'High resolution'],
          ['medium', 'Medium resolution'],
          ['low', 'Low resolution'],
        ]}
        onCommit={(flattener) => setPrint({ ...print, flattener })}
      />
      <Sel
        label={`${t('vectorPrint.screening')} mode`}
        value={print.screening.mode}
        options={[
          ['in-rip', 'In-RIP separations'],
          ['host', 'Host-based separations'],
        ]}
        onCommit={(mode) => setPrint({ ...print, screening: { ...print.screening, mode } })}
      />
      <Num
        label="Screen frequency (lpi)"
        value={print.screening.frequencyLpi}
        onCommit={(frequencyLpi) =>
          setPrint({ ...print, screening: { ...print.screening, frequencyLpi } })
        }
      />
      <Num
        label="Screen angle offset°"
        value={print.screening.angleOffset}
        onCommit={(angleOffset) =>
          setPrint({ ...print, screening: { ...print.screening, angleOffset } })
        }
      />
      <Sel
        label="Spot function"
        value={print.screening.spotFunction}
        options={[
          ['round', 'Round'],
          ['diamond', 'Diamond'],
          ['ellipse', 'Ellipse'],
          ['line', 'Line'],
          ['square', 'Square'],
          ['cross', 'Cross'],
        ]}
        onCommit={(spotFunction) =>
          setPrint({ ...print, screening: { ...print.screening, spotFunction } })
        }
      />
      <Num
        label="Screening resolution (dpi)"
        value={print.screening.resolutionDpi}
        onCommit={(resolutionDpi) =>
          setPrint({ ...print, screening: { ...print.screening, resolutionDpi } })
        }
      />
      <Num
        label="Printer resolution (dpi)"
        value={print.printerResolutionDpi}
        onCommit={(printerResolutionDpi) => setPrint({ ...print, printerResolutionDpi })}
      />
      <Sel
        label="Emulsion"
        value={print.emulsion}
        options={[
          ['up', 'Emulsion up (right-reading)'],
          ['down', 'Emulsion down (mirrored)'],
        ]}
        onCommit={(emulsion) => setPrint({ ...print, emulsion })}
      />
      <Sel
        label="Image polarity"
        value={print.polarity}
        options={[
          ['positive', 'Positive'],
          ['negative', 'Negative'],
        ]}
        onCommit={(polarity) => setPrint({ ...print, polarity })}
      />
      {(
        [
          ['collate', 'Collate'],
          ['reverseOrder', 'Reverse order'],
          ['ignoreArtboards', 'Ignore artboards (whole canvas)'],
          ['useDocumentBleed', 'Use document bleed'],
          ['convertSpotToProcess', 'Convert spot to process'],
          ['overprintBlack', t('vectorPrint.overprintBlack')],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={print[key]}
            onChange={(e) => setPrint({ ...print, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      {(
        [
          ['trim', 'Trim marks'],
          ['registration', 'Registration marks'],
          ['colorBars', 'Colour bars'],
          ['pageInfo', 'Page info'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={print.marks[key]}
            onChange={(e) =>
              setPrint({ ...print, marks: { ...print.marks, [key]: e.target.checked } })
            }
          />
          {label}
        </label>
      ))}
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          run('Print PDF ready', async () => {
            const result = await client.illustrator.printDocument.mutate({
              document: doc as never,
              settings: print,
            });
            downloadBase64(result.filename, result.base64, 'application/pdf');
            onStatus(
              `Print: ${result.plan.length} page(s), ${result.copies} cop${result.copies === 1 ? 'y' : 'ies'}`,
            );
          })
        }
      >
        Print (PDF)
      </Button>

      <p className={panelHeading}>{t('vectorPrint.summary')}</p>
      <p className="text-caption text-muted-foreground">
        {summary.pages} page(s) · {summary.media} · {summary.output} · {summary.copies} cop
        {summary.copies === 1 ? 'y' : 'ies'}
        {summary.collate ? ' collated' : ''} · {summary.summary.errors} error(s),{' '}
        {summary.summary.warnings} warning(s) · {summary.links.length} linked/placed image(s)
      </p>
      {summary.links.map((link) => (
        <p key={link.nodeId} className="text-caption text-muted-foreground">
          {link.name}: {link.embedded ? 'embedded' : link.path || '(no path)'} · {link.status} ·{' '}
          {link.effectivePpi} ppi effective
        </p>
      ))}
      {summary.separations.screening.map((row) => (
        <p key={row.plate} className="text-caption text-muted-foreground">
          {row.plate}: {row.frequencyLpi} lpi · {row.angle}° · {row.spotFunction} ·{' '}
          {row.resolutionDpi} dpi ({row.mode})
        </p>
      ))}

      <p className={panelHeading}>{t('vectorPrint.presets')}</p>
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Preset name</span>
        <input
          className="w-36 rounded border bg-transparent px-1 py-0.5"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          placeholder="Press A4"
          aria-label="Press A4"
        />
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (!presetName.trim()) return;
            setPrintPresets((presets) => upsertPrintPreset(presets, presetName, print));
            onStatus(`Print preset “${presetName.trim()}” saved`);
          }}
        >
          {t('vectorPrint.savePreset')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            download(
              'print-presets.json',
              new Blob([exportPrintPresets(printPresets)], { type: 'application/json' }),
            )
          }
        >
          Export presets
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json,application/json';
            input.onchange = async () => {
              const file = input.files?.[0];
              if (!file) return;
              const imported = importPrintPresets(await file.text());
              setPrintPresets((presets) =>
                imported.reduce(
                  (all, preset) => upsertPrintPreset(all, preset.name, preset.settings),
                  presets,
                ),
              );
              onStatus(`Imported ${imported.length} print preset(s)`);
            };
            input.click();
          }}
        >
          Import presets
        </Button>
      </div>
      {printPresets.map((preset) => (
        <div key={preset.id} className="flex items-center gap-1 text-xs">
          <span className="min-w-0 flex-1 truncate">{preset.name}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPrint(preset.settings);
              setPresetName(preset.name);
              onStatus(`Print preset “${preset.name}” loaded`);
            }}
          >
            Load
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPrintPresets((presets) => deletePrintPreset(presets, preset.name))}
          >
            Delete
          </Button>
        </div>
      ))}

      <p className={panelHeading}>{t('vectorPrint.flattenerPreview')}</p>
      <p className="text-caption text-muted-foreground">{summary.flattener.report}</p>
      {summary.flattener.regions.length === 0 ? (
        <p className="text-xs text-muted-foreground">No transparency regions.</p>
      ) : (
        summary.flattener.regions.map((region) => (
          <p key={region.nodeId} className="text-caption text-muted-foreground">
            {region.name}: {region.reasons.join(', ')} · complexity {region.complexity} · bounds{' '}
            {Math.round(region.bounds.width)}×{Math.round(region.bounds.height)}pt · fit zoom{' '}
            {region.fitZoom}×
          </p>
        ))
      )}

      <p className={panelHeading}>{t('vectorPrint.attributes')}</p>
      {attributes ? (
        <>
          <p className="text-caption text-muted-foreground">
            {attributes.name} ({attributes.kind})
            {attributes.imageMap ? ' · image-map area from URL' : ''}
          </p>
          {attributes.items.map((item) => (
            <label key={item.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={item.overprint}
                onChange={(e) =>
                  onDoc(
                    setAttributes(doc, attributes.nodeId, {
                      overprint: e.target.checked,
                      overprintItemId: item.id,
                    }),
                  )
                }
              />
              Overprint {item.kind}
            </label>
          ))}
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={attributes.knockout}
              onChange={(e) =>
                onDoc(setAttributes(doc, attributes.nodeId, { knockout: e.target.checked }))
              }
            />
            Knockout shape
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={attributes.knockoutGroup}
              onChange={(e) =>
                onDoc(setAttributes(doc, attributes.nodeId, { knockoutGroup: e.target.checked }))
              }
            />
            Knockout group
          </label>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">URL</span>
            <input
              className="w-36 rounded border bg-transparent px-1 py-0.5"
              defaultValue={attributes.hyperlink}
              key={attributes.hyperlink}
              placeholder="https://…"
              aria-label="Hyperlink address"
              onBlur={(e) =>
                onDoc(setAttributes(doc, attributes.nodeId, { hyperlink: e.target.value.trim() }))
              }
            />
          </label>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{t('vectorPrint.noSelection')}</p>
      )}

      <p className={panelHeading}>Export / import</p>
      <Sel
        label="PDF preset"
        value={preset}
        options={[
          ['illustrator-default', 'Illustrator Default'],
          ['press-quality', 'Press Quality'],
          ['high-quality-print', 'High Quality Print'],
          ['smallest-file', 'Smallest File'],
          ['pdfx-1a', 'PDF/X-1a'],
          ['pdfx-3', 'PDF/X-3'],
          ['pdfx-4', 'PDF/X-4'],
        ]}
        onCommit={setPreset}
      />
      <div className="flex flex-wrap gap-1">
        {[
          'pdf',
          'ai',
          'ait',
          'eps',
          'dxf',
          'svgz',
          'png',
          'jpeg',
          'tiff',
          'webp',
          'gif',
          'bmp',
          'tga',
          'psd',
          'package',
        ].map((format) => (
          <Button key={format} size="sm" variant="outline" onClick={() => void exportAs(format)}>
            {format === 'package' ? 'Package' : format.toUpperCase()}
          </Button>
        ))}
        <Button size="sm" onClick={importFile}>
          Open file…
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">
        .ai carries PDF-compatible artwork plus Dockflow private editing data, so reopening here is
        lossless. EPS/DXF/PDF import reports every conversion in the status line.
      </p>
    </div>
  );
}
