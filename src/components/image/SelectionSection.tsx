import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = RouterOutputs['image']['get'];
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 30 panel section: selection & masking verification (§45) —
 * selection algebra, feather/expand/smooth, refine edge over the
 * document's actual selection, colour/focus range readouts, channel
 * calculations, marching ants, verify-all probes. All processing is
 * server-side via image.* (auto-MCP). */
export function SelectionSection({ doc }: { doc: Doc }) {
  const trpc = useTRPC();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [radius, setRadius] = useState(4);
  const [contrast, setContrast] = useState(0.2);
  const [shiftEdge, setShiftEdge] = useState(0);
  const [feather, setFeather] = useState(0);
  const [smartRadius, setSmartRadius] = useState(true);
  const catalogue = useQuery(
    trpc.image.selectionCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.selectionReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifySelection.queryOptions(), enabled: false });
  const refine = useQuery({
    ...trpc.image.refineSelection.queryOptions({
      id: doc.id,
      radius,
      smartRadius,
      contrast,
      shiftEdge,
      feather,
    }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">Selection &amp; masking</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} selection checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — algebra, feather/expand/smooth,
            refine edge, colour &amp; focus range, channel calculations, marching ants.
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label="Search selection checks"
            className={inputCls}
            placeholder="Search selection checks…"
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
                    r.data.hasSelection
                      ? `${r.data.kind} selection, coverage ${(r.data.stats.coverage * 100).toFixed(1)}%, ` +
                          `${r.data.contourSegments} contour segments, skin-tone ${(r.data.ranges.skinToneCoverage * 100).toFixed(1)}%, ` +
                          `in-focus ${(r.data.ranges.focusCoverage * 100).toFixed(1)}%`
                      : `No active selection (whole canvas); skin-tone ${(r.data.ranges.skinToneCoverage * 100).toFixed(1)}%, ` +
                          `in-focus ${(r.data.ranges.focusCoverage * 100).toFixed(1)}%`,
                  );
              })
            }
          >
            Selection report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} selection checks`);
              })
            }
          >
            Verify selection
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
            Radius
            <input
              aria-label="Refine radius"
              className={inputCls}
              type="number"
              min={0}
              max={250}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-1">
            <input
              aria-label="Smart radius"
              type="checkbox"
              checked={smartRadius}
              onChange={(e) => setSmartRadius(e.target.checked)}
            />
            Smart radius
          </label>
          <label className="flex items-center gap-1">
            Contrast
            <input
              aria-label="Refine contrast"
              className={inputCls}
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-1">
            Shift edge
            <input
              aria-label="Shift edge"
              className={inputCls}
              type="number"
              min={-100}
              max={100}
              value={shiftEdge}
              onChange={(e) => setShiftEdge(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-1">
            Feather
            <input
              aria-label="Refine feather"
              className={inputCls}
              type="number"
              min={0}
              max={250}
              value={feather}
              onChange={(e) => setFeather(Number(e.target.value))}
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void refine.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Refined: coverage ${(r.data.before.coverage * 100).toFixed(1)}% → ` +
                      `${(r.data.after.coverage * 100).toFixed(1)}%, partial ${r.data.before.partialPixels} → ` +
                      `${r.data.after.partialPixels}px`,
                  );
              })
            }
          >
            Refine selection
          </Button>
        </div>
        {refine.data && (
          <img
            alt="Refined selection mask preview"
            className="max-h-40 self-start border"
            src={`data:image/png;base64,${refine.data.previewPngBase64}`}
          />
        )}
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
