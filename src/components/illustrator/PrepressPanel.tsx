import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { normalizeDocument, type VectorDocument } from '@/lib/illustrator/model';
import {
  convertColorMode,
  defaultPrintSettings,
  documentStatistics,
  preflight,
  separations,
} from '@/lib/illustrator/prepress';
import { useTRPCClient } from '@/lib/trpc';
import { Num, panelHeading, panelSection, Sel } from './panel-controls';

/** Prepress panel (slice 7, parity §1/§21/§26): document setup,
 * separations preview, preflight, print, format export/import, package.
 * Server renders PDF/AI/raster/package; separations + preflight run the
 * same pure engine locally for instant feedback. */
export function PrepressPanel({
  doc,
  onDoc,
  onStatus,
}: {
  doc: VectorDocument;
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
}) {
  const client = useTRPCClient();
  const [hiddenPlates, setHiddenPlates] = useState<string[]>([]);
  const [preset, setPreset] = useState('press-quality');
  const [print, setPrint] = useState(defaultPrintSettings());
  const sep = useMemo(() => separations(doc), [doc]);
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
        });
        downloadBase64(result.filename, result.base64, 'application/pdf');
      } else if (format === 'ai' || format === 'ait') {
        const result = await client.illustrator.exportAi.mutate({
          document,
          template: format === 'ait',
        });
        downloadBase64(result.filename, result.base64, 'application/pdf');
      } else if (format === 'eps') {
        const result = await client.illustrator.exportEps.mutate({ document, marks: print.marks });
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
          format: format as 'png' | 'jpeg' | 'tiff' | 'webp' | 'gif',
          scale: 2,
        });
        downloadBase64(result.filename, result.base64, `image/${format}`);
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
      <p className="text-[11px] text-muted-foreground">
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
          <span className="w-16 text-right text-muted-foreground">
            {Math.round(plate.coverage * 100)}% · {plate.objects} obj
          </span>
        </label>
      ))}
      <p className="text-[11px] text-muted-foreground">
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
                    ? 'text-amber-600'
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
          className="w-24 rounded border bg-transparent px-1 py-0.5 text-right"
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
      <p className="text-[11px] text-muted-foreground">
        .ai carries PDF-compatible artwork plus Dockflow private editing data, so reopening here is
        lossless. EPS/DXF/PDF import reports every conversion in the status line.
      </p>
    </div>
  );
}
