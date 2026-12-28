import type { CSSProperties } from 'react';
import { fillCss, galleryShape, shapeEffectCss, shapeTransform3d } from '@/lib/slide-drawing';
import {
  highlightSegments,
  paragraphRangeAt,
  smartCutSpacing,
  smartPasteSpacing,
  wordRangeAt,
} from '@/lib/slide-editing';
import { characterCss } from '@/lib/slide-font';
import {
  histogramBins,
  quartiles,
  SMARTART_PALETTE,
  slideIcon,
  smartArtNodes,
  waterfallSteps,
} from '@/lib/slide-illustrations';
import { evaluateSheetCells } from '@/lib/slide-insert';
import type { SlideShape } from '@/lib/slide-model';
import {
  autoFitHeightIn,
  autoFitScale,
  expandTabStops,
  lineSpacingCss,
  paragraphCss,
  paragraphLines,
  shiftListLevels,
  textAlignCss,
} from '@/lib/slide-paragraph';

const CLIP_PATHS: Record<string, string> = {
  triangle: 'polygon(50% 0%, 100% 100%, 0% 100%)',
  diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
  arrow: 'polygon(0% 25%, 65% 25%, 65% 0%, 100% 50%, 65% 100%, 65% 75%, 0% 75%)',
  star: 'polygon(50% 0%, 62% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 38% 35%)',
};

function ChartView({ shape }: { shape: SlideShape }) {
  const chart = shape.chart;
  if (!chart || chart.series.length === 0) return null;
  const type = chart.chartType;
  const palette = SMARTART_PALETTE;
  const first = chart.series[0].values;
  const label = shape.altText || 'Chart';
  if (type === 'pie' || type === 'doughnut' || type === 'sunburst') {
    const rings = type === 'sunburst' ? chart.series : [chart.series[0]];
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={label}>
        {rings.map((series, ring) => {
          const total = Math.max(
            1,
            series.values.reduce((a, b) => a + Math.abs(b), 0),
          );
          const outer = 46 - ring * 14;
          const inner = type === 'pie' ? 0 : Math.max(8, outer - 12);
          let angle = -Math.PI / 2;
          return series.values.map((value, i) => {
            const sweep = (Math.abs(value) / total) * Math.PI * 2;
            const a0 = angle;
            angle += sweep;
            const pt = (r: number, a: number) => `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
            const large = sweep > Math.PI ? 1 : 0;
            const d =
              inner === 0
                ? `M50 50 L${pt(outer, a0)} A${outer} ${outer} 0 ${large} 1 ${pt(outer, angle)} Z`
                : `M${pt(outer, a0)} A${outer} ${outer} 0 ${large} 1 ${pt(outer, angle)} L${pt(inner, angle)} A${inner} ${inner} 0 ${large} 0 ${pt(inner, a0)} Z`;
            return (
              <path
                // biome-ignore lint/suspicious/noArrayIndexKey: slices are positional
                key={`${ring}-${i}`}
                d={d}
                fill={palette[i % palette.length]}
              />
            );
          });
        })}
      </svg>
    );
  }
  const count = Math.max(chart.categories.length, ...chart.series.map((s) => s.values.length), 1);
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
    body = sorted.map((value, i) => {
      const w = (Math.max(0, value) / max) * 80;
      const h = 48 / Math.max(1, sorted.length);
      return (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: funnel stages positional
          key={i}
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
    body = steps.map((step, i) => {
      const slot = 90 / count;
      const top = 54 - (Math.max(step.start, step.end) / peak) * 48;
      const height = Math.max(1, (Math.abs(step.delta) / peak) * 48);
      return (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: waterfall steps positional
          key={i}
          x={7 + i * slot}
          y={top}
          width={slot * 0.65}
          height={height}
          fill={step.delta >= 0 ? '#16a34a' : '#dc2626'}
        />
      );
    });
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
        fill={chart.series[0].color}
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
    const xs = chart.series[0].values;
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
        ? (type === 'combo' ? [chart.series[0]] : chart.series).flatMap((series, si) =>
            series.values.map((value, i) => {
              const slot = 90 / count;
              const seriesCount = type === 'combo' ? 1 : chart.series.length;
              return (
                <rect
                  key={`${series.name}-${chart.categories[i] ?? series.name}`}
                  x={7 + i * slot + (si * slot * 0.7) / seriesCount}
                  y={y(value)}
                  width={(slot * 0.7) / seriesCount}
                  height={54 - y(value)}
                  fill={series.color}
                />
              );
            }),
          )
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

function IconView({ shape }: { shape: SlideShape }) {
  const found = slideIcon(shape.iconId);
  if (!found) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-full w-full"
      fill="none"
      stroke={shape.iconColor}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={shape.altText || found.title}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: built-in catalogue markup only
      dangerouslySetInnerHTML={{ __html: found.path }}
    />
  );
}

function SmartArtView({ shape, fontScale }: { shape: SlideShape; fontScale: number }) {
  const nodes = smartArtNodes(shape.smartArtLayout, shape.smartArtItems);
  return (
    <div className="relative h-full w-full" role="img" aria-label={shape.altText || 'SmartArt'}>
      {nodes.map((node, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: SmartArt nodes positional
          key={i}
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

function TableView({ shape, accent }: { shape: SlideShape; accent: string }) {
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
          {table.colWidthsIn.map((w, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional
            <col key={i} style={{ width: `${(w / shape.w) * 100}%` }} />
          ))}
        </colgroup>
      )}
      <tbody>
        {displayRows.map((row, r) => (
          <tr
            // biome-ignore lint/suspicious/noArrayIndexKey: table rows are positional
            key={`${r}-${row.join('|') || `empty-${table.headerRow}`}`}
            style={
              table.rowHeightsIn[r]
                ? { height: `${(table.rowHeightsIn[r] / shape.h) * 100}%` }
                : undefined
            }
          >
            {row.map((cell, c) => {
              const header = table.headerRow && r === 0;
              const Tag = header ? 'th' : 'td';
              return (
                <Tag
                  // biome-ignore lint/suspicious/noArrayIndexKey: table cells are positional
                  key={c}
                  className="border border-border px-2 py-1 text-left align-middle"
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
        ))}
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
  selected?: boolean;
  editing?: boolean;
  interactive?: boolean;
  style?: CSSProperties;
  onPointerDown?: (
    e: React.PointerEvent,
    shape: SlideShape,
    mode: 'move' | 'resize' | 'rotate',
  ) => void;
  onDoubleClick?: (shape: SlideShape) => void;
  onTextChange?: (shape: SlideShape, text: string) => void;
  onShapePatch?: (shape: SlideShape, patch: Partial<SlideShape>) => void;
  onEditEnd?: () => void;
  highlightQuery?: string;
  spellcheck?: boolean;
  /** Follow hyperlink/action/zoom (present click, editor Ctrl+click, hover action). */
  onFollowLink?: (shape: SlideShape) => void;
}

/** Paragraph-formatted text: per-line list markers/levels, spacing,
 * indents, tab stops (slice 7, §2.4). */
function ParagraphText({
  shape,
  fontScale,
  highlightQuery,
}: {
  shape: SlideShape;
  fontScale: number;
  highlightQuery?: string;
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
              ? highlightSegments(
                  expandTabStops(line.text, shape.tabStops, charWidthIn),
                  highlightQuery,
                ).map((segment, i) =>
                  segment.match ? (
                    // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
                    <mark key={i}>{segment.text}</mark>
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
                    <span key={i}>{segment.text}</span>
                  ),
                )
              : expandTabStops(line.text, shape.tabStops, charWidthIn) || ' '}
          </div>
        );
      })}
    </div>
  );
}

export function SlideShapeView(props: SlideShapeViewProps) {
  const { shape, fontScale, selected, editing, interactive } = props;
  if (shape.hidden && !interactive) return null;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const textStyle: CSSProperties = {
    ...(characterCss(shape) as CSSProperties),
    fontSize: shape.fontSize * fontScale,
    ...(textAlignCss(shape) as CSSProperties),
    lineHeight: lineSpacingCss(shape, fontScale),
  };
  const clipPath = galleryShape(shape.geometry)?.clip ?? CLIP_PATHS[shape.kind];
  const justify =
    shape.valign === 'middle' ? 'center' : shape.valign === 'bottom' ? 'flex-end' : 'flex-start';
  const content = (
    <>
      {shape.kind === 'image' && shape.picturePlaceholder && !shape.imageDataUrl && (
        <div className="flex h-full w-full items-center justify-center border-2 border-dashed border-gray-400 bg-gray-100 text-gray-500">
          <span style={{ fontSize: 16 * fontScale }}>▦ {shape.text || 'Click to add picture'}</span>
        </div>
      )}
      {shape.kind === 'image' && shape.imageDataUrl && (
        <div
          className="h-full w-full overflow-hidden"
          style={{
            borderRadius:
              shape.frameShape === 'oval' ? '50%' : shape.frameShape === 'rounded' ? '8%' : 0,
          }}
        >
          <img
            src={shape.imageDataUrl}
            alt={shape.altText}
            draggable={false}
            style={{
              width: `${100 / Math.max(0.1, 1 - (shape.cropLeftPct + shape.cropRightPct) / 100)}%`,
              height: `${100 / Math.max(0.1, 1 - (shape.cropTopPct + shape.cropBottomPct) / 100)}%`,
              maxWidth: 'none',
              objectFit: 'fill',
              transform: `translate(${-shape.cropLeftPct}%, ${-shape.cropTopPct}%)`,
              filter: `brightness(${1 + shape.imageBrightness / 100}) contrast(${1 + shape.imageContrast / 100})${shape.imageGrayscale ? ' grayscale(1)' : ''}`,
            }}
          />
        </div>
      )}
      {shape.kind === 'table' && <TableView shape={shape} accent={props.accent} />}
      {shape.kind === 'chart' && <ChartView shape={shape} />}
      {shape.kind === 'icon' && <IconView shape={shape} />}
      {shape.kind === 'smartart' && <SmartArtView shape={shape} fontScale={fontScale} />}
      {(shape.kind === 'video' || shape.kind === 'audio' || shape.kind === 'cameo') && (
        <div
          className="flex h-full w-full items-center justify-center overflow-hidden bg-black/85 text-white"
          style={{
            borderRadius:
              shape.kind === 'cameo'
                ? shape.cameoShape === 'oval' || shape.cameoShape === 'circle'
                  ? '50%'
                  : shape.cameoShape === 'rounded'
                    ? '8%'
                    : 0
                : 0,
            filter:
              shape.kind === 'cameo' && shape.cameoEffect === 'grayscale'
                ? 'grayscale(1)'
                : undefined,
          }}
        >
          {shape.kind === 'cameo' ? (
            <span style={{ fontSize: 16 * fontScale }}>◉ {shape.text || 'Camera'}</span>
          ) : !shape.mediaSource ? (
            <span style={{ fontSize: 16 * fontScale }}>
              {shape.kind === 'audio' ? '♪' : '▶'} {shape.name || shape.kind}
            </span>
          ) : /youtube-nocookie\.com\/embed|player\.vimeo\.com/.test(shape.mediaSource) ? (
            <iframe
              src={shape.mediaSource}
              title={shape.altText || shape.name || 'Video'}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : shape.kind === 'audio' ? (
            // biome-ignore lint/a11y/useMediaCaption: captions track added when VTT present
            <audio
              src={shape.mediaSource}
              controls
              loop={shape.mediaLoop}
              muted={shape.mediaMuted}
              autoPlay={shape.mediaStart === 'automatically'}
              className="w-full"
              aria-label={shape.altText || shape.name}
            >
              {shape.mediaCaptionsShown && shape.mediaCaptionsVtt && (
                <track
                  kind="captions"
                  label={shape.mediaCaptionLabel}
                  src={`data:text/vtt;charset=utf-8,${encodeURIComponent(shape.mediaCaptionsVtt)}`}
                  default
                />
              )}
            </audio>
          ) : (
            // biome-ignore lint/a11y/useMediaCaption: captions track added when VTT present
            <video
              src={shape.mediaSource}
              poster={shape.mediaPosterDataUrl}
              controls
              loop={shape.mediaLoop}
              muted={shape.mediaMuted}
              autoPlay={shape.mediaStart === 'automatically'}
              className="h-full w-full object-contain"
              aria-label={shape.altText || shape.name}
            >
              {shape.mediaCaptionsShown && shape.mediaCaptionsVtt && (
                <track
                  kind="captions"
                  label={shape.mediaCaptionLabel}
                  src={`data:text/vtt;charset=utf-8,${encodeURIComponent(shape.mediaCaptionsVtt)}`}
                  default
                />
              )}
            </video>
          )}
        </div>
      )}
      {shape.kind === 'ink' && shape.inkPoints.length > 0 && (
        <svg
          className="absolute inset-0 h-full w-full overflow-visible"
          viewBox={`${shape.x} ${shape.y} ${Math.max(shape.w, 0.05)} ${Math.max(shape.h, 0.05)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {shape.inkPoints.slice(1).map((pt, i) => {
            const prev = shape.inkPoints[i];
            const widthPt =
              shape.inkTool === 'highlighter'
                ? shape.inkWidthPt
                : Math.max(0.25, shape.inkWidthPt * (0.4 + pt.pressure * 1.2));
            return (
              <line
                // biome-ignore lint/suspicious/noArrayIndexKey: stroke segments are positional
                key={i}
                x1={prev.x}
                y1={prev.y}
                x2={pt.x}
                y2={pt.y}
                stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
                strokeWidth={widthPt / 72}
                strokeLinecap="round"
                strokeDasharray={
                  shape.dash === 'dash'
                    ? '0.08 0.05'
                    : shape.dash === 'dot'
                      ? '0.01 0.05'
                      : undefined
                }
              />
            );
          })}
          {shape.inkClosed && shape.inkPoints.length > 2 && (
            <line
              x1={shape.inkPoints[shape.inkPoints.length - 1].x}
              y1={shape.inkPoints[shape.inkPoints.length - 1].y}
              x2={shape.inkPoints[0].x}
              y2={shape.inkPoints[0].y}
              stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              strokeWidth={shape.inkWidthPt / 72}
              strokeLinecap="round"
            />
          )}
        </svg>
      )}
      {editing && interactive ? (
        <textarea
          className="h-full w-full resize-none bg-transparent outline-none"
          style={textStyle}
          value={shape.text}
          spellCheck={props.spellcheck ?? true}
          // biome-ignore lint/a11y/noAutofocus: entering text edit focuses the editor
          autoFocus
          onChange={(e) => props.onTextChange?.(shape, e.target.value)}
          onBlur={props.onEditEnd}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            // Double-click selects the word (slice 9, §2.6).
            const range = wordRangeAt(shape.text, e.currentTarget.selectionStart ?? 0);
            e.currentTarget.setSelectionRange(range.start, range.end);
          }}
          onClick={(e) => {
            // Triple-click selects the paragraph.
            if (e.detail !== 3) return;
            const range = paragraphRangeAt(shape.text, e.currentTarget.selectionStart ?? 0);
            e.currentTarget.setSelectionRange(range.start, range.end);
          }}
          onDragStart={(e) => {
            const el = e.currentTarget;
            const selectedText = shape.text.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
            if (!selectedText) return;
            e.dataTransfer.setData('text/plain', selectedText);
            e.dataTransfer.setData(
              'application/x-dockflow-slide-text',
              JSON.stringify({
                shapeId: shape.id,
                start: el.selectionStart ?? 0,
                end: el.selectionEnd ?? 0,
              }),
            );
            e.dataTransfer.effectAllowed = 'copyMove';
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            // Drag text move/copy with smart spacing (slice 9, §2.6).
            const dropped = e.dataTransfer.getData('text/plain');
            if (!dropped) return;
            e.preventDefault();
            const el = e.currentTarget;
            const caret = el.selectionStart ?? shape.text.length;
            const before = shape.text.slice(0, caret);
            const after = shape.text.slice(el.selectionEnd ?? caret);
            let source: { shapeId: string; start: number; end: number } | null = null;
            try {
              source = JSON.parse(
                e.dataTransfer.getData('application/x-dockflow-slide-text') || 'null',
              );
            } catch {
              source = null;
            }
            if (source && source.shapeId === shape.id && !e.ctrlKey && !e.metaKey) {
              // Move within the shape: cut (smart spacing) then insert.
              if (caret >= source.start && caret <= source.end) return;
              const cut = smartCutSpacing(
                shape.text.slice(0, source.start),
                shape.text.slice(source.end),
              );
              const insertAt = caret > source.end ? caret - (source.end - source.start) : caret;
              props.onTextChange?.(
                shape,
                smartPasteSpacing(cut.slice(0, insertAt), dropped, cut.slice(insertAt)),
              );
            } else {
              props.onTextChange?.(shape, smartPasteSpacing(before, dropped, after));
            }
          }}
          onKeyDown={(e) => {
            // Tab / Shift+Tab promote/demote the caret line in a list
            // (placeholders and text boxes alike); plain Tab inserts a
            // tab stop character when there is no list.
            if (e.key !== 'Tab' || shape.listType === 'none') return;
            e.preventDefault();
            const caret = e.currentTarget.selectionStart ?? 0;
            const lineIndex = shape.text.slice(0, caret).split('\n').length - 1;
            props.onShapePatch?.(shape, {
              listLevels: shiftListLevels(shape, [lineIndex], e.shiftKey ? -1 : 1),
            });
          }}
        />
      ) : shape.text &&
        shape.kind !== 'table' &&
        shape.kind !== 'chart' &&
        shape.kind !== 'ink' &&
        shape.kind !== 'icon' &&
        shape.kind !== 'smartart' ? (
        <div
          className="flex h-full w-full flex-col overflow-hidden whitespace-pre-wrap"
          style={{ justifyContent: justify }}
        >
          <ParagraphText
            shape={shape}
            fontScale={fontScale}
            highlightQuery={props.highlightQuery}
          />
        </div>
      ) : null}
      {shape.kind === 'line' && (
        <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <marker
              id={`arrow-end-${shape.id}`}
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path
                d="M0 0 L7 3 L0 6 Z"
                fill={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              />
            </marker>
            <marker
              id={`arrow-start-${shape.id}`}
              markerWidth="8"
              markerHeight="8"
              refX="1"
              refY="3"
              orient="auto"
            >
              <path
                d="M7 0 L0 3 L7 6 Z"
                fill={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              />
            </marker>
          </defs>
          <line
            x1="0"
            y1="50%"
            x2="100%"
            y2="50%"
            stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
            strokeWidth={shape.lineWidth}
            strokeDasharray={
              shape.dash === 'solid'
                ? undefined
                : shape.dash === 'dot' || shape.dash === 'roundDot'
                  ? '0.1 4'
                  : shape.dash === 'dashDot'
                    ? '8 3 1 3'
                    : '10 4'
            }
            strokeLinecap={shape.lineCap === 'flat' ? 'butt' : shape.lineCap}
            markerStart={shape.arrowStart !== 'none' ? `url(#arrow-start-${shape.id})` : undefined}
            markerEnd={shape.arrowEnd !== 'none' ? `url(#arrow-end-${shape.id})` : undefined}
          />
        </svg>
      )}
      {selected && interactive && !shape.locked && (
        <>
          <div
            className="absolute -top-7 left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab rounded-full border-2 border-[var(--ring)] bg-background"
            role="slider"
            tabIndex={0}
            aria-label="Rotate shape"
            aria-valuenow={Math.round(shape.rotation)}
            onPointerDown={(e) => props.onPointerDown?.(e, shape, 'rotate')}
          />
          <div
            className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-[var(--ring)]"
            onPointerDown={(e) => props.onPointerDown?.(e, shape, 'resize')}
          />
        </>
      )}
    </>
  );
  const style: CSSProperties = {
    left: pct(shape.x, props.deckWidthIn),
    top: pct(shape.y, props.deckHeightIn),
    width: pct(shape.w, props.deckWidthIn),
    height: pct(autoFitHeightIn(shape), props.deckHeightIn),
    transform: `rotate(${shape.rotation}deg) scale(${shape.flipH ? -1 : 1}, ${shape.flipV ? -1 : 1})${shapeTransform3d(shape)}`,
    ...(shape.kind === 'image' ||
    shape.kind === 'text' ||
    shape.kind === 'table' ||
    shape.kind === 'chart' ||
    shape.kind === 'icon' ||
    shape.kind === 'smartart' ||
    shape.kind === 'line'
      ? { background: 'transparent' }
      : fillCss(shape)),
    border:
      shape.lineColor !== 'transparent' && shape.kind !== 'line' && !clipPath
        ? `${shape.lineWidth}px ${shape.dash === 'dot' || shape.dash === 'roundDot' ? 'dotted' : shape.dash === 'solid' ? 'solid' : 'dashed'} ${shape.lineColor}`
        : undefined,
    borderRadius:
      shape.kind === 'ellipse' ||
      shape.geometry === 'ellipse' ||
      shape.geometry === 'flowChartConnector'
        ? '50%'
        : shape.geometry.includes('round') ||
            shape.geometry === 'flowChartTerminator' ||
            shape.geometry === 'can' ||
            shape.geometry === 'cloud' ||
            shape.geometry === 'cloudCallout' ||
            shape.geometry === 'wedgeEllipseCallout'
          ? '18% / 28%'
          : undefined,
    clipPath,
    ...(shapeEffectCss(shape) as CSSProperties),
    opacity: shape.hidden ? 0.35 : shape.opacity,
    outline: selected ? '2px solid var(--ring)' : undefined,
    cursor: interactive
      ? shape.locked
        ? 'not-allowed'
        : 'move'
      : shape.hyperlink || shape.linkKind !== 'none'
        ? 'pointer'
        : undefined,
    ...props.style,
  };
  const hasLink = Boolean(shape.hyperlink) || shape.linkKind !== 'none';
  return (
    <div
      className="absolute"
      style={style}
      role="img"
      aria-label={shape.screenTip || shape.altText || shape.name || shape.kind}
      data-screen-tip={shape.screenTip || undefined}
      onPointerDown={interactive ? (e) => props.onPointerDown?.(e, shape, 'move') : undefined}
      onDoubleClick={interactive ? () => props.onDoubleClick?.(shape) : undefined}
      onClick={(e) => {
        // Present mode: click follows. Editor: Ctrl/Cmd+click follows.
        if (!hasLink) return;
        if (!interactive || e.ctrlKey || e.metaKey) {
          e.stopPropagation();
          props.onFollowLink?.(shape);
        }
      }}
      onKeyDown={(e) => {
        if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          props.onFollowLink?.(shape);
        }
      }}
      tabIndex={hasLink && !interactive ? 0 : undefined}
      onMouseEnter={() => {
        if (shape.actionOn === 'hover' && shape.actionKind !== 'none') props.onFollowLink?.(shape);
      }}
    >
      {content}
    </div>
  );
}
        {rings.flatMap((series, ring) => {
        ? (type === 'combo' ? [chart.series[0]] : chart.series).flatMap((series, si) => {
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
            ));
            key={r}
        shape.kind !== 'smartart' &&
        shape.kind !== 'video' &&
        shape.kind !== 'audio' &&
        shape.kind !== 'cameo' ? (
    shape.kind === 'video' ||
    shape.kind === 'audio' ||
    shape.kind === 'cameo' ||
    shape.kind === 'ink' ||
  if (!interactive && shape.hyperlink && !props.onFollowLink) {
      <a
        href={shape.hyperlink}
        target="_blank"
        rel="noreferrer"
        className="absolute block"
        style={style}
        aria-label={shape.screenTip || shape.altText || shape.text || shape.name}
        data-screen-tip={shape.screenTip || undefined}
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          if (shape.actionOn === 'hover' && shape.actionKind !== 'none')
            props.onFollowLink?.(shape);
        }}
      >
        {content}
      </a>
                  className="border border-gray-300 px-2 py-1 text-left align-middle"
  const values = chart.series.flatMap((s) => s.values);
  const max = Math.max(1, ...values);
  const palette = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#9333ea', '#0891b2'];
  if (chart.chartType === 'pie') {
    const data = chart.series[0].values;
      data.reduce((a, b) => a + Math.abs(b), 0),
    let angle = -Math.PI / 2;
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full"
        role="img"
        aria-label={shape.altText || 'Chart'}
        {data.map((value, i) => {
          const sweep = (Math.abs(value) / total) * Math.PI * 2;
          const x1 = 50 + 46 * Math.cos(angle);
          const y1 = 50 + 46 * Math.sin(angle);
          angle += sweep;
          const x2 = 50 + 46 * Math.cos(angle);
          const y2 = 50 + 46 * Math.sin(angle);
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: pie slices are positional
              key={i}
              d={`M50 50 L${x1} ${y1} A46 46 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`}
              fill={palette[i % palette.length]}
      viewBox="0 0 100 62"
      aria-label={shape.altText || 'Chart'}
      {chart.chartType === 'bar'
        ? chart.series.flatMap((series, si) =>
              const barW = (slot * 0.7) / chart.series.length;
              const h = (Math.max(0, value) / max) * 48;
                  key={`${series.name}-${chart.categories[i] ?? i}`}
                  x={7 + i * slot + si * barW}
                  y={54 - h}
                  width={barW}
                  height={h}
        : chart.series.map((series) => (
            <polyline
              key={series.name}
              fill="none"
              stroke={series.color}
              strokeWidth="1.6"
              points={series.values
                .map(
                  (value, i) =>
                    `${8 + (i * 88) / Math.max(1, count - 1)},${54 - (Math.max(0, value) / max) * 48}`,
                .join(' ')}
      {chart.categories.map((label, i) => (
        <text
          key={label}
          x={8 + (i * 88) / Math.max(1, count - 1)}
          y="60"
          fontSize="4"
          textAnchor="middle"
          fill="#6b7280"
          {label}
      ) : shape.text && shape.kind !== 'table' && shape.kind !== 'chart' ? (
      : shape.hyperlink
  if (!interactive && shape.hyperlink) {
        aria-label={shape.altText || shape.text || shape.name}
      aria-label={shape.altText || shape.name || shape.kind}
            whiteSpace: 'pre-line',
            key={row.join('|') || `empty-${table.headerRow}`}
