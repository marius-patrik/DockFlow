import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { WARP_PRESETS, type WarpPreset } from '../../functions/image-transform';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';
import { WARP_PRESETS, type WarpPreset } from '@dockflow/plugin-image/functions/image-transform';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 32 panel section: transform & warp verification (§47) —
 * affine, resampling, perspective, warp presets, puppet, seams.
 * All processing is server-side via image.* (auto-MCP). */
export function TransformSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [preset, setPreset] = useState<WarpPreset>('bulge');
  const [bend, setBend] = useState(0.6);
  const catalogue = useQuery(
    trpc.image.transformCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.transformReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyTransform.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.warpPreview.queryOptions({ id: doc.id, preset, bend }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">Transform &amp; warp</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} transform checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — affine, resampling, perspective,
            warp, puppet, content-aware scale.
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label="Search transform checks"
            className={inputCls}
            placeholder="Search transform checks…"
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
                    `${r.data.width}×${r.data.height}, ${r.data.layers} layers, content ` +
                      (r.data.contentBounds
                        ? `${r.data.contentBounds.width}×${r.data.contentBounds.height} at ` +
                          `${r.data.contentBounds.minX},${r.data.contentBounds.minY}`
                        : 'empty'),
                  );
              })
            }
          >
            Transform report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} transform checks`);
              })
            }
          >
            Verify transform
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
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            Warp preset
            <select
              aria-label="Warp preview preset"
              className={inputCls}
              value={preset}
              onChange={(e) => setPreset(e.target.value as WarpPreset)}
            >
              {WARP_PRESETS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            Bend
            <NumericInput
              aria-label="Warp preview bend"
              className={inputCls}
              min={-1}
              max={1}
              step={0.1}
              value={bend}
              onChange={setBend}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void preview.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `${r.data.preset} bend ${r.data.bend}: coverage ` +
                      `${(r.data.before.coverage * 100).toFixed(1)}% → ` +
                      `${(r.data.after.coverage * 100).toFixed(1)}%`,
                  );
              })
            }
          >
            Warp preview
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Warp preview"
            className="max-h-40 self-start border"
            src={`data:image/png;base64,${preview.data.previewPngBase64}`}
          />
        )}
        {verifyQuery.data && (
          <ul className="text-xs opacity-80">
            {verifyQuery.data.results.map((result) => (
              <li key={result.id}>
                {result.pass ? '✓' : '✗'} {result.id} — {result.evidence}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
