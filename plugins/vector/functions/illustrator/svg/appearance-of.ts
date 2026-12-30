import {
  type Appearance,
  BLEND_MODES,
  type BlendMode,
  fillItem,
  type Paint,
  solidPaint,
  strokeItem,
} from '../model';
import { num } from './num';
import { paintOf } from './paint-of';

export function appearanceOf(
  a: Record<string, string>,
  parent: Appearance,
  defs: Map<string, Paint>,
): Appearance {
  const style: Record<string, string> = {};
  for (const part of (a.style ?? '').split(';')) {
    const [k, v] = part.split(':');
    if (k && v) style[k.trim()] = v.trim();
  }
  const pick = (k: string) => a[k] ?? style[k];
  const parentFill = parent.items.find((i) => i.kind === 'fill');
  const parentStroke = parent.items.find((i) => i.kind === 'stroke');
  const fill = paintOf(pick('fill'), defs) ?? parentFill?.paint ?? solidPaint('#000000');
  const stroke = paintOf(pick('stroke'), defs) ?? parentStroke?.paint ?? { type: 'none' as const };
  const blend = pick('mix-blend-mode') as BlendMode | undefined;
  const blendMode = blend && BLEND_MODES.includes(blend) ? blend : 'normal';
  const items = [];
  if (stroke.type !== 'none') {
    const item = strokeItem(stroke, num(pick('stroke-width'), parentStroke?.stroke?.weight ?? 1));
    item.opacity = num(pick('stroke-opacity'), 1);
    item.blendMode = blendMode;
    if (item.stroke) {
      const cap = pick('stroke-linecap');
      const join = pick('stroke-linejoin');
      item.stroke = {
        ...item.stroke,
        cap:
          cap === 'round' || cap === 'square'
            ? cap === 'square'
              ? 'projecting'
              : 'round'
            : 'butt',
        join: join === 'round' || join === 'bevel' ? join : 'miter',
        miterLimit: num(pick('stroke-miterlimit'), 4),
        dash: (pick('stroke-dasharray') ?? '')
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number)
          .filter((v) => Number.isFinite(v)),
        dashOffset: num(pick('stroke-dashoffset')),
      };
    }
    items.push(item);
  }
  if (fill.type !== 'none') {
    const item = fillItem(fill);
    item.opacity = num(pick('fill-opacity'), 1);
    item.blendMode = blendMode;
    items.push(item);
  }
  return { items, opacity: num(pick('opacity'), parent.opacity) };
}
