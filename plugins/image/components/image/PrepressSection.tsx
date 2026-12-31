import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 25 panel section: print & prepress verification (§40) — proof
 * and separation previews, ink-limit/rich-black readout, halftone
 * screen controls, trap preview, PDF/X export with validation, and
 * verify-all probes. All processing is server-side via image.*
 * (auto-MCP); the client renders previews and reports. */
export function PrepressSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [channel, setChannel] = useState('black');
  const [frequency, setFrequency] = useState(150);
  const [angle, setAngle] = useState(45);
  const [shape, setShape] = useState<'round' | 'diamond' | 'square' | 'ellipse' | 'line'>('round');
  const [trapWidth, setTrapWidth] = useState(0.25);
  const catalogue = useQuery(
    trpc.image.prepressCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.prepressReport.queryOptions({ id: doc.id, inkLimitPct: 300 }),
    enabled: false,
  });
  const halftone = useQuery({
    ...trpc.image.halftonePlate.queryOptions({
      id: doc.id,
      channel,
      frequencyLpi: frequency,
      angleDeg: angle,
      shape,
    }),
    enabled: false,
  });
  const trap = useQuery({
    ...trpc.image.trapPreview.queryOptions({ id: doc.id, widthPt: trapWidth }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyPrepress.queryOptions(), enabled: false });
  const exportPdf = useMutation(
    trpc.image.exportPdfX.mutationOptions({
      onSuccess: (result) => {
        const bytes = Uint8Array.from(atob(result.dataBase64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${doc.name}-pdfx.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        setNote(
          `PDF/X exported (${result.bytes} bytes, intent ${result.outputIntent}` +
            `${result.spotPlates.length ? `, spot plates ${result.spotPlates.join(', ')}` : ''}) — ` +
            `validation ${result.validation.passed} pass / ${result.validation.warnings} warn / ${result.validation.failed} fail`,
        );
      },
      onError: (error) => setNote(error.message),
    }),
  );

  return (
    <details>
      <summary className="cursor-pointer font-medium">Print &amp; prepress</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} prepress checks ({catalogue.data.summary.handled}{' '}
            handled) — proof, separations, overprint, trap, ink limit, halftone, PDF/X.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search prepress checks"
            className={inputCls}
            placeholder="Search prepress…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void report.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Ink max ${r.data.ink.maxInkPct.toFixed(0)}% mean ${r.data.ink.meanInkPct.toFixed(0)}% ` +
                      `over-limit ${r.data.ink.overLimitPct.toFixed(1)}% rich-black ${r.data.ink.richBlackPct.toFixed(1)}%`,
                  );
              })
            }
          >
            Prepress report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} prepress checks`);
              })
            }
          >
            Verify prepress
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportPdf.mutate({ id: doc.id, outputIntent: 'FOGRA39' })}
          >
            Export PDF/X
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {report.data && (
          <div className="flex flex-wrap gap-2">
            {[
              ['Proof', report.data.proofPngBase64],
              ['Overprint', report.data.overprintPngBase64],
              ...report.data.plates.map(
                (plate) =>
                  [`${plate.channel} ${plate.coveragePct.toFixed(1)}%`, plate.pngBase64] as const,
              ),
            ].map(([label, png]) => (
              <figure key={label} className="text-center">
                <img
                  alt={`${label} preview`}
                  className="max-h-24 border"
                  src={`data:image/png;base64,${png}`}
                />
                <figcaption className="text-xs opacity-70">{label}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <div className={rowCls}>
          <label>
            Halftone channel{' '}
            <ChoiceSelect
              aria-label="Halftone channel"
              className={inputCls}
              value={channel}
              onValueChange={(e) => setChannel(e)}
            >
              {['cyan', 'magenta', 'yellow', 'black'].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            lpi{' '}
            <NumericInput
              aria-label="Halftone frequency"
              className={`${inputCls} w-16`}
              value={frequency}
              onChange={setFrequency}
            />
          </div>
          <div className="flex items-center gap-1">
            angle°{' '}
            <NumericInput
              aria-label="Halftone angle"
              className={`${inputCls} w-16`}
              value={angle}
              onChange={setAngle}
            />
          </div>
          <label>
            shape{' '}
            <ChoiceSelect
              aria-label="Halftone dot shape"
              className={inputCls}
              value={shape}
              onValueChange={(e) => setShape(e as typeof shape)}
            >
              {(['round', 'diamond', 'square', 'ellipse', 'line'] as const).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void halftone.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `${r.data.channel} screen ${r.data.frequencyLpi}lpi ${r.data.angleDeg}° ${r.data.shape}: ` +
                      `coverage ${r.data.coveragePct.toFixed(1)}% vs tone ${r.data.meanTonePct.toFixed(1)}%`,
                  );
              })
            }
          >
            Screen plate
          </Button>
          <div className="flex items-center gap-1">
            Trap pt{' '}
            <NumericInput
              aria-label="Trap width points"
              className={`${inputCls} w-16`}
              step={0.05}
              value={trapWidth}
              onChange={setTrapWidth}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void trap.refetch().then((r) => {
                if (r.data)
                  setNote(`Trapped ${r.data.trappedPixels} edge pixels at ${r.data.widthPt}pt`);
              })
            }
          >
            Trap preview
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {halftone.data && (
            <figure className="text-center">
              <img
                alt="Halftone plate preview"
                className="max-h-24 border"
                src={`data:image/png;base64,${halftone.data.pngBase64}`}
              />
              <figcaption className="text-xs opacity-70">
                {halftone.data.channel} {halftone.data.frequencyLpi}lpi
              </figcaption>
            </figure>
          )}
          {trap.data && (
            <figure className="text-center">
              <img
                alt="Trap preview"
                className="max-h-24 border"
                src={`data:image/png;base64,${trap.data.pngBase64}`}
              />
              <figcaption className="text-xs opacity-70">Trap {trap.data.widthPt}pt</figcaption>
            </figure>
          )}
        </div>
        <div className="max-h-40 overflow-auto">
          {(catalogue.data?.cases ?? []).map((item) => (
            <div key={item.id} className={rowCls}>
              <span className="font-medium">{item.label}</span>
              <span className="opacity-60">{item.group}</span>
              <span className="opacity-60">{item.detail}</span>
            </div>
          ))}
        </div>
        <div className="max-h-40 overflow-auto">
          {(verifyQuery.data?.results ?? []).map((result) => (
            <div key={result.id} className={rowCls}>
              <span className={result.pass ? 'text-success' : 'text-destructive'}>
                {result.pass ? '✓' : '✗'}
              </span>
              <span className="font-medium">{result.id}</span>
              <span className="opacity-60">{result.evidence}</span>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
