import type { SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeTransition } from './normalize-transition';
import { transitionInfo } from './transition-info';

export function transitionSummary(t: SlideTransition): string {
  const n = normalizeTransition(t);
  if (n.kind === 'none') return 'None';
  const info = transitionInfo(n.kind);
  const bits = [info.label];
  if (info.options.includes('direction') || info.options.includes('directionDiag')) {
    bits.push(`from ${n.direction}`);
  }
  if (info.options.includes('orientation')) bits.push(n.orientation);
  if (info.options.includes('inOut')) bits.push(n.inOut);
  if (info.options.includes('shape')) bits.push(n.shape);
  if (n.throughBlack) bits.push('through black');
  bits.push(`${(n.durationMs / 1000).toFixed(2)}s`);
  if (n.sound !== 'none') bits.push(`sound: ${n.sound}`);
  return bits.join(' · ');
}
