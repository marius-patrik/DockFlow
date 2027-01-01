import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

type PreviewFilter =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'sharpen'
  | 'emboss'
  | 'find-edges'
  | 'mosaic'
  | 'add-noise'
  | 'clouds'
  | 'solarize'
  | 'twirl';

/** Slice 38 panel section: filters verification (§53) — blur, distort, noise, pixelate, render, sharpen, stylize, other, gallery, smart filters/fade. All processing server-side via image.* (auto-MCP). */
export function FiltersVerifySection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [tool, setTool] = useState<PreviewFilter>('gaussian-blur');
  const [amount, setAmount] = useState(50);
  const catalogue = useQuery(
    trpc.image.filtersCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.filtersReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyFiltersCases.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.filtersPreview.queryOptions({ id: doc.id, filter: tool, amount }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('image.filtersVerify.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} filter checks ({catalogue.data.summary.handled} handled,{' '}
            {catalogue.data.summary.partial} partial) — blur, distort, noise, pixelate, render,
            sharpen, stylize, gallery, smart filters.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label={t('image.filtersVerify.search')}
            className={inputCls}
            placeholder={`${t('image.filtersVerify.search')}…`}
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
                    `${r.data.layers} layers, ${r.data.catalogueFilters} catalogue filters (${r.data.galleryFilters} gallery), ${r.data.colourMode}/${r.data.bitDepth}-bit, available: ${r.data.availability.available}`,
                  );
              })
            }
          >
            {t('image.filtersVerify.report')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} filter checks`);
              })
            }
          >
            {t('image.filtersVerify.verify')}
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
            Filter
            <ChoiceSelect
              aria-label="Preview filter"
              className={inputCls}
              value={tool}
              onValueChange={(e) => setTool(e as PreviewFilter)}
            >
              {(
                [
                  'gaussian-blur',
                  'motion-blur',
                  'sharpen',
                  'emboss',
                  'find-edges',
                  'mosaic',
                  'add-noise',
                  'clouds',
                  'solarize',
                  'twirl',
                ] as const
              ).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            Amount
            <NumericInput
              aria-label="Preview filter amount"
              className={inputCls}
              min={0}
              max={100}
              step={5}
              value={amount}
              onChange={setAmount}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void preview.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `${r.data.filter} ${r.data.amount}: ${r.data.changedPixels} pixels changed, mean delta ${r.data.meanDelta.toFixed(1)}`,
                  );
              })
            }
          >
            {t('image.filtersVerify.preview')}
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Filter composite preview"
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
