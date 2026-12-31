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

type PreviewSymmetry = 'vertical' | 'dual-axis' | 'radial' | 'mandala' | 'spiral' | 'wavy';

/** Slice 34 panel section: painting & brush verification (§49) —
 * tip profile, dynamics, scattering, texture, symmetry, mixer.
 * All processing is server-side via image.* (auto-MCP). */
export function PaintingVerifySection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [symmetry, setSymmetry] = useState<PreviewSymmetry>('mandala');
  const [hardness, setHardness] = useState(0.6);
  const [size, setSize] = useState(36);
  const catalogue = useQuery(
    trpc.image.paintingCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.paintingReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyPainting.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.paintingPreview.queryOptions({ id: doc.id, symmetry, hardness, size }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('image.paintingVerify.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} painting/brush checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — tip profile, shape/colour dynamics,
            scattering, texture, transfer, symmetry, mixer brush.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label={t('image.paintingVerify.search')}
            className={inputCls}
            placeholder={`${t('image.paintingVerify.search')}…`}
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
                    `${r.data.visibleLayers}/${r.data.layers} visible layers, ` +
                      `${r.data.maskedLayers} masked, ${r.data.rasterLayers} raster` +
                      (r.data.hasSelection ? ', selection active' : ''),
                  );
              })
            }
          >
            {t('image.paintingVerify.report')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} painting checks`);
              })
            }
          >
            {t('image.paintingVerify.verify')}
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
            Symmetry
            <ChoiceSelect
              aria-label="Preview symmetry"
              className={inputCls}
              value={symmetry}
              onValueChange={(e) => setSymmetry(e as PreviewSymmetry)}
            >
              {(['vertical', 'dual-axis', 'radial', 'mandala', 'spiral', 'wavy'] as const).map(
                (entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ),
              )}
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            Hardness
            <NumericInput
              aria-label="Preview brush hardness"
              className={inputCls}
              min={0}
              max={1}
              step={0.1}
              value={hardness}
              onChange={setHardness}
            />
          </div>
          <div className="flex items-center gap-1">
            Size
            <NumericInput
              aria-label="Preview brush size"
              className={inputCls}
              min={4}
              max={200}
              step={4}
              value={size}
              onChange={setSize}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void preview.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `${r.data.dabs} dabs, ${r.data.stamped} symmetry stamps, ` +
                      `${Math.round(r.data.coverage * 100)}% coverage`,
                  );
              })
            }
          >
            {t('image.paintingVerify.preview')}
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Painting symmetry stroke preview"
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
