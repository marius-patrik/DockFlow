import {
  type AnimationCategory,
  newAnimationEntry,
  normalizeAnimationEntry,
  withAnimations,
} from '@dockflow/plugin-slide/functions/slide-animations';
import type { SlideAnimationEntry, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { effectForPreset } from './animation-preset-ids';

/** Parse preset effects back into the animations list (slice 17):
 * multiple per shape, category from presetClass, duration/delay. */
export function parseAnimations(xml: string, shapes: SlideShape[], spids: number[]): void {
  const timing = xml.match(/<p:timing>([\s\S]*?)<\/p:timing>/)?.[1];
  if (!timing) return;
  const byShape = new Map<string, SlideAnimationEntry[]>();
  for (const m of timing.matchAll(
    /presetID="(\d+)"[^>]*presetClass="(entr|emph|exit|path)"[^>]*nodeType="(clickEffect|withEffect|afterEffect)"[\s\S]*?<p:spTgt spid="(\d+)"/g,
  )) {
    const index = spids.indexOf(Number(m[4]));
    const shape = shapes[index];
    if (!shape) continue;
    const found = effectForPreset(m[2] as string, Number(m[1]));
    const category = (found?.category ?? 'entrance') as AnimationCategory;
    const effect = found?.effect ?? 'fade';
    const dur = m[0]
      .match(/dur="(\d+)"/g)
      ?.at(-1)
      ?.match(/\d+/)?.[0];
    const delay = m[0].match(/<p:cond delay="(\d+)"/)?.[1];
    const entry = normalizeAnimationEntry({
      ...newAnimationEntry(category, effect),
      id: `${shape.id}-pptx-${(byShape.get(shape.id) ?? []).length}`,
      start:
        m[3] === 'clickEffect'
          ? 'on-click'
          : m[3] === 'afterEffect'
            ? 'after-previous'
            : 'with-previous',
      durationMs: Number(dur ?? 500),
      delayMs: Number(delay ?? 0),
    });
    byShape.set(shape.id, [...(byShape.get(shape.id) ?? []), entry]);
  }
  for (const [shapeId, list] of byShape) {
    const index = shapes.findIndex((s) => s.id === shapeId);
    const shape = shapes[index];
    if (shape) shapes[index] = withAnimations(shape, list);
  }
}
