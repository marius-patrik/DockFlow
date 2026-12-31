import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { SHEET_CHART_LINE_STROKE_WIDTH } from '@dockflow/lib/svg-preview-stroke-widths';
import { BarChart3, PieChart, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CHART_TYPES,
  type ChartData,
  type ChartInfo,
  chartFamily,
  isPercentStacked,
  isStacked,
  listCharts,
} from '../../functions/sheet-charts';
import type { SheetChart, SheetChartType, SheetWorkbook } from '../../functions/sheet-model';

const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';
const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';
const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';
/** Base icon-size token only (max-3-sizes rule). */
const iconCls = 'size-4';

type Result = Promise<{ workbook: SheetWorkbook }>;
type ChartPatch = Partial<Omit<SheetChart, 'id' | 'series' | 'dataRange'>>;

interface Props {
  snapshot: () => SheetWorkbook | null;
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  createChart: (
    workbook: SheetWorkbook,
    input: {
      range: string;
      type: SheetChartType;
      title?: string | undefined;
      seriesIn: 'columns' | 'rows';
    },
  ) => Result;
  recommendedCharts: (
    workbook: SheetWorkbook,
    range: string,
  ) => Promise<{ recommendations: { type: SheetChartType; reason: string }[] }>;
  updateChart: (workbook: SheetWorkbook, chartId: string, patch: ChartPatch) => Result;
  deleteChart: (workbook: SheetWorkbook, chartId: string) => Result;
  switchChartRowColumn: (workbook: SheetWorkbook, chartId: string) => Result;
  addChartSeries: (
    workbook: SheetWorkbook,
    chartId: string,
    input: { valuesRef: string; name?: string },
  ) => Result;
  removeChartSeries: (workbook: SheetWorkbook, chartId: string, index: number) => Result;
  chartData: (workbook: SheetWorkbook, chartId: string) => Promise<{ chart: ChartData }>;
}

type LabelFn = (series: ChartData['series'][number], i: number) => string;
interface PreviewProps {
  data: ChartData;
  width: number;
  height: number;
  label: LabelFn;
}

function PiePreview({ data, width, height, label }: PreviewProps) {
  const family = chartFamily(data.type);
  const series = data.series[0];
  const values = (series?.values ?? []).map((v) => Math.max(0, v ?? 0));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2 - 24;
  const inner = family === 'doughnut' ? (radius * data.doughnutHoleSize) / 100 : 0;
  let angle = (data.firstSliceAngle * Math.PI) / 180 - Math.PI / 2;
  const body = (
    <svg width={width} height={height} role="img" aria-label={data.title ?? data.name}>
      {values.map((value, i) => {
        const sweep = (value / total) * Math.PI * 2;
        const start = angle;
        angle += sweep;
        const mid = start + sweep / 2;
        const point = (r: number, a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
        const large = sweep > Math.PI ? 1 : 0;
        const path =
          inner > 0
            ? `M${point(radius, start)} A${radius},${radius} 0 ${large} 1 ${point(radius, angle)} L${point(inner, angle)} A${inner},${inner} 0 ${large} 0 ${point(inner, start)} Z`
            : `M${cx},${cy} L${point(radius, start)} A${radius},${radius} 0 ${large} 1 ${point(radius, angle)} Z`;
        const text = series ? label(series, i) : '';
        return (
          <g key={`${data.categories[i] ?? 'slice'}-${value}`}>
            <path
              d={path}
              fill={series?.pointColors?.[i] ?? series?.color}
              stroke="var(--background)"
            />
            {text ? (
              <text
                x={cx + (radius + 12) * Math.cos(mid)}
                y={cy + (radius + 12) * Math.sin(mid)}
                textAnchor="middle"
                fontSize={10}
                fill="currentColor"
              >
                {text}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
  return body;
}

function CartesianPreview({ data, width, height, label }: PreviewProps) {
  const family = chartFamily(data.type);
  const padLeft = family === 'bar' ? 72 : 44;
  const padBottom = 28;
  const padTop = 10;
  const plotW = width - padLeft - 12;
  const plotH = height - padTop - padBottom;
  const { min, max, ticks, logScale, reverse } = data.axis;
  const scale = (value: number) => {
    const t = logScale
      ? (Math.log10(Math.max(value, min)) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))
      : (value - min) / (max - min || 1);
    return reverse ? 1 - t : t;
  };
  const percent = isPercentStacked(data.type);
  const stacked = isStacked(data.type);
  const shown = (series: ChartData['series'][number], i: number) =>
    percent ? (series.percents[i] ?? null) : series.values[i];
  const categories = Math.max(data.categories.length, 1);
  const slot = (family === 'bar' ? plotH : plotW) / categories;
  const gapFactor = 1 / (1 + data.gapWidth / 100);
  const groupSize = slot * Math.max(0.1, gapFactor);
  const overlapFactor = 1 - Math.max(0, data.overlap) / 100;
  const barSize = stacked
    ? groupSize
    : (groupSize / Math.max(1, data.series.length)) *
      (data.series.length > 1 ? 1 / overlapFactor : 1);
  const elements: React.ReactNode[] = [];
  for (const tick of ticks) {
    const t = scale(percent ? tick : tick);
    if (family === 'bar') {
      const x = padLeft + t * plotW;
      elements.push(
        <g key={`tick-${tick}`}>
          {data.majorGridlines ? (
            <line
              x1={x}
              y1={padTop}
              x2={x}
              y2={padTop + plotH}
              stroke="currentColor"
              opacity={0.15}
            />
          ) : null}
          <text x={x} y={height - 8} textAnchor="middle" fontSize={9} fill="currentColor">
            {percent ? `${Math.round(tick * 100)}%` : tick}
          </text>
        </g>,
      );
    } else {
      const y = padTop + plotH - t * plotH;
      elements.push(
        <g key={`tick-${tick}`}>
          {data.majorGridlines ? (
            <line
              x1={padLeft}
              y1={y}
              x2={padLeft + plotW}
              y2={y}
              stroke="currentColor"
              opacity={0.15}
            />
          ) : null}
          <text x={padLeft - 4} y={y + 3} textAnchor="end" fontSize={9} fill="currentColor">
            {percent ? `${Math.round(tick * 100)}%` : tick}
          </text>
        </g>,
      );
    }
  }
  data.categories.forEach((category, i) => {
    if (family === 'bar')
      elements.push(
        <text
          key={`cat-${category}`}
          x={padLeft - 4}
          y={padTop + slot * i + slot / 2 + 3}
          textAnchor="end"
          fontSize={9}
          fill="currentColor"
        >
          {category}
        </text>,
      );
    else
      elements.push(
        <text
          key={`cat-${category}`}
          x={padLeft + slot * i + slot / 2}
          y={height - 8}
          textAnchor="middle"
          fontSize={9}
          fill="currentColor"
        >
          {category}
        </text>,
      );
  });
  if (family === 'column' || family === 'bar') {
    data.categories.forEach((_, i) => {
      let stackPos = 0;
      let stackNeg = 0;
      data.series.forEach((series, s) => {
        const value = shown(series, i);
        if (value === null || value === undefined) return;
        const base = stacked ? (value >= 0 ? stackPos : stackNeg) : 0;
        if (stacked) {
          if (value >= 0) stackPos += value;
          else stackNeg += value;
        }
        const from = scale(base);
        const to = scale(base + value);
        const offset = stacked
          ? (slot - groupSize) / 2
          : (slot - groupSize) / 2 + s * barSize * overlapFactor;
        const text = label(series, i);
        const error = series.errorBars?.[i];
        if (family === 'column') {
          const x = padLeft + slot * i + offset;
          const y = padTop + plotH - Math.max(from, to) * plotH;
          const h = Math.max(1, Math.abs(to - from) * plotH);
          elements.push(
            <g key={`${series.name}-${data.categories[i] ?? i}`}>
              <rect x={x} y={y} width={Math.max(1, barSize - 1)} height={h} fill={series.color} />
              {error ? (
                <line
                  x1={x + barSize / 2}
                  x2={x + barSize / 2}
                  y1={padTop + plotH - scale(value + error) * plotH}
                  y2={padTop + plotH - scale(value - error) * plotH}
                  stroke="currentColor"
                />
              ) : null}
              {text ? (
                <text
                  x={x + barSize / 2}
                  y={y - 3}
                  textAnchor="middle"
                  fontSize={9}
                  fill="currentColor"
                >
                  {text}
                </text>
              ) : null}
            </g>,
          );
        } else {
          const y = padTop + slot * i + offset;
          const x = padLeft + Math.min(from, to) * plotW;
          const w = Math.max(1, Math.abs(to - from) * plotW);
          elements.push(
            <g key={`${series.name}-${data.categories[i] ?? i}`}>
              <rect x={x} y={y} width={w} height={Math.max(1, barSize - 1)} fill={series.color} />
              {text ? (
                <text x={x + w + 3} y={y + barSize / 2 + 3} fontSize={9} fill="currentColor">
                  {text}
                </text>
              ) : null}
            </g>,
          );
        }
      });
    });
    if (family === 'column') {
      // Column trendlines and the Pareto cumulative line (PLAN 88).
      for (const series of data.series) {
        if (!series.trendline) continue;
        const trend = series.trendline.points
          .map((p, i) => {
            const x = padLeft + slot * p.x + slot / 2;
            const y = padTop + plotH - scale(p.y) * plotH;
            return `${i ? 'L' : 'M'}${x},${y}`;
          })
          .join(' ');
        elements.push(
          <path
            key={`trend-${series.name}`}
            d={trend}
            fill="none"
            stroke={series.color}
            strokeDasharray={data.type === 'pareto' ? undefined : '5 3'}
          />,
        );
      }
    }
  } else {
    // line / area / scatter
    data.series.forEach((series) => {
      const points = data.categories
        .map((_, i) => {
          const value = shown(series, i);
          if (value === null || value === undefined) return null;
          const x =
            family === 'scatter'
              ? padLeft + ((series.values[i] ?? 0) / (max || 1)) * plotW
              : padLeft + slot * i + slot / 2;
          const y = padTop + plotH - scale(value) * plotH;
          return { x, y, i };
        })
        .filter((p): p is { x: number; y: number; i: number } => p !== null);
      const path = points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
      if (family === 'area' && points.length)
        elements.push(
          <path
            key={`area-${series.name}`}
            d={`${path} L${points[points.length - 1]?.x},${padTop + plotH - scale(0) * plotH} L${points[0]?.x},${padTop + plotH - scale(0) * plotH} Z`}
            fill={series.color}
            opacity={0.45}
          />,
        );
      if (family !== 'scatter' || data.type !== 'scatter')
        elements.push(
          <path
            key={`line-${series.name}`}
            d={path}
            fill="none"
            stroke={series.color}
            strokeWidth={SHEET_CHART_LINE_STROKE_WIDTH}
          />,
        );
      if (family === 'scatter' || data.type === 'lineMarkers')
        for (const p of points)
          elements.push(
            <circle
              key={`pt-${series.name}-${data.categories[p.i] ?? p.i}`}
              cx={p.x}
              cy={p.y}
              r={3}
              fill={series.color}
            />,
          );
      if (series.trendline) {
        const trend = series.trendline.points
          .map((p, i) => {
            const x = padLeft + slot * p.x + slot / 2;
            const y = padTop + plotH - scale(p.y) * plotH;
            return `${i ? 'L' : 'M'}${x},${y}`;
          })
          .join(' ');
        elements.push(
          <path
            key={`trend-${series.name}`}
            d={trend}
            fill="none"
            stroke={series.color}
            strokeDasharray="5 3"
          />,
        );
      }
      for (const p of points) {
        const text = label(series, p.i);
        if (text)
          elements.push(
            <text
              key={`lbl-${series.name}-${data.categories[p.i] ?? p.i}`}
              x={p.x}
              y={p.y - 5}
              textAnchor="middle"
              fontSize={9}
              fill="currentColor"
            >
              {text}
            </text>,
          );
      }
    });
  }
  const body = (
    <svg width={width} height={height} role="img" aria-label={data.title ?? data.name}>
      {elements}
    </svg>
  );
  return body;
}

/** SVG preview from server-computed chart data (display only). */
function ChartPreview({ data }: { data: ChartData }) {
  const width = Math.min(data.anchor.width, 560);
  const height = Math.round((width * data.anchor.height) / data.anchor.width);
  const family = chartFamily(data.type);
  const label = (series: ChartData['series'][number], i: number) => {
    const parts: string[] = [];
    if (data.dataLabels.showSeries) parts.push(series.name);
    if (data.dataLabels.showCategory) parts.push(data.categories[i] ?? '');
    if (data.dataLabels.showValue && series.values[i] != null)
      parts.push(String(Math.round((series.values[i] as number) * 100) / 100));
    if (data.dataLabels.showPercent && series.percents[i] != null)
      parts.push(`${Math.round((series.percents[i] as number) * 100)}%`);
    return parts.join(' ');
  };
  const legend =
    data.legend === 'none' ? null : (
      <div
        className={`flex flex-wrap gap-2 text-caption ${
          data.legend === 'left' || data.legend === 'right' ? 'flex-col' : 'justify-center'
        }`}
      >
        {data.series.map((series) => (
          <span key={series.name} className="flex items-center gap-1">
            <span
              className="inline-block size-2.5 rounded-sm"
              style={{ background: series.color }}
            />
            {series.name}
          </span>
        ))}
      </div>
    );
  const body =
    family === 'pie' || family === 'doughnut' ? (
      <PiePreview data={data} width={width} height={height} label={label} />
    ) : (
      <CartesianPreview data={data} width={width} height={height} label={label} />
    );
  return (
    <div className="flex flex-col gap-1">
      {data.title ? <p className="text-center text-xs font-medium">{data.title}</p> : null}
      {data.legend === 'top' ? legend : null}
      <div
        className={`flex ${data.legend === 'left' || data.legend === 'right' ? 'gap-2' : 'flex-col'}`}
      >
        {data.legend === 'left' ? legend : null}
        <div className="min-w-0 overflow-x-auto">{body}</div>
        {data.legend === 'right' ? legend : null}
      </div>
      {data.legend === 'bottom' ? legend : null}
      {data.series.map((series) =>
        series.trendline?.equation || series.trendline?.rSquared !== undefined ? (
          <p key={series.name} className="text-caption text-muted-foreground">
            {series.name}: {series.trendline.equation ?? ''}
            {series.trendline.rSquared !== undefined
              ? ` R² = ${Math.round(series.trendline.rSquared * 10000) / 10000}`
              : ''}
          </p>
        ) : null,
      )}
    </div>
  );
}

/**
 * Insert > Charts for the Sheet sidebar (slice 18): create from a
 * range (with recommendations), preview, and adjust every chart
 * element. All computation runs server-side.
 */
export function SheetChartsSection(props: Props) {
  const { t } = useTranslation();
  const [range, setRange] = useState('A1:C5');
  const [type, setType] = useState<SheetChartType>('column');
  const [title, setTitle] = useState('');
  const [seriesIn, setSeriesIn] = useState<'columns' | 'rows'>('columns');
  const [selected, setSelected] = useState('');
  const [recommendations, setRecommendations] = useState<
    { type: SheetChartType; reason: string }[]
  >([]);
  const [seriesRef, setSeriesRef] = useState('');
  const [preview, setPreview] = useState<ChartData | null>(null);
  const [refresh, setRefresh] = useState(0);
  const charts = useMemo(() => {
    void refresh;
    const wb = props.peek();
    return wb ? listCharts(wb).charts : [];
  }, [props, refresh]);
  const chart: ChartInfo | undefined = charts.find((entry) => entry.id === selected) ?? charts[0];
  const chartObject = useMemo(() => {
    void refresh;
    const wb = props.peek();
    if (!wb || !chart) return undefined;
    for (const sheet of Object.values(wb.sheets)) {
      const found = (sheet.charts ?? []).find((entry) => entry.id === chart.id);
      if (found) return found;
    }
    return undefined;
  }, [props, refresh, chart]);

  // Preview refetches when the chart identity or refresh counter changes;
  // the inline panel callbacks and chart object are read latest via ref so
  // unrelated re-renders do not refetch.
  const chartId = chart?.id;
  const previewSourceRef = useRef({ props, chart });
  previewSourceRef.current = { props, chart };
  useEffect(() => {
    void refresh;
    void chartId;
    let cancelled = false;
    const { props: latestProps, chart: latestChart } = previewSourceRef.current;
    const wb = latestProps.peek();
    if (!wb || !latestChart) {
      setPreview(null);
      return;
    }
    void latestProps
      .chartData(wb, latestChart.id)
      .then((result) => {
        if (!cancelled) setPreview(result.chart);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [chartId, refresh]);

  const run = (action: (wb: SheetWorkbook) => Result) => {
    const wb = props.snapshot();
    if (!wb) return;
    fireAndForget(
      'run sheet charts action',
      (async () => {
        try {
          const result = await action(wb);
          props.apply(result.workbook);
          setRefresh((n) => n + 1);
          toast.add({ type: 'success', title: t('sheet.charts.done') });
        } catch (error) {
          toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Failed' });
        }
      })(),
    );
  };
  const patch = (value: ChartPatch) => {
    if (chart) run((wb) => props.updateChart(wb, chart.id, value));
  };
  const toggle = (label: string, active: boolean, onClick: () => void) => (
    <Button
      variant="outline"
      size="sm"
      type="button"
      className={`${btnCls} ${active ? 'bg-(--highlight-fill)' : ''}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {label}
    </Button>
  );

  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className={`${headCls} flex items-center gap-1.5`}>
        <BarChart3 className={iconCls} aria-hidden />
        {t('sheet.charts.title')}
      </p>
      <Input
        className={inputCls}
        value={range}
        onChange={(e) => setRange(e.target.value)}
        aria-label={t('sheet.charts.range')}
        placeholder={t('sheet.charts.range')}
      />
      <div className="flex gap-1.5">
        <ChoiceSelect
          className={inputCls}
          value={type}
          onValueChange={(e) => setType(e as SheetChartType)}
          aria-label={t('sheet.charts.type')}
        >
          {CHART_TYPES.map((entry) => (
            <option key={entry} value={entry}>
              {t(`sheet.charts.types.${entry}`)}
            </option>
          ))}
        </ChoiceSelect>
        {toggle(t('sheet.charts.seriesInRows'), seriesIn === 'rows', () =>
          setSeriesIn((v) => (v === 'rows' ? 'columns' : 'rows')),
        )}
      </div>
      <Input
        className={inputCls}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label={t('sheet.charts.chartTitle')}
        placeholder={t('sheet.charts.chartTitle')}
      />
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() =>
            run((wb) => props.createChart(wb, { range, type, title: title || undefined, seriesIn }))
          }
        >
          {t('sheet.charts.create')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={btnCls}
          onClick={() => {
            const wb = props.snapshot();
            if (!wb) return;
            void props
              .recommendedCharts(wb, range)
              .then((result) => setRecommendations(result.recommendations))
              .catch((error) =>
                toast.add({
                  type: 'error',
                  title: error instanceof Error ? error.message : 'Failed',
                }),
              );
          }}
        >
          {t('sheet.charts.recommended')}
        </Button>
      </div>
      {recommendations.length ? (
        <div className="flex flex-wrap gap-1.5">
          {recommendations.map((entry) => (
            <Button
              variant="secondary"
              size="sm"
              key={entry.type}
              type="button"
              aria-pressed={type === entry.type}
              data-highlight-active={type === entry.type || undefined}
              className={btnCls}
              onClick={() => setType(entry.type)}
            >
              {t(`sheet.charts.types.${entry.type}`)}
            </Button>
          ))}
        </div>
      ) : null}
      {chart && chartObject ? (
        <>
          <ChoiceSelect
            className={inputCls}
            value={chart.id}
            onValueChange={(e) => setSelected(e)}
            aria-label={t('sheet.charts.select')}
          >
            {charts.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.sheetName}
                {entry.dataRange ? `!${entry.dataRange}` : ''}
              </option>
            ))}
          </ChoiceSelect>
          {preview ? <ChartPreview data={preview} /> : null}
          <ChoiceSelect
            className={inputCls}
            value={chartObject.type}
            onValueChange={(e) => patch({ type: e as SheetChartType })}
            aria-label={t('sheet.charts.type')}
          >
            {CHART_TYPES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`sheet.charts.types.${entry}`)}
              </option>
            ))}
          </ChoiceSelect>
          <div className="flex flex-wrap gap-1.5">
            {(['none', 'right', 'bottom', 'top', 'left'] as const).map((position) =>
              toggle(t(`sheet.charts.legend.${position}`), chartObject.legend === position, () =>
                patch({ legend: position }),
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['showValue', 'labelsValue'],
                ['showCategory', 'labelsCategory'],
                ['showSeries', 'labelsSeries'],
                ['showPercent', 'labelsPercent'],
                ['showLeaderLines', 'labelsLeaderLines'],
              ] as const
            ).map(([key, labelKey]) =>
              toggle(t(`sheet.charts.${labelKey}`), chartObject.dataLabels[key], () =>
                patch({
                  dataLabels: { ...chartObject.dataLabels, [key]: !chartObject.dataLabels[key] },
                }),
              ),
            )}
            {toggle(t('sheet.charts.gridlines'), chartObject.majorGridlines, () =>
              patch({ majorGridlines: !chartObject.majorGridlines }),
            )}
            {toggle(t('sheet.charts.showHidden'), chartObject.showHiddenData, () =>
              patch({ showHiddenData: !chartObject.showHiddenData }),
            )}
            {toggle(t('sheet.charts.monochromatic'), chartObject.palette === 'monochromatic', () =>
              patch({
                palette: chartObject.palette === 'monochromatic' ? 'colorful' : 'monochromatic',
              }),
            )}
          </div>
          <label className="flex items-center gap-2 text-xs">
            {t('sheet.charts.gapWidth')}
            <input
              type="range"
              min={0}
              max={500}
              value={chartObject.gapWidth}
              aria-label={t('sheet.charts.gapWidth')}
              onChange={(e) => patch({ gapWidth: Number(e.target.value) })}
            />
            {chartObject.gapWidth}
          </label>
          <label className="flex items-center gap-2 text-xs">
            {t('sheet.charts.overlap')}
            <input
              type="range"
              min={-100}
              max={100}
              value={chartObject.overlap}
              aria-label={t('sheet.charts.overlap')}
              onChange={(e) => patch({ overlap: Number(e.target.value) })}
            />
            {chartObject.overlap}
          </label>
          <label className="flex items-center gap-2 text-xs">
            {t('sheet.charts.width')}
            <input
              type="range"
              min={240}
              max={960}
              step={20}
              value={chartObject.anchor.width}
              aria-label={t('sheet.charts.width')}
              onChange={(e) =>
                patch({ anchor: { ...chartObject.anchor, width: Number(e.target.value) } })
              }
            />
            {chartObject.anchor.width}
          </label>
          <label className="flex items-center gap-2 text-xs">
            {t('sheet.charts.height')}
            <input
              type="range"
              min={160}
              max={720}
              step={20}
              value={chartObject.anchor.height}
              aria-label={t('sheet.charts.height')}
              onChange={(e) =>
                patch({ anchor: { ...chartObject.anchor, height: Number(e.target.value) } })
              }
            />
            {chartObject.anchor.height}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(['gap', 'zero', 'span'] as const).map((mode) =>
              toggle(t(`sheet.charts.emptyMode.${mode}`), chartObject.emptyCells === mode, () =>
                patch({ emptyCells: mode }),
              ),
            )}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() => run((wb) => props.switchChartRowColumn(wb, chart.id))}
            >
              {t('sheet.charts.switchRowColumn')}
            </Button>
          </div>
          <div className="flex gap-1.5">
            <Input
              className={inputCls}
              value={seriesRef}
              onChange={(e) => setSeriesRef(e.target.value)}
              aria-label={t('sheet.charts.seriesValues')}
              placeholder={t('sheet.charts.seriesValues')}
            />
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={btnCls}
              onClick={() =>
                run((wb) => props.addChartSeries(wb, chart.id, { valuesRef: seriesRef }))
              }
            >
              {t('sheet.charts.addSeries')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {chartObject.series.map((series, index) => (
              <Button
                variant="outline"
                size="sm"
                key={`${series.name ?? series.valuesRef}-${series.valuesRef}`}
                type="button"
                className={btnCls}
                onClick={() => run((wb) => props.removeChartSeries(wb, chart.id, index))}
              >
                {t('sheet.charts.removeSeries', { ref: series.valuesRef })}
              </Button>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={`${btnCls} flex items-center gap-1.5`}
            onClick={() => run((wb) => props.deleteChart(wb, chart.id))}
          >
            <Trash2 className={iconCls} aria-hidden />
            {t('sheet.charts.delete')}
          </Button>
        </>
      ) : (
        <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <PieChart className={iconCls} aria-hidden />
          {t('sheet.charts.empty')}
        </p>
      )}
    </div>
  );
}
