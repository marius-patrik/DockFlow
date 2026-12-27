/**
 * Word Insert > Illustrations > SmartArt engine (parity §3): layout
 * catalogue as data (8 categories × 3 layouts), the DocumentSmartArt
 * model with junk-repair normalisation, computed layout geometry,
 * deterministic SVG rendering, colour schemes/styles, text-pane
 * operations (add/remove/move/promote/demote), reset and convert to
 * text/shapes. Pure — shared by the editor SmartArt bar, the node
 * view and the server document.insert.smartArt* procedures
 * (auto-MCP). Contract: docs/plans/document-smartart.md.
 */
import { type DocumentShape, iconDefinition, normalizeDocumentShape } from './shapes';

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

const layout = (id: string, category: SmartArtCategory): SmartArtLayout => ({ id, category });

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
  return SMARTART_LAYOUTS.find((entry) => entry.id === id) ?? SMARTART_LAYOUTS[0];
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

const colour = (fill: string, outline: string, text = '#ffffff'): SmartArtColour => ({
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

const SAMPLE_ICONS = ['check', 'star', 'heart', 'zap', 'shield', 'globe', 'bell', 'book'];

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
    iconId: SAMPLE_ICONS[index % SAMPLE_ICONS.length],
  }));
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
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
  items[0] = { ...items[0], level: 0 };
  // Levels never jump more than one deeper than the previous item.
  for (let i = 1; i < items.length; i += 1) {
    if (items[i].level > items[i - 1].level + 1) {
      items[i] = { ...items[i], level: items[i - 1].level + 1 };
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

function withItems(graphic: DocumentSmartArt, items: SmartArtItem[]): DocumentSmartArt {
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
    iconId: SAMPLE_ICONS[items.length % SAMPLE_ICONS.length],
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
  [items[index], items[target]] = [items[target], items[index]];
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

const W = 1000;
const PAD = 36;

export function smartArtGeometry(input: DocumentSmartArt): SmartArtGeometry {
  const graphic = normalizeSmartArt(input);
  const height = Math.round(
    Math.min(1200, Math.max(300, (graphic.heightCm / graphic.widthCm) * W)),
  );
  const items = graphic.items;
  const n = items.length;
  const nodes: SmartArtNode[] = [];
  const connectors: SmartArtConnector[] = [];
  const node = (
    itemIndex: number,
    x: number,
    y: number,
    w: number,
    h: number,
    shape: SmartArtNodeShape = 'rounded',
    extra: Partial<SmartArtNode> = {},
  ) => nodes.push({ itemIndex, x, y, w, h, shape, icon: false, ...extra });
  const link = (x1: number, y1: number, x2: number, y2: number, arrow = false) =>
    connectors.push({ x1, y1, x2, y2, arrow });
  const innerW = W - PAD * 2;
  const innerH = height - PAD * 2;
  const cx = W / 2;
  const cy = height / 2;

  const rows = (shape: SmartArtNodeShape, indent: boolean) => {
    const gap = 18;
    const h = (innerH - gap * (n - 1)) / n;
    items.forEach((item, i) => {
      const inset = indent ? item.level * 70 : (n - 1 - i) * 26;
      node(
        i,
        PAD + inset,
        PAD + i * (h + gap),
        innerW - inset * (indent ? 1 : 2),
        h,
        shape,
        shape === 'trapezoid'
          ? {
              points: [
                [PAD + inset + 40, PAD + i * (h + gap)],
                [W - PAD - inset - 40, PAD + i * (h + gap)],
                [W - PAD - inset, PAD + i * (h + gap) + h],
                [PAD + inset, PAD + i * (h + gap) + h],
              ],
            }
          : {},
      );
    });
  };
  const columns = (shape: SmartArtNodeShape, arrows: boolean) => {
    const gap = shape === 'chevron' ? 8 : 44;
    const w = (innerW - gap * (n - 1)) / n;
    const h = Math.min(innerH, 240);
    const y = cy - h / 2;
    items.forEach((_, i) => {
      node(i, PAD + i * (w + gap), y, w, h, shape);
      if (arrows && i > 0)
        link(PAD + i * (w + gap) - gap + 4, cy, PAD + i * (w + gap) - 4, cy, true);
    });
  };
  const around = (
    shape: SmartArtNodeShape,
    centreFirst: boolean,
    arrows: boolean,
    icons = false,
  ) => {
    const start = centreFirst ? 1 : 0;
    const count = n - start;
    if (centreFirst) {
      const d = Math.min(innerW, innerH) * 0.34;
      node(0, cx - d / 2, cy - d / 2, d, d, 'circle', { icon: icons });
    }
    const rx = innerW / 2 - 110;
    const ry = innerH / 2 - 70;
    const w = Math.min(230, Math.max(120, (innerW / Math.max(1, count)) * 0.92));
    const h = shape === 'circle' ? Math.min(w, 190) : 110;
    const centres: [number, number][] = [];
    for (let k = 0; k < count; k += 1) {
      const angle = (k / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      centres.push([x, y]);
      node(start + k, x - w / 2, y - h / 2, w, h, shape, { icon: icons });
      if (centreFirst) link(cx, cy, x, y, arrows);
    }
    if (!centreFirst && count > 1) {
      centres.forEach(([x, y], k) => {
        const [nx, ny] = centres[(k + 1) % count];
        link(x, y, nx, ny, true);
      });
    }
  };
  const grid = (titleFirst: boolean) => {
    const start = titleFirst ? 1 : 0;
    const count = n - start;
    let top = PAD;
    if (titleFirst) {
      node(0, PAD, PAD, innerW, 90, 'rect');
      top = PAD + 118;
    }
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    const rowsCount = Math.ceil(count / cols);
    const gap = 22;
    const w = (innerW - gap * (cols - 1)) / cols;
    const h = (height - PAD - top - gap * (rowsCount - 1)) / rowsCount;
    for (let k = 0; k < count; k += 1) {
      node(
        start + k,
        PAD + (k % cols) * (w + gap),
        top + Math.floor(k / cols) * (h + gap),
        w,
        h,
        'rect',
      );
    }
  };
  const pyramid = (inverted: boolean, segmented: boolean) => {
    const gap = segmented ? 6 : 14;
    const h = (innerH - gap * (n - 1)) / n;
    items.forEach((_, i) => {
      const frac = inverted ? (i + 1) / n : (n - i) / n;
      const w = innerW * (0.34 + 0.66 * frac);
      const y = PAD + i * (h + gap);
      const topFrac = inverted ? i / n : (n - i - 1) / n;
      const topW = segmented ? innerW * (0.06 + 0.94 * topFrac) : w - 70;
      const botW = segmented ? innerW * (0.06 + 0.94 * frac) : w;
      node(i, cx - botW / 2, y, botW, h, 'segment', {
        points: [
          [cx - topW / 2, y],
          [cx + topW / 2, y],
          [cx + botW / 2, y + h],
          [cx - botW / 2, y + h],
        ],
      });
    });
  };
  const tree = (horizontal: boolean) => {
    interface TreeNode {
      index: number;
      children: TreeNode[];
    }
    const roots: TreeNode[] = [];
    const stack: TreeNode[] = [];
    items.forEach((item, index) => {
      const entry: TreeNode = { index, children: [] };
      while (stack.length > item.level) stack.pop();
      if (stack.length === 0) roots.push(entry);
      else stack[stack.length - 1].children.push(entry);
      stack[item.level] = entry;
      stack.length = item.level + 1;
    });
    let leaf = 0;
    const leaves = Math.max(
      1,
      items.filter((_, i) => !items[i + 1] || items[i + 1].level <= items[i].level).length,
    );
    const maxDepth = Math.max(...items.map((i) => i.level)) + 1;
    const place = (entry: TreeNode): number => {
      const depth = items[entry.index].level;
      let slot: number;
      if (entry.children.length === 0) {
        slot = leaf;
        leaf += 1;
      } else {
        const slots = entry.children.map(place);
        slot = (slots[0] + slots[slots.length - 1]) / 2;
      }
      const along = leaves === 1 ? 0.5 : slot / (leaves - 1 || 1);
      const across = maxDepth === 1 ? 0.5 : depth / (maxDepth - 1);
      const w = horizontal ? innerW / maxDepth - 60 : Math.min(250, innerW / leaves - 24);
      const h = horizontal ? Math.min(110, innerH / leaves - 18) : 104;
      const x = horizontal ? PAD + across * (innerW - w) : PAD + along * (innerW - w);
      const y = horizontal ? PAD + along * (innerH - h) : PAD + across * (innerH - h);
      node(entry.index, x, y, w, h, 'rounded');
      for (const child of entry.children) {
        const childNode = nodes.find((entry2) => entry2.itemIndex === child.index);
        if (childNode) {
          if (horizontal) link(x + w, y + h / 2, childNode.x, childNode.y + childNode.h / 2);
          else link(x + w / 2, y + h, childNode.x + childNode.w / 2, childNode.y);
        }
      }
      return slot;
    };
    roots.forEach(place);
    nodes.sort((a, b) => a.itemIndex - b.itemIndex);
  };

  switch (graphic.layoutId) {
    case 'vertical-list':
      rows('rounded', true);
      break;
    case 'trapezoid-list':
      rows('trapezoid', false);
      break;
    case 'horizontal-list':
      columns('rounded', false);
      break;
    case 'basic-process':
      columns('rounded', true);
      break;
    case 'chevron-process':
      columns('chevron', false);
      break;
    case 'step-up-process': {
      const gap = 30;
      const w = (innerW - gap * (n - 1)) / n;
      const h = Math.min(200, innerH * 0.42);
      items.forEach((_, i) => {
        const y = height - PAD - h - (n === 1 ? 0 : (i / (n - 1)) * (innerH - h));
        node(i, PAD + i * (w + gap), y, w, h, 'rounded');
        if (i > 0) link(PAD + i * (w + gap) - gap, y + h, PAD + i * (w + gap), y + h - 10, true);
      });
      break;
    }
    case 'basic-cycle':
      around('circle', false, true);
      break;
    case 'block-cycle':
      around('rounded', false, true);
      break;
    case 'radial-cycle':
      around('circle', true, true);
      break;
    case 'radial-relationship':
      around('rounded', true, false);
      break;
    case 'converging':
    case 'diverging': {
      const d = Math.min(innerW, innerH) * 0.36;
      node(0, cx - d / 2, cy - d / 2, d, d, 'circle');
      const rest = n - 1;
      for (let k = 0; k < rest; k += 1) {
        const side = k % 2 === 0 ? -1 : 1;
        const rowIndex = Math.floor(k / 2);
        const rowsOnSide = Math.ceil(rest / 2);
        const y = PAD + ((rowIndex + 0.5) / rowsOnSide) * innerH;
        const w = 250;
        const h = Math.min(120, innerH / rowsOnSide - 24);
        const x = side < 0 ? PAD : W - PAD - w;
        node(k + 1, x, y - h / 2, w, h, 'rounded');
        const edgeX = side < 0 ? x + w : x;
        if (graphic.layoutId === 'converging') link(edgeX, y, cx + side * (d / 2), cy, true);
        else link(cx + side * (d / 2), cy, edgeX, y, true);
      }
      break;
    }
    case 'org-chart':
      tree(false);
      break;
    case 'horizontal-hierarchy':
      tree(true);
      break;
    case 'table-hierarchy':
      rows('rect', true);
      break;
    case 'basic-matrix':
      grid(false);
      break;
    case 'grid-matrix':
      grid(false);
      break;
    case 'titled-matrix':
      grid(n > 1);
      break;
    case 'basic-pyramid':
      pyramid(false, false);
      break;
    case 'inverted-pyramid':
      pyramid(true, false);
      break;
    case 'segmented-pyramid':
      pyramid(false, true);
      break;
    case 'picture-list': {
      const gap = 18;
      const h = (innerH - gap * (n - 1)) / n;
      items.forEach((_, i) => {
        const y = PAD + i * (h + gap);
        node(i, PAD, y, h, h, 'circle', { icon: true });
        node(i, PAD + h + 24, y, innerW - h - 24, h, 'rounded');
      });
      break;
    }
    case 'picture-process': {
      const gap = 40;
      const w = (innerW - gap * (n - 1)) / n;
      const d = Math.min(w, innerH * 0.52);
      items.forEach((_, i) => {
        const x = PAD + i * (w + gap);
        node(i, x + (w - d) / 2, PAD, d, d, 'circle', { icon: true });
        node(i, x, PAD + d + 22, w, height - PAD - (PAD + d + 22), 'rounded');
        if (i > 0) link(x - gap + 4, PAD + d / 2, x - 4, PAD + d / 2, true);
      });
      break;
    }
    case 'picture-cycle':
      around('circle', false, true, true);
      break;
    default:
      rows('rounded', true);
  }
  return { width: W, height, nodes, connectors };
}

// ---------------------------------------------------------------- rendering

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function shade(hex: string, factor: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) =>
    Math.min(255, Math.max(0, Math.round(((value >> shift) & 255) * factor)));
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
}

function wrappedLines(text: string, width: number, fontSize: number): string[] {
  const chars = Math.max(4, Math.floor(width / (fontSize * 0.56)));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + word.length + 1 > chars) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines.slice(0, 6);
}

export function smartArtSvg(input: DocumentSmartArt): string {
  const graphic = normalizeSmartArt(input);
  const geometry = smartArtGeometry(graphic);
  const scheme =
    SMARTART_COLOUR_SCHEMES.find((entry) => entry.id === graphic.colourSchemeId) ??
    SMARTART_COLOUR_SCHEMES[0];
  const polished = graphic.styleId === 'polished' || graphic.styleId === 'intense';
  const outlineOnly = graphic.styleId === 'outline';
  const defs = polished
    ? `<defs>${scheme.colours
        .map(
          (entry, i) =>
            `<linearGradient id="sa-grad-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(entry.fill, 1.18)}"/><stop offset="1" stop-color="${shade(entry.fill, 0.82)}"/></linearGradient>`,
        )
        .join(
          '',
        )}<filter id="sa-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="3" dy="4" stdDeviation="4" flood-opacity="0.3"/></filter><marker id="sa-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="#595959"/></marker></defs>`
    : `<defs><marker id="sa-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="#595959"/></marker></defs>`;
  const connectorSvg = geometry.connectors
    .map(
      (entry) =>
        `<line x1="${entry.x1}" y1="${entry.y1}" x2="${entry.x2}" y2="${entry.y2}" stroke="#595959" stroke-width="3"${entry.arrow ? ' marker-end="url(#sa-arrow)"' : ''}/>`,
    )
    .join('');
  const nodeSvg = geometry.nodes
    .map((entry) => {
      const item = graphic.items[entry.itemIndex];
      const paletteIndex = entry.itemIndex % scheme.colours.length;
      const palette = scheme.colours[paletteIndex];
      const fill = outlineOnly
        ? '#ffffff'
        : polished
          ? `url(#sa-grad-${paletteIndex})`
          : palette.fill;
      const stroke = outlineOnly ? palette.fill : palette.outline;
      const strokeWidth = graphic.styleId === 'intense' ? 5 : outlineOnly ? 4 : 2.5;
      const common = `fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${polished ? ' filter="url(#sa-shadow)"' : ''}`;
      let shapeSvg: string;
      if (entry.shape === 'circle') {
        shapeSvg = `<ellipse cx="${entry.x + entry.w / 2}" cy="${entry.y + entry.h / 2}" rx="${entry.w / 2}" ry="${entry.h / 2}" ${common}/>`;
      } else if (entry.shape === 'chevron') {
        const notch = Math.min(42, entry.w * 0.24);
        const points = [
          [entry.x, entry.y],
          [entry.x + entry.w - notch, entry.y],
          [entry.x + entry.w, entry.y + entry.h / 2],
          [entry.x + entry.w - notch, entry.y + entry.h],
          [entry.x, entry.y + entry.h],
          [entry.x + notch, entry.y + entry.h / 2],
        ]
          .map(([x, y]) => `${x},${y}`)
          .join(' ');
        shapeSvg = `<polygon points="${points}" ${common}/>`;
      } else if (entry.points) {
        shapeSvg = `<polygon points="${entry.points.map(([x, y]) => `${x},${y}`).join(' ')}" ${common}/>`;
      } else {
        shapeSvg = `<rect x="${entry.x}" y="${entry.y}" width="${entry.w}" height="${entry.h}" rx="${entry.shape === 'rounded' ? 18 : 4}" ${common}/>`;
      }
      if (entry.icon) {
        const icon = iconDefinition(item.iconId);
        const scale = (Math.min(entry.w, entry.h) * 0.52) / 24;
        const tx = entry.x + entry.w / 2 - 12 * scale;
        const ty = entry.y + entry.h / 2 - 12 * scale;
        const iconColour = outlineOnly ? palette.fill : palette.text;
        return `${shapeSvg}<path d="${icon.path}" transform="translate(${tx} ${ty}) scale(${scale})" fill="none" stroke="${iconColour}" stroke-width="${2 / scale}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      const fontSize = Math.max(20, Math.min(40, entry.h * 0.3, entry.w * 0.16));
      const lines = item.text ? wrappedLines(item.text, entry.w * 0.86, fontSize) : [];
      const firstY = entry.y + entry.h / 2 - ((lines.length - 1) * fontSize * 1.2) / 2;
      const textColour = outlineOnly ? palette.outline : palette.text;
      const textSvg = lines.length
        ? `<text x="${entry.x + entry.w / 2}" y="${firstY}" text-anchor="middle" dominant-baseline="middle" font-size="${fontSize}" font-weight="600" fill="${textColour}">${lines
            .map(
              (line, index) =>
                `<tspan x="${entry.x + entry.w / 2}" dy="${index === 0 ? 0 : fontSize * 1.2}">${escapeXml(line)}</tspan>`,
            )
            .join('')}</text>`
        : '';
      return shapeSvg + textSvg;
    })
    .join('');
  const label =
    graphic.altText ||
    graphic.items
      .map((item) => item.text)
      .filter(Boolean)
      .join(', ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geometry.width} ${geometry.height}" role="img" aria-label="${escapeXml(label)}">${defs}${connectorSvg}${nodeSvg}</svg>`;
}

/** Convert to shapes: one DocumentShape per text node at its geometry. */
export function smartArtToShapes(input: DocumentSmartArt): DocumentShape[] {
  const graphic = normalizeSmartArt(input);
  const geometry = smartArtGeometry(graphic);
  const scheme =
    SMARTART_COLOUR_SCHEMES.find((entry) => entry.id === graphic.colourSchemeId) ??
    SMARTART_COLOUR_SCHEMES[0];
  const shapeIds: Record<SmartArtNodeShape, string> = {
    rounded: 'rounded-rectangle',
    rect: 'rectangle',
    chevron: 'chevron',
    circle: 'oval',
    trapezoid: 'pentagon-arrow',
    segment: 'pentagon-arrow',
  };
  return geometry.nodes
    .filter((entry) => !entry.icon)
    .map((entry) => {
      const palette = scheme.colours[entry.itemIndex % scheme.colours.length];
      return normalizeDocumentShape({
        kind: 'shape',
        shapeId: shapeIds[entry.shape],
        text: graphic.items[entry.itemIndex].text,
        widthCm: (entry.w / geometry.width) * graphic.widthCm,
        heightCm: (entry.h / geometry.height) * graphic.heightCm,
        fill: palette.fill,
        fillKind: 'solid',
        outline: palette.outline,
        outlineWidthPt: 1,
      });
    });
}

/** CSS box for the node view: real cm size. */
export function smartArtBoxStyle(graphic: DocumentSmartArt): string {
  return `width:${graphic.widthCm}cm;height:${graphic.heightCm}cm;max-width:100%;`;
}
