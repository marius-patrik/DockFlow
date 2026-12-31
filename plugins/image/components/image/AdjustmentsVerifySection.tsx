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

type PreviewAdjustment =
  | 'levels'
  | 'curves'
  | 'hue-saturation'
  | 'vibrance'
  | 'black-white'
  | 'colour-balance'
  | 'invert'
  | 'posterize';

/** Slice 35 panel section: adjustments & tone verification (§50) —
 * levels/curves, hue/saturation/vibrance, colour balance, black &
 * white, channel mixer, shadows/highlights, apply image.
 * All processing is server-side via image.* (auto-MCP). */
export function AdjustmentsVerifySection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [adjustment, setAdjustment] = useState<PreviewAdjustment>('curves');
  const [amount, setAmount] = useState(40);
  const catalogue = useQuery(
    trpc.image.adjustmentsCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.adjustmentsReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyAdjustments.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.adjustmentsPreview.queryOptions({ id: doc.id, adjustment, amount }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('image.adjustmentsVerify.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} adjustment/tone checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — levels, curves, exposure,
            hue/saturation, colour balance, black &amp; white, mixer, shadows/highlights.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label={t('image.adjustmentsVerify.search')}
            className={inputCls}
            placeholder={`${t('image.adjustmentsVerify.search')}…`}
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
                    `${r.data.adjustmentLayers} adjustment layers (${Object.keys(r.data.adjustmentTypes).join(', ') || 'none'}), ` +
                      `${r.data.clippedAdjustments} clipped, ${r.data.maskedAdjustments} masked, ` +
                      `${r.data.colourMode}/${r.data.bitDepth}-bit`,
                  );
              })
            }
          >
            {t('image.adjustmentsVerify.report')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} adjustment checks`);
              })
            }
          >
            {t('image.adjustmentsVerify.verify')}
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
            Adjustment
            <ChoiceSelect
              aria-label="Preview adjustment"
              className={inputCls}
              value={adjustment}
              onValueChange={(e) => setAdjustment(e as PreviewAdjustment)}
            >
              {(
                [
                  'levels',
                  'curves',
                  'hue-saturation',
                  'vibrance',
                  'black-white',
                  'colour-balance',
                  'invert',
                  'posterize',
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
              aria-label="Preview adjustment amount"
              className={inputCls}
              min={-100}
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
                    `${r.data.adjustment} ${r.data.amount}: mean luminance ` +
                      `${r.data.meanBefore.toFixed(1)} → ${r.data.meanAfter.toFixed(1)} (right half)`,
                  );
              })
            }
          >
            {t('image.adjustmentsVerify.preview')}
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Adjustments split test-chart preview"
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
