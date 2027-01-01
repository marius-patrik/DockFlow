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

type PreviewRetouchTool = 'spot-heal' | 'clone' | 'dodge' | 'burn' | 'sponge' | 'dust';

/** Slice 36 panel section: retouching & repair verification (§51) —
 * spot healing, healing brush, patch, content-aware move/fill, clone
 * stamp, red eye, blur/sharpen/smudge, dodge/burn, sponge, dust.
 * All processing is server-side via image.* (auto-MCP). */
export function RetouchVerifySection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [tool, setTool] = useState<PreviewRetouchTool>('spot-heal');
  const [amount, setAmount] = useState(50);
  const catalogue = useQuery(
    trpc.image.retouchCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.retouchReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyRetouch.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.retouchPreview.queryOptions({ id: doc.id, tool, amount }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('image.retouchVerify.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} retouch/repair checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — spot healing, patch, content-aware
            fill, clone stamp, red eye, dodge/burn, sponge, dust.
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label={t('image.retouchVerify.search')}
            className={inputCls}
            placeholder={`${t('image.retouchVerify.search')}…`}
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
                    `${r.data.layers} layers (${Object.keys(r.data.layerKinds).join(', ') || 'none'}), ` +
                      `${r.data.clippedLayers} clipped, ${r.data.maskedLayers} masked, ` +
                      `${r.data.colourMode}/${r.data.bitDepth}-bit`,
                  );
              })
            }
          >
            {t('image.retouchVerify.report')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} retouch checks`);
              })
            }
          >
            {t('image.retouchVerify.verify')}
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
            Tool
            <ChoiceSelect
              aria-label="Preview retouch tool"
              className={inputCls}
              value={tool}
              onValueChange={(e) => setTool(e as PreviewRetouchTool)}
            >
              {(['spot-heal', 'clone', 'dodge', 'burn', 'sponge', 'dust'] as const).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            Amount
            <NumericInput
              aria-label="Preview retouch amount"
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
                    `${r.data.tool} ${r.data.amount}: mean luminance ` +
                      `${r.data.meanBefore.toFixed(1)} → ${r.data.meanAfter.toFixed(1)} (right half)`,
                  );
              })
            }
          >
            {t('image.retouchVerify.preview')}
          </Button>
        </div>
        {preview.data && (
          <img
            alt="Retouch synthetic-scene preview"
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
