import { iconDefinition } from './icon-definition';
import { shapeDefinition } from './shape-definition';
import {
  type DocumentShape,
  HEX,
  SHAPE_EFFECTS,
  SHAPE_FILL_KINDS,
  SHAPE_OUTLINE_DASHES,
  SHAPE_STYLES,
} from './shapes';

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, number));
}

function colour(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function normalizeDocumentShape(input: unknown): DocumentShape {
  const raw = (input ?? {}) as Partial<DocumentShape>;
  const kind = raw.kind === 'icon' ? 'icon' : 'shape';
  const shapeId =
    kind === 'icon'
      ? iconDefinition(String(raw.shapeId ?? 'check')).id
      : shapeDefinition(String(raw.shapeId ?? 'rounded-rectangle')).id;
  const definition = kind === 'shape' ? shapeDefinition(shapeId) : null;
  const lineLike = definition?.open === true;
  return {
    kind,
    shapeId,
    text: String(raw.text ?? '').slice(0, 2000),
    widthCm: clamp(raw.widthCm, 0.3, 40, kind === 'icon' ? 2 : 6),
    heightCm: clamp(raw.heightCm, 0.3, 40, kind === 'icon' ? 2 : lineLike ? 1.2 : 3.6),
    rotation:
      (((typeof raw.rotation === 'number' && Number.isFinite(raw.rotation) ? raw.rotation : 0) %
        360) +
        360) %
      360,
    flipH: raw.flipH === true,
    flipV: raw.flipV === true,
    fill: colour(raw.fill, '#4472c4'),
    fillKind: oneOf(raw.fillKind, SHAPE_FILL_KINDS, lineLike || kind === 'icon' ? 'none' : 'solid'),
    gradientTo: colour(raw.gradientTo, '#2f5597'),
    outline: colour(raw.outline, kind === 'icon' ? '#262626' : '#2f5597'),
    outlineWidthPt: clamp(raw.outlineWidthPt, 0, 12, kind === 'icon' ? 2 : 1),
    outlineDash: oneOf(raw.outlineDash, SHAPE_OUTLINE_DASHES, 'solid'),
    arrowStart: raw.arrowStart === true || shapeId === 'double-arrow',
    arrowEnd: raw.arrowEnd === true || shapeId === 'arrow' || shapeId === 'double-arrow',
    effect: oneOf(raw.effect, SHAPE_EFFECTS, 'none'),
    styleId: SHAPE_STYLES.some((style) => style.id === raw.styleId) ? String(raw.styleId) : '',
    textDirection: raw.textDirection === 'vertical' ? 'vertical' : 'horizontal',
    textAlign: oneOf(raw.textAlign, ['left', 'center', 'right'] as const, 'center'),
    autofit: raw.autofit !== false,
    marginCm: clamp(raw.marginCm, 0, 2, 0.25),
    altText: String(raw.altText ?? '').slice(0, 500),
  };
}
