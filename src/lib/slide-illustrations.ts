import { makeSlideShape, type SlideDeck, type SlideShape } from './slide-model';

/** Illustrations + Links (slice 12, §3.2/§3.3): icon library,
 * SmartArt gallery + layout geometry, chart gallery + data maths,
 * hyperlink/action/zoom resolution. Pure, shared by panel, server
 * procedures and smoke tests. No new dependencies. */

export function foldText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

// ---------------------------------------------------------------- icons

export type IconCategory = 'business' | 'people' | 'technology' | 'nature' | 'objects' | 'arrows';

export interface SlideIcon {
  id: string;
  title: string;
  category: IconCategory;
  keywords: string;
  /** SVG inner markup, 24×24 viewBox, stroke=currentColor. */
  path: string;
}

const icon = (
  id: string,
  title: string,
  category: IconCategory,
  keywords: string,
  path: string,
): SlideIcon => ({ id, title, category, keywords, path });

export const ICON_CATEGORIES: Array<{ id: IconCategory; label: string }> = [
  { id: 'business', label: 'Business' },
  { id: 'people', label: 'People' },
  { id: 'technology', label: 'Technology' },
  { id: 'nature', label: 'Nature' },
  { id: 'objects', label: 'Objects' },
  { id: 'arrows', label: 'Arrows' },
];

export const SLIDE_ICONS: SlideIcon[] = [
  icon(
    'chart',
    'Chart',
    'business',
    'growth graph bars finance data',
    '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  ),
  icon(
    'target',
    'Target',
    'business',
    'goal aim bullseye',
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  ),
  icon(
    'briefcase',
    'Briefcase',
    'business',
    'work job office',
    '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 6 0v2M3 13h18"/>',
  ),
  icon(
    'money',
    'Money',
    'business',
    'cash dollar finance budget',
    '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
  ),
  icon(
    'calendar',
    'Calendar',
    'business',
    'date schedule plan',
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  ),
  icon(
    'checklist',
    'Checklist',
    'business',
    'tasks todo list done',
    '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  ),
  icon(
    'person',
    'Person',
    'people',
    'user human profile',
    '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
  ),
  icon(
    'team',
    'Team',
    'people',
    'group people users crowd',
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.7c2.6.3 4.5 2 4.5 5.3"/>',
  ),
  icon(
    'chat',
    'Chat',
    'people',
    'message talk comment discussion',
    '<path d="M21 12a8 8 0 0 1-8 8H4l-1 1V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z"/><path d="M8 11h8M8 15h5"/>',
  ),
  icon(
    'handshake',
    'Handshake',
    'people',
    'deal agreement partner',
    '<path d="m8 12 3 3a2 2 0 0 0 3 0l2-2"/><path d="M2 12l4-5 5 3 2-2 3 2 4-3 2 5-4 4"/>',
  ),
  icon(
    'idea',
    'Idea',
    'people',
    'lightbulb innovation think',
    '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 1 4 10.5c-.7.6-1 1.2-1 2.5H9c0-1.3-.3-1.9-1-2.5A6 6 0 0 1 12 3Z"/>',
  ),
  icon(
    'laptop',
    'Laptop',
    'technology',
    'computer notebook pc',
    '<rect x="5" y="4" width="14" height="12" rx="1"/><path d="M2 20h20l-2-4H4Z"/>',
  ),
  icon(
    'phone',
    'Phone',
    'technology',
    'mobile smartphone call',
    '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  ),
  icon(
    'cloud',
    'Cloud',
    'technology',
    'upload storage online',
    '<path d="M6 19a4 4 0 0 1-.5-8A6 6 0 0 1 17.3 9 4.5 4.5 0 0 1 18 19Z"/>',
  ),
  icon(
    'database',
    'Database',
    'technology',
    'data storage server sql',
    '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  ),
  icon(
    'shield',
    'Shield',
    'technology',
    'security protect safe privacy',
    '<path d="M12 3l8 3v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
  ),
  icon(
    'gear',
    'Gear',
    'technology',
    'settings cog configure',
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  ),
  icon(
    'leaf',
    'Leaf',
    'nature',
    'eco green plant environment',
    '<path d="M5 19C5 10 12 4 20 4c0 8-6 15-15 15Z"/><path d="M5 19c3-6 7-9 11-11"/>',
  ),
  icon(
    'sun',
    'Sun',
    'nature',
    'weather bright day solar',
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  ),
  icon(
    'globe',
    'Globe',
    'nature',
    'world earth international planet',
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/>',
  ),
  icon(
    'mountain',
    'Mountain',
    'nature',
    'peak landscape outdoors',
    '<path d="m3 20 6-11 4 6 3-4 5 9Z"/><circle cx="18" cy="5" r="2"/>',
  ),
  icon(
    'drop',
    'Water drop',
    'nature',
    'water liquid rain',
    '<path d="M12 3c3.5 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.5 6-11Z"/>',
  ),
  icon(
    'key',
    'Key',
    'objects',
    'access unlock password',
    '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 9-9M17 5l3 3M14 8l2.5 2.5"/>',
  ),
  icon(
    'book',
    'Book',
    'objects',
    'read education learn',
    '<path d="M4 3h13a3 3 0 0 1 3 3v15H7a3 3 0 0 1-3-3Z"/><path d="M4 18a3 3 0 0 1 3-3h13"/>',
  ),
  icon(
    'rocket',
    'Rocket',
    'objects',
    'launch startup space fast',
    '<path d="M12 15c5-4 7-9 7-13-4 0-9 2-13 7l-2 6 6-2Z"/><circle cx="14" cy="10" r="2"/><path d="M5 15c-1.5.5-2.5 2-3 5 3-.5 4.5-1.5 5-3"/>',
  ),
  icon(
    'trophy',
    'Trophy',
    'objects',
    'award win prize success',
    '<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 5H4a3 3 0 0 0 3 5M17 5h3a3 3 0 0 1-3 5M12 14v4M8 21h8M10 18h4v3h-4Z"/>',
  ),
  icon(
    'clock',
    'Clock',
    'objects',
    'time schedule deadline',
    '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  ),
  icon(
    'pin',
    'Location pin',
    'objects',
    'map place marker address',
    '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  ),
  icon(
    'arrow-up',
    'Arrow up',
    'arrows',
    'increase rise growth up',
    '<path d="M12 20V5M5 12l7-7 7 7"/>',
  ),
  icon(
    'arrow-right',
    'Arrow right',
    'arrows',
    'next forward proceed',
    '<path d="M4 12h15M13 5l7 7-7 7"/>',
  ),
  icon(
    'cycle',
    'Cycle',
    'arrows',
    'refresh loop repeat process',
    '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M21 3v5h-5"/>',
  ),
  icon(
    'expand',
    'Expand',
    'arrows',
    'fullscreen grow maximise',
    '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  ),
  icon(
    'swap',
    'Swap',
    'arrows',
    'exchange switch trade',
    '<path d="M4 7h13M13 3l4 4-4 4M20 17H7M11 13l-4 4 4 4"/>',
  ),
  icon(
    'star',
    'Star',
    'objects',
    'favourite rating quality',
    '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8Z"/>',
  ),
  icon(
    'heart',
    'Heart',
    'people',
    'love care health favourite',
    '<path d="M12 20.5S3.5 15.5 3.5 9.6A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8.5 3.6c0 5.9-8.5 10.9-8.5 10.9Z"/>',
  ),
  icon(
    'mail',
    'Mail',
    'business',
    'email envelope message contact',
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  ),
];

export function searchIcons(query: string, category?: IconCategory | 'all'): SlideIcon[] {
  const q = foldText(query);
  return SLIDE_ICONS.filter(
    (i) =>
      (!category || category === 'all' || i.category === category) &&
      (!q || foldText(`${i.title} ${i.keywords} ${i.category}`).includes(q)),
  );
}

export function slideIcon(id: string): SlideIcon | null {
  return SLIDE_ICONS.find((i) => i.id === id) ?? null;
}

export function iconSvgMarkup(id: string, color: string): string {
  const found = slideIcon(id);
  if (!found) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${found.path}</svg>`;
}

export function iconSvgDataUrl(id: string, color: string): string {
  return `data:image/svg+xml;base64,${btoa(iconSvgMarkup(id, color))}`;
}

export function makeIconShape(id: string, deck: SlideDeck, color = '#2563eb'): SlideShape | null {
  const found = slideIcon(id);
  if (!found) return null;
  return makeSlideShape({
    kind: 'icon',
    name: `Icon: ${found.title}`,
    iconId: id,
    iconColor: color,
    altText: found.title,
    x: deck.widthIn / 2 - 0.75,
    y: deck.heightIn / 2 - 0.75,
    w: 1.5,
    h: 1.5,
    fill: 'transparent',
    lineColor: 'transparent',
  });
}

// ------------------------------------------------------------- SmartArt

export type SmartArtCategory =
  'list' | 'process' | 'cycle' | 'hierarchy' | 'relationship' | 'matrix' | 'pyramid' | 'picture';

export interface SmartArtLayout {
  id: string;
  title: string;
  category: SmartArtCategory;
  defaultItems: string[];
}

export const SMARTART_LAYOUTS: SmartArtLayout[] = [
  {
    id: 'basic-list',
    title: 'Basic List',
    category: 'list',
    defaultItems: ['First', 'Second', 'Third'],
  },
  {
    id: 'vertical-list',
    title: 'Vertical Box List',
    category: 'list',
    defaultItems: ['Point one', 'Point two', 'Point three', 'Point four'],
  },
  {
    id: 'basic-process',
    title: 'Basic Process',
    category: 'process',
    defaultItems: ['Plan', 'Build', 'Test', 'Ship'],
  },
  {
    id: 'chevron-process',
    title: 'Chevron Process',
    category: 'process',
    defaultItems: ['Discover', 'Design', 'Deliver'],
  },
  {
    id: 'basic-cycle',
    title: 'Basic Cycle',
    category: 'cycle',
    defaultItems: ['Plan', 'Do', 'Check', 'Act'],
  },
  {
    id: 'segmented-cycle',
    title: 'Segmented Cycle',
    category: 'cycle',
    defaultItems: ['Input', 'Process', 'Output', 'Feedback', 'Improve'],
  },
  {
    id: 'org-chart',
    title: 'Organisation Chart',
    category: 'hierarchy',
    defaultItems: ['Director', 'Engineering', 'Design', 'Operations'],
  },
  {
    id: 'hierarchy-list',
    title: 'Hierarchy List',
    category: 'hierarchy',
    defaultItems: ['Company', 'Team A', 'Team B', 'Team C'],
  },
  {
    id: 'radial',
    title: 'Radial Relationship',
    category: 'relationship',
    defaultItems: ['Core', 'Sales', 'Support', 'Product', 'Brand'],
  },
  {
    id: 'converging',
    title: 'Converging Arrows',
    category: 'relationship',
    defaultItems: ['Goal', 'People', 'Process', 'Tools'],
  },
  {
    id: 'basic-matrix',
    title: 'Basic Matrix',
    category: 'matrix',
    defaultItems: ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'],
  },
  {
    id: 'grid-matrix',
    title: 'Grid Matrix',
    category: 'matrix',
    defaultItems: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'],
  },
  {
    id: 'basic-pyramid',
    title: 'Basic Pyramid',
    category: 'pyramid',
    defaultItems: ['Vision', 'Strategy', 'Tactics', 'Execution'],
  },
  {
    id: 'inverted-pyramid',
    title: 'Inverted Pyramid',
    category: 'pyramid',
    defaultItems: ['Awareness', 'Interest', 'Desire', 'Action'],
  },
  {
    id: 'picture-list',
    title: 'Picture List',
    category: 'picture',
    defaultItems: ['Place', 'People', 'Product'],
  },
  {
    id: 'picture-process',
    title: 'Picture Process',
    category: 'picture',
    defaultItems: ['Before', 'During', 'After'],
  },
];

export function smartArtLayout(id: string): SmartArtLayout | null {
  return SMARTART_LAYOUTS.find((l) => l.id === id) ?? null;
}

export interface SmartArtNode {
  text: string;
  /** Fractions of the shape box, 0..1. */
  x: number;
  y: number;
  w: number;
  h: number;
  geometry: string;
  accent: number;
}

/** Node geometry per category; pure so canvas, PPTX and tests agree. */
export function smartArtNodes(layoutId: string, items: string[]): SmartArtNode[] {
  const layout = smartArtLayout(layoutId);
  const texts = (items.length ? items : (layout?.defaultItems ?? ['Item'])).slice(0, 12);
  const n = texts.length;
  const node = (
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    geometry: string,
    accent: number,
  ): SmartArtNode => ({ text, x, y, w, h, geometry, accent });
  switch (layout?.category ?? 'list') {
    case 'process': {
      const w = 0.94 / n;
      return texts.map((t, i) =>
        node(
          t,
          0.03 + i * w,
          0.32,
          w - 0.02,
          0.36,
          layoutId.includes('chevron') ? 'chevron' : 'roundRect',
          i,
        ),
      );
    }
    case 'cycle': {
      return texts.map((t, i) => {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        return node(
          t,
          0.5 + 0.36 * Math.cos(angle) - 0.11,
          0.5 + 0.36 * Math.sin(angle) - 0.09,
          0.22,
          0.18,
          'ellipse',
          i,
        );
      });
    }
    case 'hierarchy': {
      const rest = Math.max(1, n - 1);
      return texts.map((t, i) =>
        i === 0
          ? node(t, 0.36, 0.04, 0.28, 0.2, 'roundRect', 0)
          : node(t, 0.03 + ((i - 1) * 0.94) / rest, 0.62, 0.94 / rest - 0.02, 0.24, 'roundRect', i),
      );
    }
    case 'relationship': {
      return texts.map((t, i) => {
        if (i === 0) return node(t, 0.39, 0.38, 0.22, 0.24, 'ellipse', 0);
        const angle = ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 - Math.PI / 2;
        return node(
          t,
          0.5 + 0.38 * Math.cos(angle) - 0.1,
          0.5 + 0.38 * Math.sin(angle) - 0.08,
          0.2,
          0.16,
          'roundRect',
          i,
        );
      });
    }
    case 'matrix': {
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      return texts.map((t, i) =>
        node(
          t,
          0.03 + (i % cols) * (0.94 / cols),
          0.04 + Math.floor(i / cols) * (0.92 / rows),
          0.94 / cols - 0.02,
          0.92 / rows - 0.03,
          'roundRect',
          i,
        ),
      );
    }
    case 'pyramid': {
      const inverted = layoutId.includes('inverted');
      return texts.map((t, i) => {
        const frac = inverted ? 1 - i / n : (i + 1) / n;
        const w = 0.25 + 0.7 * frac;
        return node(t, 0.5 - w / 2, 0.04 + (i * 0.92) / n, w, 0.92 / n - 0.02, 'trapezoid', i);
      });
    }
    case 'picture': {
      const w = 0.94 / n;
      return texts.map((t, i) => node(t, 0.03 + i * w, 0.18, w - 0.02, 0.64, 'roundRect', i));
    }
    default: {
      return texts.map((t, i) =>
        node(t, 0.06, 0.04 + (i * 0.92) / n, 0.88, 0.92 / n - 0.03, 'roundRect', i),
      );
    }
  }
}

export const SMARTART_PALETTE = ['#2563eb', '#0891b2', '#16a34a', '#f59e0b', '#dc2626', '#9333ea'];

export function makeSmartArtShape(layoutId: string, deck: SlideDeck): SlideShape | null {
  const layout = smartArtLayout(layoutId);
  if (!layout) return null;
  return makeSlideShape({
    kind: 'smartart',
    name: `SmartArt: ${layout.title}`,
    smartArtLayout: layoutId,
    smartArtItems: [...layout.defaultItems],
    altText: layout.title,
    x: deck.widthIn / 2 - 3.5,
    y: deck.heightIn / 2 - 1.75,
    w: 7,
    h: 3.5,
    fill: 'transparent',
    lineColor: 'transparent',
  });
}

// ---------------------------------------------------------------- charts

export type ChartTypeId = NonNullable<SlideShape['chart']>['chartType'];

export interface ChartTypeInfo {
  id: ChartTypeId;
  title: string;
  /** Canvas renders it natively in Dockflow. */
  renders: boolean;
  /** pptxgenjs chart type used on export (nearest native type). */
  pptxType: string;
  note: string;
}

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
  return CHART_TYPES.find((c) => c.id === id) ?? CHART_TYPES[0];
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
      color: previous.series[si]?.color ?? SMARTART_PALETTE[si % SMARTART_PALETTE.length],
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
    bins[idx].count += 1;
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
    min: sorted[0],
    q1: at(0.25),
    median: at(0.5),
    q3: at(0.75),
    max: sorted[sorted.length - 1],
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
      } catch {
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
    fontSize: 18,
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
