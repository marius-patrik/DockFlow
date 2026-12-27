import type { SlideShape } from '../../lib/slide-model';
import { ANIMATION_PRESET_IDS } from './animation-preset-ids';

export function parseAnimations(xml: string, shapes: SlideShape[], spids: number[]): void {
  const timing = xml.match(/<p:timing>([\s\S]*?)<\/p:timing>/)?.[1];
  if (!timing) return;
  const byPreset = Object.fromEntries(Object.entries(ANIMATION_PRESET_IDS).map(([k, v]) => [v, k]));
  for (const m of timing.matchAll(
    /presetID="(\d+)"[^>]*nodeType="(clickEffect|withEffect|afterEffect)"[\s\S]*?<p:spTgt spid="(\d+)"/g,
  )) {
    const index = spids.indexOf(Number(m[3]));
    const shape = shapes[index];
    if (!shape) continue;
    const dur = m[0].match(/<p:animEffect[^>]*>[\s\S]*?dur="(\d+)"/)?.[1];
    shape.animation = {
      effect: (byPreset[Number(m[1])] ?? 'fade') as SlideShape['animation']['effect'],
      start:
        m[2] === 'clickEffect'
          ? 'on-click'
          : m[2] === 'afterEffect'
            ? 'after-previous'
            : 'with-previous',
      durationMs: Number(dur ?? 500),
      delayMs: 0,
    };
  }
}
