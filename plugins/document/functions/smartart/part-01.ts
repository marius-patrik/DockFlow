/** Part 1 of 2 — split from ../smartart.ts; entry re-exports all parts. */
import { iconDefinition } from '../shapes';

export const SMARTART_CATEGORIES = [
  'list',
  'process',
  'cycle',
  'hierarchy',
  'relationship',
  'matrix',
  'pyramid',
  'picture',
] as const;
export type SmartArtCategory = (typeof SMARTART_CATEGORIES)[number];

export interface SmartArtLayout {
  id: string;
  category: SmartArtCategory;
}

export const layout = (id: string, category: SmartArtCategory): SmartArtLayout => ({
  id,
  category,
});

export const SMARTART_LAYOUTS: SmartArtLayout[] = [
  layout('vertical-list', 'list'),
  layout('horizontal-list', 'list'),
  layout('trapezoid-list', 'list'),
  layout('basic-process', 'process'),
  layout('chevron-process', 'process'),
  layout('step-up-process', 'process'),
  layout('basic-cycle', 'cycle'),
  layout('radial-cycle', 'cycle'),
  layout('block-cycle', 'cycle'),
  layout('org-chart', 'hierarchy'),
  layout('horizontal-hierarchy', 'hierarchy'),
  layout('table-hierarchy', 'hierarchy'),
  layout('radial-relationship', 'relationship'),
  layout('converging', 'relationship'),
  layout('diverging', 'relationship'),
  layout('basic-matrix', 'matrix'),
  layout('titled-matrix', 'matrix'),
  layout('grid-matrix', 'matrix'),
  layout('basic-pyramid', 'pyramid'),
  layout('inverted-pyramid', 'pyramid'),
  layout('segmented-pyramid', 'pyramid'),
  layout('picture-list', 'picture'),
  layout('picture-process', 'picture'),
  layout('picture-cycle', 'picture'),
];

export function smartArtLayout(id: string): SmartArtLayout {
  return SMARTART_LAYOUTS.find((entry) => entry.id === id) ?? SMARTART_LAYOUTS[0]!;
}

export interface SmartArtColour {
  fill: string;
  outline: string;
  text: string;
}
export interface SmartArtColourScheme {
  id: string;
  colours: SmartArtColour[];
}

export const colour = (fill: string, outline: string, text = '#ffffff'): SmartArtColour => ({
  fill,
  outline,
  text,
});

export const SMARTART_COLOUR_SCHEMES: SmartArtColourScheme[] = [
  {
    id: 'colourful',
    colours: [
      colour('#4472c4', '#2f5597'),
      colour('#ed7d31', '#c55a11'),
      colour('#a5a5a5', '#7f7f7f'),
      colour('#ffc000', '#bf9000', '#262626'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#70ad47', '#548235'),
      colour('#7030a0', '#402060'),
      colour('#e36c9a', '#b83a6e'),
    ],
  },
  {
    id: 'monochromatic',
    colours: [
      colour('#2f5597', '#1f3864'),
      colour('#4472c4', '#2f5597'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#8eaadb', '#5b9bd5', '#1f3864'),
      colour('#b4c6e7', '#8eaadb', '#1f3864'),
      colour('#d6e0f0', '#b4c6e7', '#1f3864'),
    ],
  },
  {
    id: 'blue',
    colours: [
      colour('#2e75b6', '#1f4e79'),
      colour('#5b9bd5', '#2e75b6'),
      colour('#9dc3e6', '#5b9bd5', '#1f4e79'),
    ],
  },
  {
    id: 'green',
    colours: [
      colour('#548235', '#375623'),
      colour('#70ad47', '#548235'),
      colour('#a9d08e', '#70ad47', '#375623'),
    ],
  },
  {
    id: 'warm',
    colours: [
      colour('#c55a11', '#833c00'),
      colour('#ed7d31', '#c55a11'),
      colour('#f4b183', '#ed7d31', '#833c00'),
    ],
  },
  {
    id: 'greyscale',
    colours: [
      colour('#404040', '#262626'),
      colour('#737373', '#595959'),
      colour('#bfbfbf', '#a6a6a6', '#262626'),
      colour('#d9d9d9', '#bfbfbf', '#262626'),
    ],
  },
];

export const SMARTART_STYLES = ['simple', 'polished', 'intense', 'outline'] as const;
export type SmartArtStyle = (typeof SMARTART_STYLES)[number];

export interface SmartArtItem {
  id: string;
  text: string;
  level: number;
  iconId: string;
}

export interface DocumentSmartArt {
  layoutId: string;
  items: SmartArtItem[];
  widthCm: number;
  heightCm: number;
  colourSchemeId: string;
  styleId: SmartArtStyle;
  altText: string;
}

export const SAMPLE_ICONS = ['check', 'star', 'heart', 'zap', 'shield', 'globe', 'bell', 'book'];

export function sampleSmartArtItems(layoutId: string): SmartArtItem[] {
  const category = smartArtLayout(layoutId).category;
  const texts: Record<SmartArtCategory, [string, number][]> = {
    list: [
      ['First item', 0],
      ['Second item', 0],
      ['Third item', 0],
    ],
    process: [
      ['Plan', 0],
      ['Build', 0],
      ['Review', 0],
      ['Ship', 0],
    ],
    cycle: [
      ['Plan', 0],
      ['Do', 0],
      ['Check', 0],
      ['Act', 0],
    ],
    hierarchy: [
      ['Director', 0],
      ['Manager', 1],
      ['Manager', 1],
      ['Team', 2],
      ['Team', 2],
    ],
    relationship: [
      ['Core', 0],
      ['People', 0],
      ['Process', 0],
      ['Tools', 0],
      ['Data', 0],
    ],
    matrix: [
      ['Strengths', 0],
      ['Weaknesses', 0],
      ['Opportunities', 0],
      ['Threats', 0],
    ],
    pyramid: [
      ['Vision', 0],
      ['Strategy', 0],
      ['Tactics', 0],
      ['Tasks', 0],
    ],
    picture: [
      ['Discover', 0],
      ['Design', 0],
      ['Deliver', 0],
    ],
  };
  return texts[category].map(([text, level], index) => ({
    id: `item-${index + 1}`,
    text,
    level,
    iconId: SAMPLE_ICONS[index % SAMPLE_ICONS.length] ?? '',
  }));
}

export function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizeSmartArt(input: unknown): DocumentSmartArt {
  const raw = (input ?? {}) as Partial<DocumentSmartArt>;
  const layoutId = smartArtLayout(String(raw.layoutId ?? 'vertical-list')).id;
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 60) : [];
  const seen = new Set<string>();
  let items: SmartArtItem[] = rawItems.map((entry, index) => {
    const item = (entry ?? {}) as Partial<SmartArtItem>;
    let id = String(item.id ?? `item-${index + 1}`).slice(0, 64) || `item-${index + 1}`;
    while (seen.has(id)) id = `${id}-2`;
    seen.add(id);
    return {
      id,
      text: String(item.text ?? '').slice(0, 500),
      level: Math.round(clamp(item.level, 0, 2, 0)),
      iconId: iconDefinition(String(item.iconId ?? SAMPLE_ICONS[index % SAMPLE_ICONS.length])).id,
    };
  });
  if (items.length === 0) items = sampleSmartArtItems(layoutId);
  items[0] = { ...items[0]!, level: 0 };
  // Levels never jump more than one deeper than the previous item.
  for (let i = 1; i < items.length; i += 1) {
    if (items[i]!.level > items[i - 1]!.level + 1) {
      items[i] = { ...items[i]!, level: items[i - 1]!.level + 1 };
    }
  }
  return {
    layoutId,
    items,
    widthCm: clamp(raw.widthCm, 4, 40, 15),
    heightCm: clamp(raw.heightCm, 3, 40, 8.5),
    colourSchemeId: SMARTART_COLOUR_SCHEMES.some((s) => s.id === raw.colourSchemeId)
      ? String(raw.colourSchemeId)
      : 'colourful',
    styleId: SMARTART_STYLES.includes(raw.styleId as SmartArtStyle)
      ? (raw.styleId as SmartArtStyle)
      : 'polished',
    altText: String(raw.altText ?? '').slice(0, 500),
  };
}

export function defaultSmartArt(layoutId = 'vertical-list'): DocumentSmartArt {
  return normalizeSmartArt({ layoutId, items: sampleSmartArtItems(layoutId) });
}

/** Change layout / colours / style, keeping every item (Word behaviour). */
export function changeSmartArtLayout(
  graphic: DocumentSmartArt,
  layoutId: string,
): DocumentSmartArt {
  return normalizeSmartArt({ ...graphic, layoutId });
}

export function resetSmartArt(graphic: DocumentSmartArt): DocumentSmartArt {
  return defaultSmartArt(graphic.layoutId);
}

export function withItems(graphic: DocumentSmartArt, items: SmartArtItem[]): DocumentSmartArt {
  return normalizeSmartArt({ ...graphic, items });
}

export function addSmartArtItem(
  graphic: DocumentSmartArt,
  afterIndex = graphic.items.length - 1,
  text = '',
): DocumentSmartArt {
  const items = [...graphic.items];
  const at = Math.min(items.length, Math.max(0, afterIndex + 1));
  const level = items[Math.max(0, at - 1)]?.level ?? 0;
  items.splice(at, 0, {
    id: `item-${Date.now().toString(36)}-${items.length}`,
    text,
    level,
    iconId: SAMPLE_ICONS[items.length % SAMPLE_ICONS.length] ?? '',
  });
  return withItems(graphic, items);
}

export function removeSmartArtItem(graphic: DocumentSmartArt, index: number): DocumentSmartArt {
  if (graphic.items.length <= 1) return normalizeSmartArt(graphic);
  return withItems(
    graphic,
    graphic.items.filter((_, i) => i !== index),
  );
}

export function moveSmartArtItem(
  graphic: DocumentSmartArt,
  index: number,
  direction: -1 | 1,
): DocumentSmartArt {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= graphic.items.length || target >= graphic.items.length) {
    return normalizeSmartArt(graphic);
  }
  const items = [...graphic.items];
  const current = items[index]!;
  items[index] = items[target]!;
  items[target] = current;
  return withItems(graphic, items);
}

/** Promote (level-1) / demote (level+1); first item stays at level 0. */
export function setSmartArtItemLevel(
  graphic: DocumentSmartArt,
  index: number,
  level: number,
): DocumentSmartArt {
  return withItems(
    graphic,
    graphic.items.map((item, i) => (i === index ? { ...item, level } : item)),
  );
}

export function setSmartArtItemText(
  graphic: DocumentSmartArt,
  index: number,
  text: string,
): DocumentSmartArt {
  return withItems(
    graphic,
    graphic.items.map((item, i) => (i === index ? { ...item, text } : item)),
  );
}

/** Convert to text: the indented text-pane outline. */
export function smartArtToText(graphic: DocumentSmartArt): string {
  return normalizeSmartArt(graphic)
    .items.map((item) => `${'\t'.repeat(item.level)}${item.text}`)
    .join('\n');
}

// ---------------------------------------------------------------- geometry

export type SmartArtNodeShape = 'rounded' | 'rect' | 'chevron' | 'circle' | 'trapezoid' | 'segment';
export interface SmartArtNode {
  itemIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: SmartArtNodeShape;
  /** Polygon points for trapezoid/segment shapes. */
  points?: [number, number][];
  icon: boolean;
}
export interface SmartArtConnector {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  arrow: boolean;
}
export interface SmartArtGeometry {
  width: number;
  height: number;
  nodes: SmartArtNode[];
  connectors: SmartArtConnector[];
}

export const W = 1000;
export const PAD = 36;
