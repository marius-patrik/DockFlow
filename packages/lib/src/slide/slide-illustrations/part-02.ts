/** Part 2 of 2 — split from ../slide-illustrations.ts; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SLIDE_FONT_SIZE } from '@dockflow/lib/slide/slide-font';
import { foldText } from '@dockflow/lib/slide/slide-illustrations/fold-text';
import {
  type ChartTypeId,
  type ChartTypeInfo,
  ICON_CATEGORIES,
  SLIDE_ICONS,
  SMARTART_LAYOUTS,
  SMARTART_PALETTE,
} from '@dockflow/lib/slide/slide-illustrations/part-01';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@dockflow/lib/slide/slide-model';

export const CHART_TYPES: ChartTypeInfo[] = [
  {
    id: 'column',
    title: 'Column',
    renders: true,
    pptxType: 'bar',
    note: 'Vertical columns; pptxgenjs bar with barDir col.',
  },
  { id: 'bar', title: 'Bar', renders: true, pptxType: 'bar', note: 'Horizontal bars.' },
  { id: 'line', title: 'Line', renders: true, pptxType: 'line', note: '' },
  { id: 'area', title: 'Area', renders: true, pptxType: 'area', note: '' },
  { id: 'pie', title: 'Pie', renders: true, pptxType: 'pie', note: '' },
  { id: 'doughnut', title: 'Doughnut', renders: true, pptxType: 'doughnut', note: '' },
  {
    id: 'scatter',
    title: 'Scatter',
    renders: true,
    pptxType: 'scatter',
    note: 'First series is X, rest are Y.',
  },
  { id: 'radar', title: 'Radar', renders: true, pptxType: 'radar', note: '' },
  {
    id: 'waterfall',
    title: 'Waterfall',
    renders: true,
    pptxType: 'bar',
    note: 'Exports as column with computed offsets stated.',
  },
  {
    id: 'funnel',
    title: 'Funnel',
    renders: true,
    pptxType: 'bar',
    note: 'Exports as bar; funnel is a PowerPoint 2016+ type.',
  },
  {
    id: 'histogram',
    title: 'Histogram',
    renders: true,
    pptxType: 'bar',
    note: 'Bins computed from values; exports binned columns.',
  },
  {
    id: 'treemap',
    title: 'Treemap',
    renders: true,
    pptxType: 'bar',
    note: 'Canvas treemap; exports as bar (no pptxgenjs treemap).',
  },
  {
    id: 'sunburst',
    title: 'Sunburst',
    renders: true,
    pptxType: 'doughnut',
    note: 'Canvas rings; exports as doughnut.',
  },
  {
    id: 'stock',
    title: 'Stock',
    renders: false,
    pptxType: 'line',
    note: 'OHLC model is §15; gallery entry exports line.',
  },
  {
    id: 'surface',
    title: 'Surface',
    renders: false,
    pptxType: 'area',
    note: '3-D surface is §15; exports area.',
  },
  {
    id: 'map',
    title: 'Map',
    renders: false,
    pptxType: 'bar',
    note: 'Needs geo data provider decision; exports bar.',
  },
  {
    id: 'boxWhisker',
    title: 'Box & Whisker',
    renders: true,
    pptxType: 'bar',
    note: 'Quartiles computed; exports bar summary.',
  },
  {
    id: 'combo',
    title: 'Combo',
    renders: true,
    pptxType: 'bar',
    note: 'First series columns, rest lines on canvas.',
  },
];

export function chartTypeInfo(id: ChartTypeId): ChartTypeInfo {
  return (CHART_TYPES.find((c) => c.id === id) ?? CHART_TYPES[0])!;
}

export function makeGalleryChartShape(type: ChartTypeId, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'chart',
    name: `${chartTypeInfo(type).title} chart`,
    text: chartTypeInfo(type).title,
    x: deck.widthIn / 2 - 3,
    y: deck.heightIn / 2 - 1.9,
    w: 6,
    h: 3.8,
    fill: 'transparent',
    lineColor: 'transparent',
    chart: {
      chartType: type,
      categories: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [
        { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5], color: '#2563eb' },
        { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8], color: '#16a34a' },
      ],
    },
  });
}

/** Chart data as an editable grid (embedded-sheet surface):
 * header row = series names, first column = categories. */
export function chartToGrid(chart: NonNullable<SlideShape['chart']>): string[][] {
  const rows: string[][] = [['', ...chart.series.map((s) => s.name)]];
  const count = Math.max(chart.categories.length, ...chart.series.map((s) => s.values.length), 0);
  for (let i = 0; i < count; i++) {
    rows.push([
      chart.categories[i] ?? `Item ${i + 1}`,
      ...chart.series.map((s) => String(s.values[i] ?? 0)),
    ]);
  }
  return rows;
}

export function gridToChart(
  grid: string[][],
  previous: NonNullable<SlideShape['chart']>,
): NonNullable<SlideShape['chart']> {
  const header = grid[0] ?? [];
  const seriesCount = Math.max(1, header.length - 1);
  const body = grid.slice(1).filter((row) => row.some((cell) => cell.trim() !== ''));
  return {
    chartType: previous.chartType,
    categories: body.map((row, i) => row[0]?.trim() || `Item ${i + 1}`),
    series: Array.from({ length: seriesCount }, (_, si) => ({
      name: header[si + 1]?.trim() || `Series ${si + 1}`,
      values: body.map((row) => {
        const parsed = Number(String(row[si + 1] ?? '').replace(',', '.'));
        return Number.isFinite(parsed) ? parsed : 0;
      }),
      color:
        previous.series[si]?.color ?? SMARTART_PALETTE[si % SMARTART_PALETTE.length] ?? '#2563eb',
    })),
  };
}

export function histogramBins(
  values: number[],
  binCount = 5,
): Array<{ label: string; count: number }> {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = Math.max(1e-9, (max - min) / binCount);
  const bins = Array.from({ length: binCount }, (_, i) => ({
    label: `${(min + i * width).toFixed(1)}–${(min + (i + 1) * width).toFixed(1)}`,
    count: 0,
  }));
  for (const value of values) {
    const idx = Math.min(binCount - 1, Math.floor((value - min) / width));
    bins[idx]!.count += 1;
  }
  return bins;
}

export function waterfallSteps(
  values: number[],
): Array<{ start: number; delta: number; end: number }> {
  let running = 0;
  return values.map((delta) => {
    const start = running;
    running += delta;
    return { start, delta, end: running };
  });
}

export function quartiles(values: number[]): {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
} {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return { min: 0, q1: 0, median: 0, q3: 0, max: 0 };
  const at = (frac: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(frac * sorted.length))];
  return {
    min: sorted[0] ?? 0,
    q1: at(0.25) ?? 0,
    median: at(0.5) ?? 0,
    q3: at(0.75) ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
  };
}

// ----------------------------------------------------------------- links

export type LinkKind = SlideShape['linkKind'];

export interface LinkVerdict {
  ok: boolean;
  /** External href when the link leaves the deck. */
  href: string;
  reason: string;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliseLink(kind: LinkKind, target: string): LinkVerdict {
  const value = target.trim();
  switch (kind) {
    case 'none':
      return { ok: false, href: '', reason: 'No link set.' };
    case 'web': {
      if (!value) return { ok: false, href: '', reason: 'Enter a web address.' };
      const href = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
      if (!/^https?:\/\//i.test(href))
        return { ok: false, href: '', reason: 'Only http(s) web links are followed.' };
      try {
        new URL(href);
      } catch (error) {
        ignoreCaughtError(
          'validate slide link url',
          error,
          'an unparseable address is reported to the user as the link verdict',
        );
        return { ok: false, href: '', reason: 'That web address does not parse.' };
      }
      return { ok: true, href, reason: '' };
    }
    case 'email': {
      const address = value.replace(/^mailto:/i, '');
      return EMAIL_RE.test(address)
        ? { ok: true, href: `mailto:${address}`, reason: '' }
        : { ok: false, href: '', reason: 'Enter a valid email address.' };
    }
    case 'file':
      return value
        ? {
            ok: true,
            href: '',
            reason: 'File links open through the host file route, never silently.',
          }
        : { ok: false, href: '', reason: 'Enter a file path.' };
    case 'newDocument':
      return value
        ? { ok: true, href: '', reason: 'Creates a new presentation with this name on follow.' }
        : { ok: false, href: '', reason: 'Enter a document name.' };
    case 'zoomSummary':
      return { ok: true, href: '', reason: '' };
    default:
      return value
        ? { ok: true, href: '', reason: '' }
        : { ok: false, href: '', reason: 'Choose a target in this presentation.' };
  }
}

export type LinkResolution =
  | { action: 'url'; href: string }
  | { action: 'slide'; slideIndex: number; returnTo?: number }
  | { action: 'customShow'; name: string; slideIndexes: number[] }
  | { action: 'file'; path: string }
  | { action: 'newDocument'; name: string }
  | { action: 'none'; reason: string };

export function resolveLink(deck: SlideDeck, shape: SlideShape, fromIndex = 0): LinkResolution {
  const kind = shape.linkKind;
  const target = shape.linkTarget.trim();
  if (kind === 'none' && shape.hyperlink) {
    const verdict = normaliseLink('web', shape.hyperlink);
    return verdict.ok
      ? { action: 'url', href: verdict.href }
      : { action: 'none', reason: verdict.reason };
  }
  const verdict = normaliseLink(kind, target);
  if (!verdict.ok) return { action: 'none', reason: verdict.reason };
  switch (kind) {
    case 'web':
    case 'email':
      return { action: 'url', href: verdict.href };
    case 'file':
      return { action: 'file', path: target };
    case 'newDocument':
      return { action: 'newDocument', name: target };
    case 'slide':
    case 'zoomSlide': {
      const idx = deck.slides.findIndex((s) => s.id === target);
      return idx >= 0
        ? {
            action: 'slide',
            slideIndex: idx,
            ...(kind === 'zoomSlide' ? { returnTo: fromIndex } : {}),
          }
        : { action: 'none', reason: 'Target slide no longer exists.' };
    }
    case 'bookmark': {
      const idx = deck.slides.findIndex((s) => foldText(s.bookmark) === foldText(target) && target);
      return idx >= 0
        ? { action: 'slide', slideIndex: idx }
        : { action: 'none', reason: `No slide bookmarked “${target}”.` };
    }
    case 'customShow': {
      const show = deck.customShows.find((c) => foldText(c.name) === foldText(target));
      if (!show) return { action: 'none', reason: `No custom show named “${target}”.` };
      const indexes = show.slideIds
        .map((id) => deck.slides.findIndex((s) => s.id === id))
        .filter((i) => i >= 0);
      return indexes.length
        ? { action: 'customShow', name: show.name, slideIndexes: indexes }
        : { action: 'none', reason: 'Custom show has no existing slides.' };
    }
    case 'zoomSection': {
      const idx = deck.slides.findIndex((s) => foldText(s.section) === foldText(target) && target);
      return idx >= 0
        ? { action: 'slide', slideIndex: idx, returnTo: fromIndex }
        : { action: 'none', reason: `No section named “${target}”.` };
    }
    case 'zoomSummary': {
      const sections = [...new Set(deck.slides.map((s) => s.section).filter(Boolean))];
      const indexes = sections
        .map((name) => deck.slides.findIndex((s) => s.section === name))
        .filter((i) => i >= 0);
      return indexes.length
        ? { action: 'customShow', name: 'Summary Zoom', slideIndexes: indexes }
        : { action: 'none', reason: 'Name slide sections first (Slide section field).' };
    }
    default:
      return { action: 'none', reason: 'No link set.' };
  }
}

export interface ActionVerdict {
  recorded: boolean;
  /** Dockflow never executes programs/macros/OLE from a deck. */
  executed: false;
  reason: string;
}

export function actionVerdict(shape: SlideShape): ActionVerdict {
  if (shape.actionKind === 'none' || shape.actionOn === 'none') {
    return { recorded: false, executed: false, reason: 'No action setting.' };
  }
  if (shape.actionKind === 'hyperlink') {
    return { recorded: true, executed: false, reason: 'Follows the shape hyperlink.' };
  }
  if (shape.actionKind === 'playSound') {
    return {
      recorded: true,
      executed: false,
      reason: 'Sound action recorded; playback is §3.6 media.',
    };
  }
  return {
    recorded: true,
    executed: false,
    reason:
      'Recorded for round-trip; Dockflow never runs programs, macros or OLE actions from a deck.',
  };
}

export function deckBookmarks(deck: SlideDeck): Array<{ name: string; slideIndex: number }> {
  return deck.slides
    .map((slide, slideIndex) => ({ name: slide.bookmark, slideIndex }))
    .filter((entry) => entry.name.trim() !== '');
}

export function deckSections(deck: SlideDeck): string[] {
  return [...new Set(deck.slides.map((s) => s.section).filter(Boolean))];
}

export function makeZoomShape(
  kind: 'zoomSlide' | 'zoomSection' | 'zoomSummary',
  target: string,
  label: string,
  deck: SlideDeck,
): SlideShape {
  return makeSlideShape({
    kind: 'rect',
    geometry: 'roundRect',
    name: `Zoom: ${label}`,
    text: label,
    fontSize: SLIDE_FONT_SIZE.body,
    bold: true,
    color: '#ffffff',
    fill: deck.theme.accent,
    align: 'center',
    valign: 'middle',
    linkKind: kind,
    linkTarget: target,
    screenTip: `Zoom to ${label}`,
    x: deck.widthIn / 2 - 1.25,
    y: deck.heightIn / 2 - 0.45,
    w: 2.5,
    h: 0.9,
  });
}

export function illustrationsCatalogue() {
  return {
    icons: SLIDE_ICONS.map(({ id, title, category, keywords }) => ({
      id,
      title,
      category,
      keywords,
    })),
    iconCategories: ICON_CATEGORIES,
    smartArt: SMARTART_LAYOUTS,
    chartTypes: CHART_TYPES,
    models3d: {
      status: 'status-only',
      note: '3D Models from device/online is §17; no decoder added in this slice.',
    },
  };
}
