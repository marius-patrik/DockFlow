import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SheetWorkbook } from '../../functions/sheet-model';

const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';

export interface ForecastPreviewData {
  timeline: number[];
  actual: (number | null)[];
  forecast: number[];
  lower: number[];
  upper: number[];
  seasonality: number;
  alpha: number;
  beta: number;
  gamma: number;
  mae: number;
  rmse: number;
  step: number;
}

export interface ForecastInput {
  timelineRange: string;
  valuesRange: string;
  horizon?: number | undefined;
  forecastStart?: number | undefined;
  confidenceLevel?: number | undefined;
  seasonality?: number | undefined;
  dataCompletion?: number | undefined;
  aggregation?: number | undefined;
  chartType?: 'line' | 'column' | undefined;
}

interface Props {
  snapshot: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  preview: (workbook: SheetWorkbook, input: ForecastInput) => Promise<ForecastPreviewData>;
  createSheet: (
    workbook: SheetWorkbook,
    input: ForecastInput,
  ) => Promise<{ workbook: SheetWorkbook; sheetName: string; preview: ForecastPreviewData }>;
}

function ForecastChart({ data, kind }: { data: ForecastPreviewData; kind: 'line' | 'column' }) {
  const width = 260;
  const height = 110;
  const all = [...data.lower, ...data.upper];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const x = (i: number) => (i / Math.max(data.timeline.length - 1, 1)) * (width - 8) + 4;
  const y = (v: number) => height - 6 - ((v - min) / span) * (height - 12);
  const line = (xs: (number | null)[]) =>
    xs
      .map((v, i) => (v === null ? null : `${x(i)},${y(v)}`))
      .filter(Boolean)
      .join(' ');
  const band = [
    ...data.upper.map((v, i) => `${x(i)},${y(v)}`),
    ...data.lower.map(
      (_v, i) =>
        `${x(data.lower.length - 1 - i)},${y(data.lower[data.lower.length - 1 - i] as number)}`,
    ),
  ].join(' ');
  const barWidth = Math.max(1, (width - 8) / data.timeline.length - 1);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full rounded-md border"
      role="img"
      aria-label="Forecast chart"
    >
      <polygon points={band} className="fill-accent opacity-40" />
      {kind === 'column'
        ? data.forecast.map((v, i) => (
            <rect
              key={data.timeline[i]}
              x={x(i) - barWidth / 2}
              y={y(v)}
              width={barWidth}
              height={Math.max(height - 6 - y(v), 0)}
              className="fill-primary opacity-60"
            />
          ))
        : null}
      <polyline
        points={line(data.forecast)}
        fill="none"
        className="stroke-primary"
        strokeWidth="1.5"
      />
      <polyline
        points={line(data.actual)}
        fill="none"
        className="stroke-foreground"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/**
 * Data > Forecast sidebar section (slice 21): Create Forecast Sheet
 * dialog options with server-computed preview chart. All computation
 * runs server-side; this renders inputs/results.
 */
export function SheetForecastSection(props: Props) {
  const { t } = useTranslation();
  const [timelineRange, setTimelineRange] = useState('');
  const [valuesRange, setValuesRange] = useState('');
  const [horizon, setHorizon] = useState('');
  const [forecastStart, setForecastStart] = useState('');
  const [confidence, setConfidence] = useState('95');
  const [seasonality, setSeasonality] = useState('1');
  const [completion, setCompletion] = useState('1');
  const [aggregation, setAggregation] = useState('1');
  const [chartType, setChartType] = useState<'line' | 'column'>('line');
  const [preview, setPreview] = useState<ForecastPreviewData | null>(null);
  const [result, setResult] = useState('');

  const input = (): ForecastInput => ({
    timelineRange,
    valuesRange,
    horizon: horizon ? Number(horizon) : undefined,
    forecastStart: forecastStart ? Number(forecastStart) : undefined,
    confidenceLevel: confidence ? Number(confidence) / 100 : undefined,
    seasonality: Number(seasonality),
    dataCompletion: Number(completion),
    aggregation: Number(aggregation),
    chartType,
  });
  const run = async (fn: (wb: SheetWorkbook) => Promise<void>) => {
    const wb = props.snapshot();
    if (!wb) return;
    try {
      await fn(wb);
    } catch (error) {
      toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className={headCls}>{t('sheet.forecast.title', 'Forecast')}</div>
      <Input
        className={inputCls}
        placeholder={t('sheet.forecast.timelineRange', 'Timeline range (e.g. A2:A25)')}
        aria-label={t('sheet.forecast.timelineRange', 'Timeline range (e.g. A2:A25)')}
        value={timelineRange}
        onChange={(e) => setTimelineRange(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.forecast.valuesRange', 'Values range (e.g. B2:B25)')}
        aria-label={t('sheet.forecast.valuesRange', 'Values range (e.g. B2:B25)')}
        value={valuesRange}
        onChange={(e) => setValuesRange(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.forecast.horizon', 'Forecast periods (blank = 25%)')}
        aria-label={t('sheet.forecast.horizon', 'Forecast periods (blank = 25%)')}
        value={horizon}
        onChange={(e) => setHorizon(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.forecast.forecastStart', 'Forecast start (timeline value, optional)')}
        aria-label={t('sheet.forecast.forecastStart', 'Forecast start (timeline value, optional)')}
        value={forecastStart}
        onChange={(e) => setForecastStart(e.target.value)}
      />
      <Input
        className={inputCls}
        placeholder={t('sheet.forecast.confidence', 'Confidence interval %')}
        aria-label={t('sheet.forecast.confidence', 'Confidence interval %')}
        value={confidence}
        onChange={(e) => setConfidence(e.target.value)}
      />
      <ChoiceSelect
        className={inputCls}
        value={seasonality}
        onValueChange={(e) => setSeasonality(e)}
        aria-label={t('sheet.forecast.seasonality', 'Seasonality')}
      >
        <option value="1">
          {t('sheet.forecast.seasonalityDetect', 'Detect seasonality automatically')}
        </option>
        <option value="0">{t('sheet.forecast.seasonalityNone', 'No seasonality')}</option>
        <option value="4">{t('sheet.forecast.seasonalityManual', 'Set manually')}: 4</option>
        <option value="7">{t('sheet.forecast.seasonalityManual', 'Set manually')}: 7</option>
        <option value="12">{t('sheet.forecast.seasonalityManual', 'Set manually')}: 12</option>
      </ChoiceSelect>
      <ChoiceSelect
        className={inputCls}
        value={completion}
        onValueChange={(e) => setCompletion(e)}
        aria-label={t('sheet.forecast.fillMissing', 'Fill missing points using')}
      >
        <option value="1">
          {t('sheet.forecast.fillInterpolate', 'Fill missing: interpolation')}
        </option>
        <option value="0">{t('sheet.forecast.fillZeros', 'Fill missing: zeros')}</option>
      </ChoiceSelect>
      <ChoiceSelect
        className={inputCls}
        value={aggregation}
        onValueChange={(e) => setAggregation(e)}
        aria-label={t('sheet.forecast.aggregate', 'Aggregate duplicates using')}
      >
        <option value="1">{t('sheet.forecast.aggregateAverage', 'Duplicates: average')}</option>
        <option value="7">{t('sheet.forecast.aggregateSum', 'Duplicates: sum')}</option>
        <option value="5">{t('sheet.forecast.aggregateMedian', 'Duplicates: median')}</option>
        <option value="4">{t('sheet.forecast.aggregateMax', 'Duplicates: max')}</option>
        <option value="6">{t('sheet.forecast.aggregateMin', 'Duplicates: min')}</option>
        <option value="2">{t('sheet.forecast.aggregateCount', 'Duplicates: count')}</option>
      </ChoiceSelect>
      <ChoiceSelect
        className={inputCls}
        value={chartType}
        onValueChange={(e) => setChartType(e as 'line' | 'column')}
        aria-label={t('sheet.forecast.chartType', 'Chart type')}
      >
        <option value="line">{t('sheet.forecast.chartLine', 'Line chart')}</option>
        <option value="column">{t('sheet.forecast.chartColumn', 'Column chart')}</option>
      </ChoiceSelect>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            setPreview(await props.preview(wb, input()));
          })
        }
      >
        {t('sheet.forecast.preview', 'Preview Forecast')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={btnCls}
        onClick={() =>
          run(async (wb) => {
            const out = await props.createSheet(wb, input());
            props.apply(out.workbook);
            setPreview(out.preview);
            setResult(
              t('sheet.forecast.created', 'Created {{sheet}} (seasonality {{period}})', {
                sheet: out.sheetName,
                period: out.preview.seasonality,
              }),
            );
          })
        }
      >
        {t('sheet.forecast.create', 'Create Forecast Sheet')}
      </Button>
      {preview ? <ForecastChart data={preview} kind={chartType} /> : null}
      {preview ? (
        <div className="px-1 text-xs text-muted-foreground">
          {t(
            'sheet.forecast.stats',
            'Seasonality {{period}}, α {{alpha}}, β {{beta}}, γ {{gamma}}, MAE {{mae}}, RMSE {{rmse}}',
            {
              period: preview.seasonality,
              alpha: preview.alpha.toFixed(2),
              beta: preview.beta.toFixed(2),
              gamma: preview.gamma.toFixed(2),
              mae: preview.mae.toFixed(2),
              rmse: preview.rmse.toFixed(2),
            },
          )}
        </div>
      ) : null}
      {result ? <div className="px-1 text-xs text-muted-foreground">{result}</div> : null}
    </div>
  );
}
