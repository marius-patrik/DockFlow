import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 27 panel section: interactive surfaces & session
 * verification (§42) — mixer-brush simulation, sampling mask,
 * announcements, verify-all probes. All processing is server-side
 * via image.* (auto-MCP); the client renders previews and reports. */
export function InteractiveSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [wet, setWet] = useState(50);
  const [mix, setMix] = useState(50);
  const [flow, setFlow] = useState(80);
  const catalogue = useQuery(
    trpc.image.interactiveCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.interactiveReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const stroke = useQuery({
    ...trpc.image.mixerStroke.queryOptions({
      id: doc.id,
      wet: wet / 100,
      mix: mix / 100,
      flow: flow / 100,
    }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyInteractive.queryOptions(), enabled: false });

  const slider = (label: string, value: number, set: (v: number) => void) => (
    <label className="flex items-center gap-1">
      {label}
      <input
        aria-label={`Mixer brush ${label}`}
        max={100}
        min={0}
        type="range"
        value={value}
        onChange={(e) => set(Number(e.target.value))}
      />
      <span>{value}%</span>
    </label>
  );

  return (
    <details>
      <summary className="cursor-pointer font-medium">Interactive checks</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} interactive checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — variable/colour fonts, mixer brush,
            sampling mask, presence, announcements, keyboard task, autosave, recovery, progressive
            tiles.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search interactive checks"
            className={inputCls}
            placeholder="Search interactive checks…"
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
                    `Sampling centre ${r.data.sampling.centreWeight.toFixed(2)}, corner ${r.data.sampling.cornerWeight.toFixed(2)}; ` +
                      `keyboard task ${r.data.keyboard.ok ? 'ok' : 'has pointer-only steps'}; ` +
                      `${r.data.presence.peers.length} peers`,
                  );
              })
            }
          >
            Interactive report
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} interactive checks`);
              })
            }
          >
            Verify interactive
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
          <span>Mixer brush</span>
          {slider('Wet', wet, setWet)}
          {slider('Mix', mix, setMix)}
          {slider('Flow', flow, setFlow)}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void stroke.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Reservoir load ${r.data.reservoirBefore.load.toFixed(2)} → ${r.data.reservoirAfter.load.toFixed(2)}, ` +
                      `colour rgb(${r.data.reservoirAfter.colour.r},${r.data.reservoirAfter.colour.g},${r.data.reservoirAfter.colour.b})`,
                  );
              })
            }
          >
            Simulate stroke
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {stroke.data && (
            <figure className="text-center">
              <img
                alt="Mixer brush stroke preview"
                className="max-h-24 border"
                src={`data:image/png;base64,${stroke.data.pngBase64}`}
              />
              <figcaption className="text-xs opacity-70">mixer stroke</figcaption>
            </figure>
          )}
          {report.data && (
            <>
              <figure className="text-center">
                <img
                  alt="Content-aware sampling mask preview"
                  className="max-h-24 border"
                  src={`data:image/png;base64,${report.data.sampling.maskPngBase64}`}
                />
                <figcaption className="text-xs opacity-70">sampling mask</figcaption>
              </figure>
              <figure className="text-center">
                <img
                  alt="Mixer brush report preview"
                  className="max-h-24 border"
                  src={`data:image/png;base64,${report.data.mixer.pngBase64}`}
                />
                <figcaption className="text-xs opacity-70">mixer report</figcaption>
              </figure>
            </>
          )}
        </div>
        {report.data && (
          <ul className="text-xs opacity-80">
            {report.data.announcements.map((item) => (
              <li key={item.locale}>
                {item.locale}: {item.tool}; {item.layer}; {item.slider}
              </li>
            ))}
          </ul>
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
