/** Part 1 of 2 — split from ../SlideShapeView.tsx; entry re-exports all parts. */

import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { highlightSegments } from '@dockflow/plugin-explorer/functions/workspace-search/highlight-segments';
import { type CSSProperties, createElement, type ReactElement } from 'react';
import { characterCss } from '../../../functions/slide-font';
import {
  histogramBins,
  quartiles,
  SMARTART_PALETTE,
  slideIcon,
  smartArtNodes,
  waterfallSteps,
} from '../../../functions/slide-illustrations';
import { evaluateSheetCells } from '../../../functions/slide-insert';
import type { SlideShape } from '../../../functions/slide-model';
import {
  autoFitScale,
  expandTabStops,
  lineSpacingCss,
  paragraphCss,
  paragraphLines,
  textAlignCss,
} from '../../../functions/slide-paragraph';

export const CLIP_PATHS: Record<string, string> = {
  triangle: 'polygon(50% 0%, 100% 100%, 0% 100%)',
  diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
  arrow: 'polygon(0% 25%, 65% 25%, 65% 0%, 100% 50%, 65% 100%, 65% 75%, 0% 75%)',
  star: 'polygon(50% 0%, 62% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 38% 35%)',
};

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

export const ICON_ELEMENTS = new Set(['path', 'circle', 'ellipse', 'rect']);
export const ICON_ATTRIBUTES = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'width',
  'height',
]);

/**
 * Render built-in catalogue icon markup as React elements through an
 * element/attribute allowlist, instead of injecting it as raw HTML.
 * Catalogue entries are self-closing shapes with quoted attributes;
 * anything outside the allowlist is dropped.
 */
function iconElements(markup: string): ReactElement[] {
  const elements: Array<{ tag: string; attrs: Record<string, string> }> = [];
  for (const match of markup.matchAll(/<([a-z]+)((?:\s+[a-z]+="[^"]*")*)\s*\/>/g)) {
    const [, tag, attrText] = match;
    if (!tag || !ICON_ELEMENTS.has(tag)) continue;
    const attrs: Record<string, string> = {};
    for (const attr of (attrText ?? '').matchAll(/([a-z]+)="([^"]*)"/g)) {
      const [, name, value] = attr;
      if (name && value !== undefined && ICON_ATTRIBUTES.has(name)) attrs[name] = value;
    }
    elements.push({ tag, attrs });
  }
  return withContentKeys(elements, (element) => JSON.stringify(element)).map(({ key, item }) =>
    createElement(item.tag, { key, ...item.attrs }),
  );
}

export function IconView({ shape }: { shape: SlideShape }) {
  const found = slideIcon(shape.iconId);
  if (!found) return null;
  return (
    <svg
      className="h-full w-full"
      viewBox="0 0 24 24"
      fill="none"
      stroke={shape.iconColor}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={shape.altText || found.title}
    >
      {iconElements(found.path)}
    </svg>
  );
}

export function SmartArtView({ shape, fontScale }: { shape: SlideShape; fontScale: number }) {
  const nodes = smartArtNodes(shape.smartArtLayout, shape.smartArtItems);
  return (
    <div className="relative h-full w-full" role="img" aria-label={shape.altText || 'SmartArt'}>
      {withContentKeys(nodes, (node) => `${node.x}:${node.y}`).map(({ key, item: node }) => (
        <div
          key={key}
          className="absolute flex items-center justify-center overflow-hidden text-center text-white"
          style={{
            left: `${node.x * 100}%`,
            top: `${node.y * 100}%`,
            width: `${node.w * 100}%`,
            height: `${node.h * 100}%`,
            background: SMARTART_PALETTE[node.accent % SMARTART_PALETTE.length],
            borderRadius: node.geometry === 'ellipse' ? '50%' : '10% / 18%',
            clipPath:
              node.geometry === 'chevron'
                ? 'polygon(0 0, 82% 0, 100% 50%, 82% 100%, 0 100%, 14% 50%)'
                : node.geometry === 'trapezoid'
                  ? 'polygon(6% 0, 94% 0, 100% 100%, 0 100%)'
                  : undefined,
            fontSize: Math.max(9, 15 * fontScale),
            padding: '2%',
          }}
        >
          {node.text}
        </div>
      ))}
    </div>
  );
}

export function TableView({ shape, accent }: { shape: SlideShape; accent: string }) {
  const table = shape.table;
  if (!table) return null;
  const displayRows = table.embeddedSheet ? evaluateSheetCells(table.rows) : table.rows;
  return (
    <table
      className="h-full w-full border-collapse"
      style={{ fontFamily: shape.fontFamily, tableLayout: 'fixed' }}
    >
      {table.colWidthsIn.length > 0 && (
        <colgroup>
          {withContentKeys(table.colWidthsIn, (w) => String(w)).map(({ key, item: w }) => (
            <col key={key} style={{ width: `${(w / shape.w) * 100}%` }} />
          ))}
        </colgroup>
      )}
      <tbody>
        {withContentKeys(displayRows, (row) => row.join('|')).map(
          ({ key: rowKey, item: row }, r) => (
            <tr
              key={rowKey || `empty-${table.headerRow}`}
              style={
                table.rowHeightsIn[r]
                  ? { height: `${(table.rowHeightsIn[r] / shape.h) * 100}%` }
                  : undefined
              }
            >
              {withContentKeys(row, (cell) => cell).map(({ key, item: cell }, _c) => {
                const header = table.headerRow && r === 0;
                const Tag = header ? 'th' : 'td';
                return (
                  <Tag
                    key={key}
                    className="border border-border px-2 py-1 text-start align-middle"
                    style={{
                      background: header
                        ? accent
                        : table.bandedRows && r % 2 === 0
                          ? '#eef2ff'
                          : '#ffffff',
                      color: header ? '#ffffff' : shape.color,
                      fontWeight: header ? 700 : 400,
                      fontSize: '0.85em',
                    }}
                  >
                    {cell}
                  </Tag>
                );
              })}
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

export interface SlideShapeViewProps {
  shape: SlideShape;
  deckWidthIn: number;
  deckHeightIn: number;
  /** Multiply point sizes by this to get CSS px at current canvas scale. */
  fontScale: number;
  accent: string;
  selected?: boolean | undefined;
  editing?: boolean | undefined;
  interactive?: boolean | undefined;
  style?: CSSProperties | undefined;
  onPointerDown?:
    | ((e: React.PointerEvent, shape: SlideShape, mode: 'move' | 'resize' | 'rotate') => void)
    | undefined;
  onDoubleClick?: ((shape: SlideShape) => void) | undefined;
  onTextChange?: ((shape: SlideShape, text: string) => void) | undefined;
  onShapePatch?: ((shape: SlideShape, patch: Partial<SlideShape>) => void) | undefined;
  onEditEnd?: (() => void) | undefined;
  highlightQuery?: string | undefined;
  spellcheck?: boolean | undefined;
  /** Follow hyperlink/action/zoom (present click, editor Ctrl+click, hover action). */
  onFollowLink?: ((shape: SlideShape) => void) | undefined;
}

/** Paragraph-formatted text: per-line list markers/levels, spacing,
 * indents, tab stops (slice 7, §2.4). */
export function ParagraphText({
  shape,
  fontScale,
  highlightQuery,
}: {
  shape: SlideShape;
  fontScale: number;
  highlightQuery?: string | undefined;
}) {
  const scale = autoFitScale(shape);
  const charWidthIn = (shape.fontSize * scale * 0.52) / 72;
  const lines = paragraphLines(shape);
  return (
    <div style={paragraphCss(shape) as CSSProperties}>
      {lines.map((line) => {
        const indentIn =
          shape.indentLeftIn +
          line.level * (shape.listType === 'none' ? 0.25 : shape.bulletIndentIn);
        const marker = line.marker;
        return (
          <div
            key={line.index}
            style={{
              ...(characterCss(shape) as CSSProperties),
              ...textAlignCss(shape),
              fontSize: shape.fontSize * fontScale * scale,
              lineHeight: lineSpacingCss(shape, fontScale * scale),
              marginLeft: `${indentIn}in`,
              marginRight: `${shape.indentRightIn}in`,
              textIndent: line.index === 0 ? `${shape.indentFirstLineIn}in` : undefined,
              paddingTop: line.index > 0 ? shape.spaceBeforePt * fontScale : undefined,
              paddingBottom:
                line.index < lines.length - 1 ? shape.spaceAfterPt * fontScale : undefined,
              minHeight: '1em',
            }}
          >
            {marker &&
              (shape.listType === 'bullet' && shape.bulletImageDataUrl ? (
                <img
                  src={shape.bulletImageDataUrl}
                  alt=""
                  style={{
                    display: 'inline-block',
                    height: `${shape.bulletSizePct / 100}em`,
                    marginRight: '0.35em',
                    verticalAlign: 'baseline',
                  }}
                />
              ) : (
                <span
                  style={{
                    color: shape.bulletColor || undefined,
                    fontSize: `${shape.bulletSizePct}%`,
                    marginRight: '0.35em',
                  }}
                >
                  {marker}
                </span>
              ))}
            {highlightQuery
              ? withContentKeys(
                  highlightSegments(
                    expandTabStops(line.text, shape.tabStops, charWidthIn),
                    highlightQuery,
                  ),
                  (segment) => `${segment.match}:${segment.text}`,
                ).map(({ key, item: segment }) =>
                  segment.match ? (
                    <mark key={key}>{segment.text}</mark>
                  ) : (
                    <span key={key}>{segment.text}</span>
                  ),
                )
              : expandTabStops(line.text, shape.tabStops, charWidthIn) || ' '}
          </div>
        );
      })}
    </div>
  );
}
