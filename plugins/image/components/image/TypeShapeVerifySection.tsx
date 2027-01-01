import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

type PreviewShape = 'rounded-rect' | 'ellipse' | 'star' | 'polygon';
type PreviewWarp = 'arc' | 'bulge' | 'wave' | 'twist' | 'none';

/** Slice 33 panel section: type & shape verification (§48) —
 * paragraph layout, type on path, warp text, live shapes, frames.
 * All processing is server-side via image.* (auto-MCP). */
export function TypeShapeVerifySection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [shape, setShape] = useState<PreviewShape>('star');
  const [warp, setWarp] = useState<PreviewWarp>('arc');
  const [bend, setBend] = useState(40);
  const catalogue = useQuery(
    trpc.image.typeShapeCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.typeShapeReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyTypeShape.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.typeShapePreview.queryOptions({ id: doc.id, shape, warp, bend }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">Type &amp; shape verification</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} type/shape checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — paragraph layout, type on a path,
            warp text, live shapes, path operations, frames.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search type and shape checks"
            className={inputCls}
            placeholder="Search type/shape checks…"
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
                    `${r.data.textLayers} text (${r.data.pointType} point, ` +
                      `${r.data.paragraphType} paragraph), ${r.data.shapeLayers} shape, ` +
                      `${r.data.frameLayers} frame layers` +
                      (r.data.fonts.length ? `; fonts ${r.data.fonts.join(', ')}` : '') +
                      (r.data.overflow.length
                        ? `; overflow in ${r.data.overflow.map((o) => o.layer).join(', ')}`
                        : ''),
                  );
              })
            }
          >
            Type/shape report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} type/shape checks`);
              })
            }
          >
            Verify type &amp; shape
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
            Shape
            <ChoiceSelect
              aria-label="Preview shape"
              className={inputCls}
              value={shape}
              onValueChange={(e) => setShape(e as PreviewShape)}
            >
              {(['rounded-rect', 'ellipse', 'star', 'polygon'] as const).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <label className="flex items-center gap-1">
            Warp
            <ChoiceSelect
              aria-label="Preview text warp"
              className={inputCls}
              value={warp}
              onValueChange={(e) => setWarp(e as PreviewWarp)}
            >
              {(['arc', 'bulge', 'wave', 'twist', 'none'] as const).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            Bend
            <NumericInput
              aria-label="Preview warp bend"
              className={inputCls}
              min={-100}
              max={100}
              step={10}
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
                  setNote(`${r.data.shape} + ${r.data.warp} warp bend ${r.data.bend} rendered`);
              })
            }
          >
            Shape + warp preview
          </Button>
        </div>
        {preview.data && (
          <div className="relative max-h-40 self-start border">
            <img
              alt="Shape preview"
              className="max-h-40"
              src={`data:image/png;base64,${preview.data.shapePngBase64}`}
            />
            <img
              alt="Warped text preview"
              className="absolute inset-0 max-h-40"
              src={`data:image/png;base64,${preview.data.textPngBase64}`}
            />
          </div>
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
