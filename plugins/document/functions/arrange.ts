/**
 * Word Layout > Arrange engine (parity §6): the shared object model
 * behind Position / Wrap Text / Bring Forward / Selection Pane /
 * Align / Distribute / Group / Rotate / Size / Anchor, applied
 * uniformly to pictures, shapes, drawings, charts, SmartArt, tables
 * and text boxes. Pure — shared by the Arrange section of the Layout
 * bar, the object node views and the server document.arrange.*
 * procedures (auto-MCP). Contract: .agents/notes/requirements/document-arrange.md.
 */

export const ARRANGE_WRAPS = [
  'inline',
  'square',
  'tight',
  'through',
  'top-bottom',
  'behind',
  'front',
] as const;
export type ArrangeWrap = (typeof ARRANGE_WRAPS)[number];
export const WRAP_SIDES = ['both', 'left', 'right', 'largest'] as const;
export type WrapSide = (typeof WRAP_SIDES)[number];
export const H_RELATIVE_TO = ['margin', 'page', 'column', 'character'] as const;
export type HorizontalRelativeTo = (typeof H_RELATIVE_TO)[number];
export const V_RELATIVE_TO = ['margin', 'page', 'paragraph', 'line'] as const;
export type VerticalRelativeTo = (typeof V_RELATIVE_TO)[number];
export const H_ALIGNS = ['left', 'centre', 'right', 'inside', 'outside'] as const;
export type HorizontalAlign = (typeof H_ALIGNS)[number];
export const V_ALIGNS = ['top', 'centre', 'bottom', 'inside', 'outside'] as const;
export type VerticalAlign = (typeof V_ALIGNS)[number];
export const ARRANGE_OBJECT_KINDS = [
  'picture',
  'shape',
  'drawing',
  'chart',
  'smartart',
  'table',
  'textbox',
] as const;
export type ArrangeObjectKind = (typeof ARRANGE_OBJECT_KINDS)[number];

/** Node type name -> arrange object kind (shared inventory contract). */
export const ARRANGE_NODE_KINDS: Record<string, ArrangeObjectKind> = {
  image: 'picture',
  documentShape: 'shape',
  documentDrawing: 'drawing',
  documentChart: 'chart',
  documentSmartArt: 'smartart',
  table: 'table',
};

export interface WrapPoint {
  /** 0..100 across the object box. */
  x: number;
  y: number;
}
export interface RelativeSize {
  percent: number;
  relativeTo: 'page' | 'margin';
}

export interface ObjectArrange {
  name: string;
  wrap: ArrangeWrap;
  wrapSide: WrapSide;
  /** Tight/through contour; empty = box contour. */
  wrapPoints: WrapPoint[];
  distanceCm: { top: number; bottom: number; left: number; right: number };
  horizontal: { relativeTo: HorizontalRelativeTo; align: HorizontalAlign; offsetCm: number };
  vertical: { relativeTo: VerticalRelativeTo; align: VerticalAlign; offsetCm: number };
  zOrder: number;
  hidden: boolean;
  groupId: string | null;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  widthCm: number | null;
  heightCm: number | null;
  lockAspect: boolean;
  relativeWidth: RelativeSize | null;
  relativeHeight: RelativeSize | null;
  moveWithText: boolean;
  lockAnchor: boolean;
  /** Document-order index of the anchor paragraph; -1 = unrecorded. */
  anchorParagraph: number;
}

export function defaultObjectArrange(): ObjectArrange {
  return {
    name: '',
    wrap: 'inline',
    wrapSide: 'both',
    wrapPoints: [],
    distanceCm: { top: 0, bottom: 0, left: 0.32, right: 0.32 },
    horizontal: { relativeTo: 'column', align: 'left', offsetCm: 0 },
    vertical: { relativeTo: 'paragraph', align: 'top', offsetCm: 0 },
    zOrder: 0,
    hidden: false,
    groupId: null,
    rotation: 0,
    flipH: false,
    flipV: false,
    widthCm: null,
    heightCm: null,
    lockAspect: false,
    relativeWidth: null,
    relativeHeight: null,
    moveWithText: true,
    lockAnchor: false,
    anchorParagraph: -1,
  };
}

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(num * 1000) / 1000));
};
const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T =>
  typeof value === 'string' && (list as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
const sizeOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? clamp(value, 0.1, 100, 1)
    : null;

function normalizeRelativeSize(raw: unknown): RelativeSize | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const percent = clamp(r.percent, 1, 500, 0);
  if (!percent) return null;
  return { percent, relativeTo: oneOf(r.relativeTo, ['page', 'margin'] as const, 'margin') };
}

/** Trust boundary: junk repairs to stock inline arrange state. */
export function normalizeObjectArrange(raw: unknown): ObjectArrange {
  const base = defaultObjectArrange();
  if (!raw || typeof raw !== 'object') return base;
  const a = raw as Record<string, unknown>;
  const distance = (a.distanceCm ?? {}) as Record<string, unknown>;
  const horizontal = (a.horizontal ?? {}) as Record<string, unknown>;
  const vertical = (a.vertical ?? {}) as Record<string, unknown>;
  const wrapPoints = (Array.isArray(a.wrapPoints) ? a.wrapPoints : [])
    .slice(0, 64)
    .map((point): WrapPoint | null => {
      if (!point || typeof point !== 'object') return null;
      const p = point as Record<string, unknown>;
      if (!Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) return null;
      return { x: clamp(Number(p.x), 0, 100, 0), y: clamp(Number(p.y), 0, 100, 0) };
    })
    .filter((point): point is WrapPoint => point !== null);
  return {
    name: typeof a.name === 'string' ? a.name.slice(0, 120) : '',
    wrap: oneOf(a.wrap, ARRANGE_WRAPS, 'inline'),
    wrapSide: oneOf(a.wrapSide, WRAP_SIDES, 'both'),
    wrapPoints: wrapPoints.length >= 3 ? wrapPoints : [],
    distanceCm: {
      top: clamp(distance.top, 0, 10, base.distanceCm.top),
      bottom: clamp(distance.bottom, 0, 10, base.distanceCm.bottom),
      left: clamp(distance.left, 0, 10, base.distanceCm.left),
      right: clamp(distance.right, 0, 10, base.distanceCm.right),
    },
    horizontal: {
      relativeTo: oneOf(horizontal.relativeTo, H_RELATIVE_TO, 'column'),
      align: oneOf(horizontal.align, H_ALIGNS, 'left'),
      offsetCm: clamp(horizontal.offsetCm, -50, 50, 0),
    },
    vertical: {
      relativeTo: oneOf(vertical.relativeTo, V_RELATIVE_TO, 'paragraph'),
      align: oneOf(vertical.align, V_ALIGNS, 'top'),
      offsetCm: clamp(vertical.offsetCm, -50, 50, 0),
    },
    zOrder: Math.round(clamp(a.zOrder, -10_000, 10_000, 0)),
    hidden: a.hidden === true,
    groupId: typeof a.groupId === 'string' && a.groupId ? a.groupId.slice(0, 80) : null,
    rotation: ((clamp(a.rotation, -720, 720, 0) % 360) + 360) % 360,
    flipH: a.flipH === true,
    flipV: a.flipV === true,
    widthCm: sizeOrNull(a.widthCm),
    heightCm: sizeOrNull(a.heightCm),
    lockAspect: a.lockAspect === true,
    relativeWidth: normalizeRelativeSize(a.relativeWidth),
    relativeHeight: normalizeRelativeSize(a.relativeHeight),
    moveWithText: a.moveWithText !== false,
    lockAnchor: a.lockAnchor === true,
    anchorParagraph: Math.round(clamp(a.anchorParagraph, -1, 100_000, -1)),
  };
}

/** True when the state is the stock inline default (nothing to store). */
export function isDefaultArrange(arrange: ObjectArrange): boolean {
  return JSON.stringify(normalizeObjectArrange(arrange)) === JSON.stringify(defaultObjectArrange());
}

// --- position presets ---------------------------------------------------

export interface PositionPreset {
  id: string;
  horizontal: HorizontalAlign;
  vertical: VerticalAlign;
  wrap: ArrangeWrap;
}
/** Word's 9-point Position gallery (with text wrapping, square). */
export const POSITION_PRESETS: PositionPreset[] = (
  [
    ['top-left', 'left', 'top'],
    ['top-centre', 'centre', 'top'],
    ['top-right', 'right', 'top'],
    ['middle-left', 'left', 'centre'],
    ['middle-centre', 'centre', 'centre'],
    ['middle-right', 'right', 'centre'],
    ['bottom-left', 'left', 'bottom'],
    ['bottom-centre', 'centre', 'bottom'],
    ['bottom-right', 'right', 'bottom'],
  ] as Array<[string, HorizontalAlign, VerticalAlign]>
).map(([id, horizontal, vertical]) => ({ id, horizontal, vertical, wrap: 'square' as const }));

export function applyPositionPreset(arrange: ObjectArrange, presetId: string): ObjectArrange {
  const preset = POSITION_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) return normalizeObjectArrange(arrange);
  return normalizeObjectArrange({
    ...arrange,
    wrap: preset.wrap,
    horizontal: { relativeTo: 'margin', align: preset.horizontal, offsetCm: 0 },
    vertical: { relativeTo: 'margin', align: preset.vertical, offsetCm: 0 },
  });
}

// --- rendering ------------------------------------------------------------

/**
 * Editor + HTML-export style for an arrange state. Square/tight/
 * through float to the wrap side (largest resolves by horizontal
 * alignment), top-and-bottom clears, behind/front position
 * absolutely from the anchor with z-index either side of the text.
 */
export function arrangeCssStyle(raw: unknown): string {
  const arrange = normalizeObjectArrange(raw);
  if (isDefaultArrange(arrange)) return '';
  const parts: string[] = [];
  if (arrange.hidden) parts.push('visibility:hidden');
  if (arrange.widthCm) parts.push(`width:${arrange.widthCm}cm`);
  if (arrange.heightCm) parts.push(`height:${arrange.heightCm}cm`);
  if (arrange.relativeWidth) parts.push(`width:${arrange.relativeWidth.percent}%`);
  if (arrange.relativeHeight) parts.push(`height:${arrange.relativeHeight.percent}%`);
  const transforms = [
    arrange.rotation ? `rotate(${arrange.rotation}deg)` : '',
    arrange.flipH ? 'scaleX(-1)' : '',
    arrange.flipV ? 'scaleY(-1)' : '',
  ].filter(Boolean);
  if (transforms.length) parts.push(`transform:${transforms.join(' ')}`);
  const d = arrange.distanceCm;
  const floatSide =
    arrange.wrapSide === 'left'
      ? 'right'
      : arrange.wrapSide === 'right'
        ? 'left'
        : arrange.horizontal.align === 'right' || arrange.horizontal.align === 'outside'
          ? 'right'
          : 'left';
  if (arrange.wrap === 'square' || arrange.wrap === 'tight' || arrange.wrap === 'through') {
    parts.push(`float:${floatSide}`);
    parts.push(`margin:${d.top}cm ${d.right}cm ${d.bottom}cm ${d.left}cm`);
    if (
      (arrange.wrap === 'tight' || arrange.wrap === 'through') &&
      arrange.wrapPoints.length >= 3
    ) {
      const polygon = arrange.wrapPoints.map((p) => `${p.x}% ${p.y}%`).join(',');
      parts.push(`shape-outside:polygon(${polygon})`);
      parts.push(`shape-margin:${Math.max(d.left, d.right)}cm`);
    }
  } else if (arrange.wrap === 'top-bottom') {
    parts.push('display:block', 'clear:both');
    const alignMargin =
      arrange.horizontal.align === 'right'
        ? 'margin-left:auto'
        : arrange.horizontal.align === 'centre'
          ? 'margin-left:auto;margin-right:auto'
          : '';
    if (alignMargin) parts.push(alignMargin);
    parts.push(`margin-top:${d.top}cm`, `margin-bottom:${d.bottom}cm`);
  } else if (arrange.wrap === 'behind' || arrange.wrap === 'front') {
    parts.push('position:absolute');
    parts.push(
      arrange.horizontal.align === 'right'
        ? `right:${-arrange.horizontal.offsetCm}cm`
        : arrange.horizontal.align === 'centre'
          ? 'left:50%;translate:-50% 0'
          : `left:${arrange.horizontal.offsetCm}cm`,
    );
    parts.push(
      arrange.vertical.align === 'bottom'
        ? `bottom:${-arrange.vertical.offsetCm}cm`
        : `top:${arrange.vertical.offsetCm}cm`,
    );
    parts.push(`z-index:${arrange.wrap === 'behind' ? -1 + arrange.zOrder : 1 + arrange.zOrder}`);
  } else if (arrange.zOrder) {
    parts.push('position:relative', `z-index:${arrange.zOrder}`);
  }
  return parts.join(';');
}

/** Typst export clause: place/float/box around the object content. */
export function arrangeTypst(raw: unknown, content: string): string {
  const arrange = normalizeObjectArrange(raw);
  if (isDefaultArrange(arrange) || arrange.hidden) return arrange.hidden ? '' : content;
  let body = content;
  if (arrange.widthCm || arrange.heightCm) {
    const dims = [
      arrange.widthCm ? `width: ${arrange.widthCm}cm` : '',
      arrange.heightCm ? `height: ${arrange.heightCm}cm` : '',
    ]
      .filter(Boolean)
      .join(', ');
    body = `#box(${dims})[${body}]`;
  }
  if (arrange.rotation) body = `#rotate(${arrange.rotation}deg, reflow: true)[${body}]`;
  if (arrange.flipH || arrange.flipV) {
    body = `#scale(x: ${arrange.flipH ? '-100%' : '100%'}, y: ${arrange.flipV ? '-100%' : '100%'})[${body}]`;
  }
  const d = arrange.distanceCm;
  if (arrange.wrap === 'square' || arrange.wrap === 'tight' || arrange.wrap === 'through') {
    const side = arrange.horizontal.align === 'right' ? 'right' : 'left';
    return `#float(${side}, clearance: ${Math.max(d.left, d.right, d.top, d.bottom)}cm)[${body}]`;
  }
  if (arrange.wrap === 'top-bottom') {
    const align =
      arrange.horizontal.align === 'right'
        ? 'right'
        : arrange.horizontal.align === 'centre'
          ? 'center'
          : 'left';
    return `#align(${align})[#block(above: ${d.top}cm, below: ${d.bottom}cm)[${body}]]`;
  }
  if (arrange.wrap === 'behind' || arrange.wrap === 'front') {
    const dx = arrange.horizontal.offsetCm;
    const dy = arrange.vertical.offsetCm;
    return `#place(dx: ${dx}cm, dy: ${dy}cm)[${body}]`;
  }
  return body;
}

// --- object inventory -----------------------------------------------------

export interface DocumentObject {
  /** Stable within one inventory pass: document-order index. */
  index: number;
  kind: ArrangeObjectKind;
  name: string;
  arrange: ObjectArrange;
}

interface JsonNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
  text?: string;
}

function objectName(node: JsonNode, kind: ArrangeObjectKind, ordinal: number): string {
  const arrange = normalizeObjectArrange(node.attrs?.arrange);
  if (arrange.name) return arrange.name;
  const model = (node.attrs?.shape ??
    node.attrs?.drawing ??
    node.attrs?.chart ??
    node.attrs?.smartArt) as Record<string, unknown> | undefined;
  const label =
    (typeof model?.altText === 'string' && model.altText) ||
    (typeof model?.text === 'string' && model.text) ||
    (typeof node.attrs?.alt === 'string' && node.attrs.alt) ||
    '';
  const kindLabel = kind === 'smartart' ? 'SmartArt' : kind[0]!.toUpperCase() + kind.slice(1);
  return label ? `${kindLabel}: ${String(label).slice(0, 40)}` : `${kindLabel} ${ordinal}`;
}

/** Every arrangeable object in document order (Selection pane source). */
export function collectDocumentObjects(doc: unknown): DocumentObject[] {
  const objects: DocumentObject[] = [];
  const ordinals = new Map<ArrangeObjectKind, number>();
  const walk = (node: JsonNode) => {
    const kind = node.type ? ARRANGE_NODE_KINDS[node.type] : undefined;
    if (kind) {
      const shape = node.attrs?.shape as Record<string, unknown> | undefined;
      const resolvedKind: ArrangeObjectKind =
        kind === 'shape' && typeof shape?.text === 'string' && shape.text ? 'textbox' : kind;
      const ordinal = (ordinals.get(resolvedKind) ?? 0) + 1;
      ordinals.set(resolvedKind, ordinal);
      objects.push({
        index: objects.length,
        kind: resolvedKind,
        name: objectName(node, resolvedKind, ordinal),
        arrange: normalizeObjectArrange(node.attrs?.arrange),
      });
      if (kind === 'table') return; // cells hold their own objects separately
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as JsonNode);
  return objects;
}

// --- z-order, grouping, align, distribute --------------------------------

export type ZOrderMove = 'forward' | 'front' | 'backward' | 'back';

/** Reassign z-orders so `index` moves; returns new arrange per object. */
export function moveZOrder(objects: DocumentObject[], index: number, move: ZOrderMove) {
  const order = [...objects].sort(
    (a, b) => a.arrange.zOrder - b.arrange.zOrder || a.index - b.index,
  );
  const at = order.findIndex((object) => object.index === index);
  if (at < 0) return objects.map((object) => object.arrange);
  const [moved] = order.splice(at, 1);
  const target =
    move === 'front'
      ? order.length
      : move === 'back'
        ? 0
        : move === 'forward'
          ? Math.min(order.length, at + 1)
          : Math.max(0, at - 1);
  order.splice(target, 0, moved!);
  const zByIndex = new Map(order.map((object, position) => [object.index, position]));
  return objects.map((object) =>
    normalizeObjectArrange({ ...object.arrange, zOrder: zByIndex.get(object.index) ?? 0 }),
  );
}

let groupCounter = 0;
/** Group the selected objects; ungroup clears; regroup reuses last id. */
export function groupObjects(
  objects: DocumentObject[],
  indexes: number[],
  mode: 'group' | 'ungroup' | 'regroup',
  lastGroupId?: string | null,
): { arranges: ObjectArrange[]; groupId: string | null } {
  const groupId =
    mode === 'ungroup'
      ? null
      : mode === 'regroup' && lastGroupId
        ? lastGroupId
        : `group-${++groupCounter}`;
  return {
    groupId,
    arranges: objects.map((object) =>
      indexes.includes(object.index)
        ? normalizeObjectArrange({ ...object.arrange, groupId })
        : object.arrange,
    ),
  };
}

export interface ObjectRect {
  index: number;
  xCm: number;
  yCm: number;
  widthCm: number;
  heightCm: number;
}
export type AlignMode = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
export type AlignTarget = 'selected' | 'page' | 'margin';

/**
 * Align rects: target box is the selection bounds, or the page/margin
 * box supplied by the caller. Returns new x/y per rect index.
 */
export function alignRects(
  rects: ObjectRect[],
  mode: AlignMode,
  target: AlignTarget,
  pageBox?: { widthCm: number; heightCm: number; marginCm: number },
): Map<number, { xCm: number; yCm: number }> {
  const out = new Map<number, { xCm: number; yCm: number }>();
  if (rects.length === 0) return out;
  const bounds =
    target === 'selected' || !pageBox
      ? {
          left: Math.min(...rects.map((r) => r.xCm)),
          right: Math.max(...rects.map((r) => r.xCm + r.widthCm)),
          top: Math.min(...rects.map((r) => r.yCm)),
          bottom: Math.max(...rects.map((r) => r.yCm + r.heightCm)),
        }
      : target === 'page'
        ? { left: 0, right: pageBox.widthCm, top: 0, bottom: pageBox.heightCm }
        : {
            left: pageBox.marginCm,
            right: pageBox.widthCm - pageBox.marginCm,
            top: pageBox.marginCm,
            bottom: pageBox.heightCm - pageBox.marginCm,
          };
  for (const rect of rects) {
    let { xCm, yCm } = rect;
    if (mode === 'left') xCm = bounds.left;
    if (mode === 'centre') xCm = (bounds.left + bounds.right - rect.widthCm) / 2;
    if (mode === 'right') xCm = bounds.right - rect.widthCm;
    if (mode === 'top') yCm = bounds.top;
    if (mode === 'middle') yCm = (bounds.top + bounds.bottom - rect.heightCm) / 2;
    if (mode === 'bottom') yCm = bounds.bottom - rect.heightCm;
    out.set(rect.index, { xCm: Math.round(xCm * 1000) / 1000, yCm: Math.round(yCm * 1000) / 1000 });
  }
  return out;
}

/** Distribute rects with equal gaps along an axis (ends stay fixed). */
export function distributeRects(
  rects: ObjectRect[],
  axis: 'horizontal' | 'vertical',
): Map<number, { xCm: number; yCm: number }> {
  const out = new Map<number, { xCm: number; yCm: number }>();
  if (rects.length < 3) {
    for (const rect of rects) out.set(rect.index, { xCm: rect.xCm, yCm: rect.yCm });
    return out;
  }
  const sorted = [...rects].sort((a, b) => (axis === 'horizontal' ? a.xCm - b.xCm : a.yCm - b.yCm));
  const start = axis === 'horizontal' ? sorted[0]!.xCm : sorted[0]!.yCm;
  const last = sorted[sorted.length - 1]!;
  const end = axis === 'horizontal' ? last.xCm + last.widthCm : last.yCm + last.heightCm;
  const totalSize = sorted.reduce(
    (sum, rect) => sum + (axis === 'horizontal' ? rect.widthCm : rect.heightCm),
    0,
  );
  const gap = (end - start - totalSize) / (sorted.length - 1);
  let cursor = start;
  for (const rect of sorted) {
    const position = Math.round(cursor * 1000) / 1000;
    out.set(rect.index, {
      xCm: axis === 'horizontal' ? position : rect.xCm,
      yCm: axis === 'vertical' ? position : rect.yCm,
    });
    cursor += (axis === 'horizontal' ? rect.widthCm : rect.heightCm) + gap;
  }
  return out;
}

/** Rotate/flip helpers (presets + free angle share one path). */
export function rotateArrange(arrange: ObjectArrange, deltaDeg: number): ObjectArrange {
  return normalizeObjectArrange({ ...arrange, rotation: arrange.rotation + deltaDeg });
}
export function flipArrange(arrange: ObjectArrange, axis: 'horizontal' | 'vertical') {
  return normalizeObjectArrange({
    ...arrange,
    flipH: axis === 'horizontal' ? !arrange.flipH : arrange.flipH,
    flipV: axis === 'vertical' ? !arrange.flipV : arrange.flipV,
  });
}

/** Size with lock-aspect + relative-size resolution against a page box. */
export function resolveArrangeSize(
  arrange: ObjectArrange,
  natural: { widthCm: number; heightCm: number },
  pageBox: { widthCm: number; heightCm: number; marginCm: number },
): { widthCm: number; heightCm: number } {
  const relative = (size: RelativeSize | null, page: number) =>
    size
      ? ((size.relativeTo === 'page' ? page : page - pageBox.marginCm * 2) * size.percent) / 100
      : null;
  let widthCm =
    relative(arrange.relativeWidth, pageBox.widthCm) ?? arrange.widthCm ?? natural.widthCm;
  let heightCm =
    relative(arrange.relativeHeight, pageBox.heightCm) ?? arrange.heightCm ?? natural.heightCm;
  if (arrange.lockAspect && natural.widthCm > 0 && natural.heightCm > 0) {
    const ratio = natural.heightCm / natural.widthCm;
    if (arrange.widthCm || arrange.relativeWidth) heightCm = widthCm * ratio;
    else if (arrange.heightCm || arrange.relativeHeight) widthCm = heightCm / ratio;
  }
  return {
    widthCm: Math.round(widthCm * 1000) / 1000,
    heightCm: Math.round(heightCm * 1000) / 1000,
  };
}

export function arrangeCatalogue() {
  return {
    wraps: ARRANGE_WRAPS,
    wrapSides: WRAP_SIDES,
    horizontalRelativeTo: H_RELATIVE_TO,
    verticalRelativeTo: V_RELATIVE_TO,
    horizontalAligns: H_ALIGNS,
    verticalAligns: V_ALIGNS,
    objectKinds: ARRANGE_OBJECT_KINDS,
    positionPresets: POSITION_PRESETS,
    defaults: defaultObjectArrange(),
  };
}
