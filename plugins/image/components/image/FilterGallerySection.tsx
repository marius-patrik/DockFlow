import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 20 panel section: filter gallery & verification (§35) — the full
 * 115-filter catalogue grouped as Photoshop groups them, apply any filter
 * to the active layer destructively or as a smart filter, and run the
 * per-filter verification (reference image, destructive + smart + masked)
 * server-side with evidence. Everything via image.* (auto-MCP). */
export function FilterGallerySection({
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
  const [selected, setSelected] = useState('oil-paint');
  const [asSmart, setAsSmart] = useState(false);
  const [note, setNote] = useState('');
  const catalogue = useQuery(
    trpc.image.filterCatalogue.queryOptions(query ? { query } : undefined),
  );
  const verifyQuery = useQuery({
    ...trpc.image.verifyFilters.queryOptions(),
    enabled: false,
  });
  const applyFilter = useMutation(trpc.image.applyFilter.mutationOptions({ onSuccess: onDone }));
  const filters = catalogue.data?.filters ?? [];
  const entry = filters.find((f) => f.id === selected) ?? filters[0];
  const resultById = new Map(
    (verifyQuery.data?.groups ?? []).flatMap((g) => g.results.map((r) => [r.id, r] as const)),
  );

  return (
    <details>
      <summary className="cursor-pointer font-medium">Filter gallery &amp; verification</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} filters ·{' '}
            {catalogue.data.summary.groups.map((g) => `${g.group} ${g.count}`).join(' · ')}
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search filters"
            className={inputCls}
            placeholder="Search filters…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ChoiceSelect
            aria-label="Filter"
            className="bg-transparent text-xs"
            value={entry?.id ?? ''}
            onValueChange={(e) => setSelected(e)}
          >
            {filters.map((f) => (
              <option key={f.id} value={f.id}>
                {f.group} — {f.label}
              </option>
            ))}
          </ChoiceSelect>
          <label className="flex items-center gap-1">
            <Checkbox checked={asSmart} onCheckedChange={(e) => setAsSmart(e)} />
            Smart filter
          </label>
          <Button
            size="sm"
            disabled={!entry || !activeLayer}
            onClick={() =>
              entry &&
              applyFilter.mutate({
                id: doc.id,
                layerId: activeLayer ?? '',
                filter: entry.id as never,
                params: entry.defaults,
                asSmartFilter: asSmart,
              })
            }
          >
            Apply {entry?.label ?? 'filter'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Verified ${r.data.passed}/${r.data.total} filters destructive + smart + masked, ${r.data.failed} failed`,
                  );
              })
            }
          >
            Verify all filters
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        <div className="max-h-72 overflow-auto">
          {filters.map((f) => {
            const result = resultById.get(f.id);
            return (
              <div key={f.id} className={rowCls}>
                {result && (
                  <span className={result.pass ? 'text-success' : 'text-destructive'}>
                    {result.pass ? '✓' : '✗'}
                  </span>
                )}
                <span className="font-medium">{f.label}</span>
                <span className="opacity-60">{f.group}</span>
                {result && <span className="opacity-60">{result.evidence}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}
