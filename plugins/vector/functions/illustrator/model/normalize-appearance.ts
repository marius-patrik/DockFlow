import { defaultStrokeStyle } from './default-stroke-style';
import { fillItem } from './fill-item';
import { newId } from './model-entities';
import type { Appearance, AppearanceItem, BlendMode, LiveEffect } from './model-types';
import { normalizePaint } from './normalize-paint';
import { solidPaint } from './solid-paint';
import { strokeItem } from './stroke-item';

export function normalizeAppearance(input: unknown): Appearance {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (Array.isArray(raw.items)) {
    return {
      opacity: typeof raw.opacity === 'number' ? raw.opacity : 1,
      effects: Array.isArray(raw.effects) ? (raw.effects as LiveEffect[]) : undefined,
      blendMode: (raw.blendMode as BlendMode | undefined) ?? undefined,
      isolateBlending: raw.isolateBlending === true ? true : undefined,
      knockoutGroup: raw.knockoutGroup === true ? true : undefined,
      knockout: raw.knockout === true ? true : undefined,
      stackOrder: Array.isArray(raw.stackOrder)
        ? (raw.stackOrder as unknown[]).filter((id): id is string => typeof id === 'string')
        : undefined,
      graphicStyleId: typeof raw.graphicStyleId === 'string' ? raw.graphicStyleId : undefined,
      items: (raw.items as AppearanceItem[]).map((item) => ({
        ...item,
        paint: normalizePaint(item.paint),
        id: item.id ?? newId(item.kind),
        opacity: item.opacity ?? 1,
        blendMode: item.blendMode ?? 'normal',
        visible: item.visible ?? true,
        stroke: item.kind === 'stroke' ? { ...defaultStrokeStyle(), ...item.stroke } : undefined,
      })),
    };
  }
  // Slice-1 flat appearance { fill, stroke, strokeWidth, opacity }.
  const items: AppearanceItem[] = [];
  if (typeof raw.stroke === 'string') {
    items.push(
      strokeItem(
        solidPaint(raw.stroke),
        typeof raw.strokeWidth === 'number' ? raw.strokeWidth : 1.5,
      ),
    );
  }
  if (typeof raw.fill === 'string') items.push(fillItem(solidPaint(raw.fill)));
  return { items, opacity: typeof raw.opacity === 'number' ? raw.opacity : 1 };
}
