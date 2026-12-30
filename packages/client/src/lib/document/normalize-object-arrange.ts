import {
  ARRANGE_WRAPS,
  H_ALIGNS,
  H_RELATIVE_TO,
  type ObjectArrange,
  type RelativeSize,
  V_ALIGNS,
  V_RELATIVE_TO,
  WRAP_SIDES,
  type WrapPoint,
} from './arrange';
import { clamp } from './arrange-clamp';
import { oneOf } from './arrange-one-of';
import { defaultObjectArrange } from './default-object-arrange';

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
