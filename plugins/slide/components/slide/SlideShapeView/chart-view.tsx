import { withContentKeys } from '@dockflow/lib/with-content-keys';
import {
  histogramBins,
  quartiles,
  SMARTART_PALETTE,
  waterfallSteps,
} from '@dockflow/plugin-slide/functions/slide-illustrations';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function ChartView({ shape }: { shape: SlideShape }) {
  const chart = shape.chart;
  if (!chart || chart.series.length === 0) return null;
  const type = chart.chartType;
  const palette = SMARTART_PALETTE;
  const firstSeries = chart.series[0];
  if (!firstSeries) return null;
  const first = firstSeries.values;
  const label = shape.altText || 'Chart';
  const count = Math.max(chart.categories.length, ...chart.series.map((s) => s.values.length), 1);
  if (type === 'pie' || type === 'doughnut' || type === 'sunburst') {
    const rings = type === 'sunburst' ? chart.series : [firstSeries];
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={label}>
        {rings.flatMap((series, ring) => {
          const total = Math.max(
            1,
            series.values.reduce((a, b) => a + Math.abs(b), 0),
          );
          const outer = 46 - ring * 14;
          const inner = type === 'pie' ? 0 : Math.max(8, outer - 12);
          let angle = -Math.PI / 2;
          return withContentKeys(series.values, (value) => String(value)).map(
            ({ key, item: value }, i) => {
              const sweep = (Math.abs(value) / total) * Math.PI * 2;
              const a0 = angle;
              angle += sweep;
              const pt = (r: number, a: number) =>
                `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
              const large = sweep > Math.PI ? 1 : 0;
              const d =
                inner === 0
                  ? `M50 50 L${pt(outer, a0)} A${outer} ${outer} 0 ${large} 1 ${pt(outer, angle)} Z`
                  : `M${pt(outer, a0)} A${outer} ${outer} 0 ${large} 1 ${pt(outer, angle)} L${pt(inner, angle)} A${inner} ${inner} 0 ${large} 0 ${pt(inner, a0)} Z`;
              return <path key={`${outer}-${key}`} d={d} fill={palette[i % palette.length]} />;
            },
          );
        })}
      </svg>
    );
  }
  const all = chart.series.flatMap((s) => s.values);
  const max = Math.max(1, ...all.map(Math.abs));
  const y = (v: number) => 54 - (Math.max(0, v) / max) * 48;
  const x = (i: number) => 8 + (i * 88) / Math.max(1, count - 1);
  let body: React.ReactNode = null;
  if (type === 'bar') {
    body = chart.series.flatMap((series, si) =>
      series.values.map((value, i) => {
        const slot = 48 / count;
        return (
          <rect
            key={`${series.name}-${chart.categories[i] ?? series.name}`}
            x={8}
            y={6 + i * slot + (si * slot * 0.7) / chart.series.length}
            width={(Math.max(0, value) / max) * 86}
            height={(slot * 0.7) / chart.series.length}
            fill={series.color}
          />
        );
      }),
    );
  } else if (type === 'funnel') {
    const sorted = [...first].sort((a, b) => b - a);
    body = withContentKeys(sorted, (value) => String(value)).map(({ key, item: value }, i) => {
      const w = (Math.max(0, value) / max) * 80;
      const h = 48 / Math.max(1, sorted.length);
      return (
        <rect
          key={key}
          x={50 - w / 2}
          y={6 + i * h}
          width={w}
          height={h - 1.5}
          fill={palette[i % palette.length]}
        />
      );
    });
  } else if (type === 'waterfall') {
    const steps = waterfallSteps(first);
    const peak = Math.max(1, ...steps.map((s) => Math.max(s.start, s.end)));
    body = withContentKeys(steps, (step) => `${step.start}:${step.end}:${step.delta}`).map(
      ({ key, item: step }, i) => {
        const slot = 90 / count;
        const top = 54 - (Math.max(step.start, step.end) / peak) * 48;
        const height = Math.max(1, (Math.abs(step.delta) / peak) * 48);
        return (
          <rect
            key={key}
            x={7 + i * slot}
            y={top}
            width={slot * 0.65}
            height={height}
            fill={step.delta >= 0 ? '#16a34a' : '#dc2626'}
          />
        );
      },
    );
  } else if (type === 'histogram') {
    const bins = histogramBins(all);
    const peak = Math.max(1, ...bins.map((b) => b.count));
    body = bins.map((bin, i) => (
      <rect
        key={bin.label}
        x={8 + i * (88 / bins.length)}
        y={54 - (bin.count / peak) * 48}
        width={88 / bins.length - 1}
        height={(bin.count / peak) * 48}
        fill={firstSeries.color}
      />
    ));
  } else if (type === 'treemap') {
    const total = Math.max(
      1,
      first.reduce((a, b) => a + Math.abs(b), 0),
    );
    let cursor = 4;
    body = first.map((value, i) => {
      const w = (Math.abs(value) / total) * 92;
      const rect = (
        <g key={chart.categories[i] ?? i}>
          <rect
            x={cursor}
            y={6}
            width={Math.max(1, w - 1)}
            height={46}
            fill={palette[i % palette.length]}
          />
          <text x={cursor + w / 2} y={30} fontSize="4.5" textAnchor="middle" fill="#fff">
            {chart.categories[i] ?? ''}
          </text>
        </g>
      );
      cursor += w;
      return rect;
    });
  } else if (type === 'radar') {
    body = chart.series.map((series) => (
      <polygon
        key={series.name}
        fill={`${series.color}55`}
        stroke={series.color}
        strokeWidth="1.2"
        points={series.values
          .map((value, i) => {
            const angle = (i / Math.max(1, series.values.length)) * Math.PI * 2 - Math.PI / 2;
            const r = (Math.max(0, value) / max) * 24;
            return `${50 + r * Math.cos(angle)},${31 + r * Math.sin(angle)}`;
          })
          .join(' ')}
      />
    ));
  } else if (type === 'scatter') {
    const xs = first;
    const xMax = Math.max(1, ...xs.map(Math.abs));
    body = chart.series
      .slice(1)
      .flatMap((series) =>
        series.values.map((value, i) => (
          <circle
            key={`${series.name}-${chart.categories[i] ?? series.name}`}
            cx={8 + (Math.max(0, xs[i] ?? i) / xMax) * 86}
            cy={y(value)}
            r="1.8"
            fill={series.color}
          />
        )),
      );
  } else if (type === 'boxWhisker') {
    body = chart.series.map((series, si) => {
      const q = quartiles(series.values);
      const cx = 20 + si * (60 / Math.max(1, chart.series.length));
      return (
        <g key={series.name} stroke={series.color} fill="none">
          <line x1={cx} y1={y(q.max)} x2={cx} y2={y(q.min)} />
          <rect
            x={cx - 6}
            y={y(q.q3)}
            width={12}
            height={Math.max(1, y(q.q1) - y(q.q3))}
            fill={`${series.color}44`}
          />
          <line x1={cx - 6} y1={y(q.median)} x2={cx + 6} y2={y(q.median)} strokeWidth="1.6" />
        </g>
      );
    });
  } else {
    // column / line / area / combo / stock / surface / map fallbacks.
    const bars =
      type === 'column' || type === 'combo' || type === 'map'
        ? (type === 'combo' ? [firstSeries] : chart.series).flatMap((series, si) => {
            const seriesCount = type === 'combo' ? 1 : chart.series.length;
            const slot = 90 / count;
            return series.values.map((value, i) => (
              <rect
                key={`${series.name}-${chart.categories[i] ?? series.name}`}
                x={7 + i * slot + (si * slot * 0.7) / seriesCount}
                y={y(value)}
                width={(slot * 0.7) / seriesCount}
                height={54 - y(value)}
                fill={series.color}
              />
            ));
          })
        : null;
    const lines =
      type === 'column' || type === 'map'
        ? null
        : (type === 'combo' ? chart.series.slice(1) : chart.series).map((series) => {
            const points = series.values.map((value, i) => `${x(i)},${y(value)}`).join(' ');
            return type === 'area' || type === 'surface' ? (
              <polygon
                key={series.name}
                points={`8,54 ${points} ${x(series.values.length - 1)},54`}
                fill={`${series.color}66`}
                stroke={series.color}
              />
            ) : (
              <polyline
                key={series.name}
                fill="none"
                stroke={series.color}
                strokeWidth="1.6"
                points={points}
              />
            );
          });
    body = (
      <>
        {bars}
        {lines}
      </>
    );
  }
  return (
    <svg viewBox="0 0 100 62" className="h-full w-full" role="img" aria-label={label}>
      <line x1="6" y1="54" x2="98" y2="54" stroke="#9ca3af" strokeWidth="0.5" />
      {body}
      {chart.categories.map((labelText, i) => (
        <text key={labelText} x={x(i)} y="60" fontSize="4" textAnchor="middle" fill="#6b7280">
          {labelText}
        </text>
      ))}
    </svg>
  );
}
