import type { SlideShape } from '../slide-model';
import type { ChartTypeInfo } from './part-01';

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

export type LinkKind = SlideShape['linkKind'];

export interface LinkVerdict {
  ok: boolean;
  /** External href when the link leaves the deck. */
  href: string;
  reason: string;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type LinkResolution =
  | { action: 'url'; href: string }
  | { action: 'slide'; slideIndex: number; returnTo?: number }
  | { action: 'customShow'; name: string; slideIndexes: number[] }
  | { action: 'file'; path: string }
  | { action: 'newDocument'; name: string }
  | { action: 'none'; reason: string };

export interface ActionVerdict {
  recorded: boolean;
  /** Dockflow never executes programs/macros/OLE from a deck. */
  executed: false;
  reason: string;
}
