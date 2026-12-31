import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
type ProofPreset = ImageOutputs['detailCatalogue']['proofPresets'][number]['id'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 26 panel section: additional detail verification (§41) —
 * Colour Table palette, HDR histogram, colour-blind/duotone proof
 * previews, layer bounds, .act export and verify-all probes. All
 * processing is server-side via image.* (auto-MCP); the client
 * renders previews and reports. */
export function DetailSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [preset, setPreset] = useState<ProofPreset>('deuteranopia');
  const [sort, setSort] = useState<'popularity' | 'hue' | 'luminance'>('popularity');
  const catalogue = useQuery(
    trpc.image.detailCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.detailReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const proof = useQuery({
    ...trpc.image.detailProofPreview.queryOptions({ id: doc.id, preset }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyDetail.queryOptions(), enabled: false });
  const actQuery = useQuery({
    ...trpc.image.exportColourTable.queryOptions({ id: doc.id }),
    enabled: false,
  });

  const palette =
    sort === 'hue'
      ? report.data?.paletteByHue
      : sort === 'luminance'
        ? report.data?.paletteByLuminance
        : report.data?.palette;
  const maxBin = Math.max(1, ...(report.data?.histogram.bins ?? [1]));

  return (
    <details>
      <summary className="cursor-pointer font-medium">Detail checks</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} detail checks ({catalogue.data.summary.handled} handled,{' '}
            {catalogue.data.summary.partial} partial) — type, colour table, duotone, HDR, proof
            presets, layer bounds, symmetry, coverage, determinism.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search detail checks"
            className={inputCls}
            placeholder="Search detail checks…"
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
                    `${r.data.paletteSize} colours in table, histogram ${r.data.histogram.total} px, ` +
                      `scratch ${r.data.scratch.totalMb} MB, reveal-all ${r.data.layerBounds.revealAll.width}×${r.data.layerBounds.revealAll.height}`,
                  );
              })
            }
          >
            Detail report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} detail checks`);
              })
            }
          >
            Verify detail
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void actQuery.refetch().then((r) => {
                if (!r.data) return;
                const bytes = Uint8Array.from(atob(r.data.dataBase64), (c) => c.charCodeAt(0));
                const url = URL.createObjectURL(
                  new Blob([bytes], { type: 'application/octet-stream' }),
                );
                const link = document.createElement('a');
                link.href = url;
                link.download = `${doc.name}.act`;
                link.click();
                URL.revokeObjectURL(url);
                setNote(`Colour table exported (${r.data.colours} colours, ${r.data.bytes} bytes)`);
              })
            }
          >
            Export .act
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {query && catalogue.data && (
          <ul className="text-xs opacity-80">
            {catalogue.data.cases.map((item) => (
              <li key={item.id}>
                {item.group} — {item.title} ({item.status})
              </li>
            ))}
          </ul>
        )}
        {report.data && palette && (
          <>
            <div className={rowCls}>
              <span>Colour table sort</span>
              {(['popularity', 'hue', 'luminance'] as const).map((mode) => (
                <Button
                  key={mode}
                  size="sm"
                  variant={sort === mode ? 'default' : 'outline'}
                  onClick={() => setSort(mode)}
                >
                  {mode}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-0.5" role="img" aria-label="Colour table palette">
              {palette.map((colour) => (
                <span
                  key={`${colour.r}-${colour.g}-${colour.b}-${colour.count}`}
                  className="inline-block h-4 w-4 border"
                  style={{ background: `rgb(${colour.r},${colour.g},${colour.b})` }}
                  role="img"
                  aria-label={`rgb(${colour.r},${colour.g},${colour.b}) used ${colour.count} times`}
                />
              ))}
            </div>
            <div
              className="flex h-12 items-end gap-px"
              role="img"
              aria-label="HDR luminance histogram"
            >
              {report.data.histogram.bins
                .map((count, i) => ({ count, ev: i * 0.375 - 8 }))
                .map((bin) => (
                  <span
                    key={`bin-${bin.ev}ev`}
                    className="min-w-1 flex-1 bg-current opacity-60"
                    style={{ height: `${Math.max(2, (bin.count / maxBin) * 100)}%` }}
                  />
                ))}
            </div>
            <div className="text-xs opacity-80">
              Exposure preview of 50% grey: −2EV {report.data.exposure.minus2Ev}, 0EV{' '}
              {report.data.exposure.zeroEv}, +2EV {report.data.exposure.plus2Ev}. Layers:{' '}
              {report.data.layerBounds.layers
                .map(
                  (layer) =>
                    `${layer.name}${layer.offCanvas ? ' (off-canvas)' : layer.clipped ? ' (clipped)' : ''}`,
                )
                .join(', ')}
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                ...report.data.proofs.map((item) => [item.preset, item.pngBase64] as const),
                ['duotone', report.data.duotonePngBase64] as const,
              ].map(([label, png]) => (
                <figure key={label} className="text-center">
                  <img
                    alt={`${label} proof preview`}
                    className="max-h-24 border"
                    src={`data:image/png;base64,${png}`}
                  />
                  <figcaption className="text-xs opacity-70">{label}</figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
        <div className={rowCls}>
          <label>
            Proof preset{' '}
            <ChoiceSelect
              aria-label="Proof preset"
              className={inputCls}
              value={preset}
              onValueChange={(e) => setPreset(e as ProofPreset)}
            >
              {(catalogue.data?.proofPresets ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void proof.refetch().then((r) => {
                if (r.data) setNote(`Proof preview: ${r.data.preset}`);
              })
            }
          >
            Proof preview
          </Button>
          {proof.data && (
            <img
              alt={`${proof.data.preset} proof preview`}
              className="max-h-24 border"
              src={`data:image/png;base64,${proof.data.pngBase64}`}
            />
          )}
        </div>
        {verifyQuery.data && (
          <ul className="text-xs opacity-80">
            {verifyQuery.data.results.map((result) => (
              <li key={result.id}>
                {result.pass ? '✓' : '✗'} {result.title} — {result.evidence}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
