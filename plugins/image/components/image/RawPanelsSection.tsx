import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';
const BIN_IDS = Array.from({ length: 32 }, (_, i) => `histogram-bin-${i}`);

/** Slice 21 panel section: Camera Raw panels & verification (§36) — the
 * 14-panel catalogue with controls mapped to develop settings, apply a
 * panel's probe develop to the active layer, verify every panel against
 * the reference photo server-side, and read the layer histogram with its
 * Light drag regions. Everything via image.* (auto-MCP). */
export function RawPanelsSection({
  doc,
  activeLayer,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  onDone: () => void;
}) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('masking');
  const [note, setNote] = useState('');
  const catalogue = useQuery(
    trpc.image.rawPanelCatalogue.queryOptions(query ? { query } : undefined),
  );
  const verifyQuery = useQuery({
    ...trpc.image.verifyRawPanels.queryOptions(),
    enabled: false,
  });
  const histogram = useQuery({
    ...trpc.image.rawHistogram.queryOptions({ id: doc.id, layerId: activeLayer ?? '' }),
    enabled: Boolean(activeLayer),
  });
  const develop = useMutation(trpc.image.rawDevelop.mutationOptions({ onSuccess: onDone }));
  const panels = catalogue.data?.panels ?? [];
  const panel = panels.find((entry) => entry.id === selected) ?? panels[0];
  const probe = panel ? catalogue.data?.probes[panel.id] : undefined;
  const resultById = new Map((verifyQuery.data?.results ?? []).map((r) => [r.id, r] as const));
  const luminance = histogram.data?.luminance ?? [];
  const peak = Math.max(1, ...luminance);

  return (
    <details>
      <summary className="cursor-pointer font-medium">Camera Raw panels &amp; verification</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.panels} panels · {catalogue.data.summary.controls} controls (
            {catalogue.data.summary.available} available, {catalogue.data.summary.status} status) ·{' '}
            {catalogue.data.summary.lensProfiles} lens profiles ·{' '}
            {catalogue.data.summary.cropAspects} crop aspects
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search Camera Raw panels"
            className={inputCls}
            placeholder="Search panels…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ChoiceSelect
            aria-label="Camera Raw panel"
            className="bg-transparent text-xs"
            value={panel?.id ?? ''}
            onValueChange={(e) => setSelected(e)}
          >
            {panels.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            disabled={!panel || !activeLayer || !probe}
            onClick={() =>
              panel &&
              probe &&
              develop.mutate({
                id: doc.id,
                layerId: activeLayer ?? '',
                settings: probe.settings as never,
                masks: probe.masks as never,
                asNewLayer: true,
              })
            }
          >
            Apply {panel?.label ?? 'panel'} probe
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Verified ${r.data.passed}/${r.data.total} Camera Raw panels on the reference photo, ${r.data.failed} failed`,
                  );
              })
            }
          >
            Verify all panels
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {luminance.length > 0 && (
          <div role="img" aria-label="Layer histogram" className="flex h-10 items-end gap-px">
            {luminance.map((count, bin) => (
              <div
                key={BIN_IDS[bin]}
                className="min-w-0 flex-1 bg-current opacity-50"
                style={{ height: `${Math.max(2, (count / peak) * 100)}%` }}
              />
            ))}
          </div>
        )}
        {panel && (
          <div className="max-h-72 overflow-auto">
            {panel.controls.map((control) => (
              <div key={control.id} className={rowCls}>
                <span className="font-medium">{control.label}</span>
                <span className="opacity-60">{control.setting || 'workspace'}</span>
                {control.status === 'status' && <span className="opacity-60">status</span>}
                {control.note && <span className="opacity-60">{control.note}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="max-h-72 overflow-auto">
          {panels.map((entry) => {
            const result = resultById.get(entry.id);
            if (!result) return null;
            return (
              <div key={entry.id} className={rowCls}>
                <span className={result.pass ? 'text-success' : 'text-destructive'}>
                  {result.pass ? '✓' : '✗'}
                </span>
                <span className="font-medium">{entry.label}</span>
                <span className="opacity-60">{result.evidence}</span>
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}
