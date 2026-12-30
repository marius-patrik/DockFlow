import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { LAYER_BLEND_MODES, type LayerBlendMode } from '../../functions/image-layers';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';
import {
  LAYER_BLEND_MODES,
  type LayerBlendMode,
} from '@dockflow/plugin-image/functions/image-layers';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { withContentKeys } from '@/lib/with-content-keys';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 31 panel section: layers & compositing verification (§46) —
 * blend modes, opacity/fill, clipping, groups, blend-if, knockout.
 * All processing is server-side via image.* (auto-MCP). */
export function LayersSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<LayerBlendMode>('multiply');
  const [opacity, setOpacity] = useState(0.6);
  const catalogue = useQuery(
    trpc.image.layersCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.layersReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyLayers.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.blendPreview.queryOptions({
      id: doc.id,
      mode,
      opacity,
      color: { r: 64, g: 128, b: 255 },
    }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">Layers &amp; compositing</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} compositing checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — 27 blend modes, opacity/fill,
            clipping, groups, blend-if, knockout.
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label="Search compositing checks"
            className={inputCls}
            placeholder="Search compositing checks…"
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
                    `${r.data.layers} layers (${r.data.visible} visible, ${r.data.clipped} clipped, ` +
                      `${r.data.groups} groups), composite coverage ` +
                      `${(r.data.composite.coverage * 100).toFixed(1)}%`,
                  );
              })
            }
          >
            Layer report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} compositing checks`);
              })
            }
          >
            Verify layers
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
        {report.data && (
          <ul className="text-xs opacity-80">
            {withContentKeys(report.data.stack, (layer) => `${layer.name}:${layer.kind}`).map(
              ({ key, item: layer }) => (
                <li key={key}>
                  {layer.name} — {layer.kind}, {layer.blendMode}, opacity {layer.opacity}, fill{' '}
                  {layer.fillOpacity}
                  {layer.clipped ? ', clipped' : ''}
                  {layer.group ? `, group ${layer.group}` : ''}
                  {layer.visible ? '' : ', hidden'}
                </li>
              ),
            )}
          </ul>
        )}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            Blend mode
            <select
              aria-label="Blend preview mode"
              className={inputCls}
              value={mode}
              onChange={(e) => setMode(e.target.value as LayerBlendMode)}
            >
              {LAYER_BLEND_MODES.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            Opacity
            <NumericInput
              aria-label="Blend preview opacity"
              className={inputCls}
              min={0}
              max={1}
              step={0.05}
              value={opacity}
              onChange={setOpacity}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void preview.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `${r.data.mode} preview: mean colour ` +
                      r.data.after.meanColour.map((v) => v.toFixed(2)).join('/'),
                  );
              })
            }
          >
            Blend preview
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Blend mode preview"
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
