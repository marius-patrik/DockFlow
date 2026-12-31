import type { ImageOutputs } from '../image-host/image-host-types';
import { getImageHost } from '../image-host/get-image-host';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 37 panel section: history, undo & snapshots verification
 * (§52) — state list/jump, undo toggle vs step, cap, non-linear
 * branch, visibility, snapshots, brush source, purge, edit log.
 * All processing is server-side via image.* (auto-MCP). */
export function HistoryVerifySection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [steps, setSteps] = useState(-2);
  const [nonLinear, setNonLinear] = useState(true);
  const catalogue = useQuery(
    trpc.image.historyCatalogue.queryOptions(query ? { query } : undefined),
  );
  const report = useQuery({
    ...trpc.image.historyReport.queryOptions({ id: doc.id }),
    enabled: false,
  });
  const verifyQuery = useQuery({ ...trpc.image.verifyHistory.queryOptions(), enabled: false });
  const preview = useQuery({
    ...trpc.image.historyPreview.queryOptions({ id: doc.id, steps, nonLinear }),
    enabled: false,
  });

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('image.historyVerify.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.total} history/undo checks ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial) — jump, toggle vs step, cap,
            non-linear branch, snapshots, brush source, purge, edit log.
          </div>
        )}
        <div className={rowCls}>
          <input
            aria-label={t('image.historyVerify.search')}
            className={inputCls}
            placeholder={`${t('image.historyVerify.search')}…`}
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
                    `${r.data.snapshots} snapshots, ${r.data.editLogEntries} log entries, ` +
                      `cap ${r.data.options.states} states, last edit ${r.data.lastEdit ?? 'none'}`,
                  );
              })
            }
          >
            {t('image.historyVerify.report')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data) setNote(`Verified ${r.data.passed}/${r.data.total} history checks`);
              })
            }
          >
            {t('image.historyVerify.verify')}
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
          <div className="flex items-center gap-1">
            Steps
            <NumericInput
              aria-label="Preview history steps"
              className={inputCls}
              min={-10}
              max={10}
              step={1}
              value={steps}
              onChange={setSteps}
            />
          </div>
          <label className="flex items-center gap-1">
            <input
              aria-label="Preview non-linear history"
              type="checkbox"
              checked={nonLinear}
              onChange={(e) => setNonLinear(e.target.checked)}
            />
            Non-linear
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void preview.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `jump ${r.data.moved}: ${r.data.stateLabels.join(' → ')} ` +
                      `(present ${r.data.presentLabel}, ${r.data.futureStates} future)`,
                  );
              })
            }
          >
            {t('image.historyVerify.preview')}
          </Button>
        </div>
        {preview.data && (
          <img
            alt="History state-timeline preview"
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
