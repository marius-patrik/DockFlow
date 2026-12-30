import type { SlideTransition, TransitionKind } from '@dockflow/plugin-slide/functions/slide-model';
import { normalizeTransition } from './normalize-transition';
import { DIR_VECTOR, type TransitionPlan } from './slide-transitions';
import { transitionInfo } from './transition-info';

function keyframesFor(t: SlideTransition): string {
  const [dx, dy] = DIR_VECTOR[t.direction];
  const pct = (v: number) => `${v * 100}%`;
  const horiz = t.orientation === 'horizontal';
  switch (t.kind) {
    case 'fade':
    case 'dissolve':
    case 'dynamicContent':
      return t.throughBlack
        ? 'from{opacity:0;filter:brightness(0)}50%{opacity:.5;filter:brightness(0)}to{opacity:1;filter:none}'
        : 'from{opacity:0}to{opacity:1}';
    case 'appear':
    case 'cut':
    case 'flashOnce':
      return t.throughBlack
        ? '0%{opacity:0}45%{opacity:0}55%{opacity:1}to{opacity:1}'
        : 'from{opacity:0}to{opacity:1}';
    case 'push':
    case 'reveal':
    case 'pan':
    case 'conveyor':
    case 'gallery':
      return `from{transform:translate(${pct(dx)},${pct(dy)});opacity:.6}to{transform:none;opacity:1}`;
    case 'cover':
    case 'uncover':
      return `from{transform:translate(${pct(dx * 0.5)},${pct(dy * 0.5)});clip-path:inset(${dy > 0 ? '100% 0 0 0' : dy < 0 ? '0 0 100% 0' : dx > 0 ? '0 0 0 100%' : '0 100% 0 0'})}to{transform:none;clip-path:inset(0 0 0 0)}`;
    case 'wipe':
    case 'glitter':
    case 'ripple':
      return `from{clip-path:inset(${dy > 0 ? '100% 0 0 0' : dy < 0 ? '0 0 100% 0' : dx > 0 ? '0 0 0 100%' : '0 100% 0 0'});opacity:.7}to{clip-path:inset(0 0 0 0);opacity:1}`;
    case 'split':
      return horiz
        ? t.inOut === 'out'
          ? 'from{clip-path:inset(50% 0 50% 0)}to{clip-path:inset(0 0 0 0)}'
          : 'from{clip-path:inset(0 0 0 0);opacity:.4}to{clip-path:inset(0 0 0 0);opacity:1}'
        : 'from{clip-path:inset(0 50% 0 50%)}to{clip-path:inset(0 0 0 0)}';
    case 'randomBars':
    case 'blinds':
    case 'checkerboard':
    case 'honeycomb':
    case 'shred':
      return horiz
        ? 'from{clip-path:inset(0 0 100% 0);filter:contrast(1.4)}to{clip-path:inset(0 0 0 0);filter:none}'
        : 'from{clip-path:inset(0 100% 0 0);filter:contrast(1.4)}to{clip-path:inset(0 0 0 0);filter:none}';
    case 'shape':
    case 'box':
    case 'window':
      return t.shape === 'diamond'
        ? 'from{clip-path:polygon(50% 50%,50% 50%,50% 50%,50% 50%)}to{clip-path:polygon(50% -50%,150% 50%,50% 150%,-50% 50%)}'
        : t.shape === 'plus'
          ? 'from{clip-path:inset(45% 45% 45% 45%)}to{clip-path:inset(0 0 0 0)}'
          : 'from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(75% at 50% 50%)}';
    case 'clock':
      return `from{clip-path:polygon(50% 50%,50% 0,50% 0)}to{clip-path:polygon(50% 50%,50% 0,150% 0,150% 150%,-50% 150%,-50% -50%,50% -50%)}`;
    case 'zoom':
      return t.inOut === 'in'
        ? 'from{transform:scale(1.6);opacity:0}to{transform:scale(1);opacity:1}'
        : 'from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}';
    case 'flip':
    case 'cube':
    case 'doors':
    case 'switch':
      return `from{transform:perspective(1200px) rotateY(${dx >= 0 ? -70 : 70}deg);opacity:.3}to{transform:none;opacity:1}`;
    case 'rotate':
    case 'vortex':
    case 'ferrisWheel':
    case 'orbit':
      return `from{transform:rotate(${dx >= 0 ? -24 : 24}deg) scale(.8);opacity:0}to{transform:none;opacity:1}`;
    case 'morph':
      return 'from{opacity:.4;transform:scale(.98)}to{opacity:1;transform:none}';
    default:
      return 'from{opacity:0}to{opacity:1}';
  }
}

export function transitionPlan(
  raw: SlideTransition,
  opts: { reducedMotion?: boolean } = {},
): TransitionPlan {
  const t = normalizeTransition(raw);
  if (t.kind === 'none' || t.durationMs <= 0) {
    return { animation: '', keyframes: '', durationMs: 0, degraded: false, effectiveKind: 'none' };
  }
  const info = transitionInfo(t.kind);
  if (opts.reducedMotion && info.heavy) {
    const fade = { ...t, kind: 'fade' as TransitionKind, throughBlack: false };
    return {
      animation: 'slide-tr-fade',
      keyframes: `@keyframes slide-tr-fade{${keyframesFor(fade)}}`,
      durationMs: Math.min(t.durationMs, 300),
      degraded: true,
      effectiveKind: 'fade',
    };
  }
  const name = `slide-tr-${t.kind}`;
  return {
    animation: name,
    keyframes: `@keyframes ${name}{${keyframesFor(t)}}`,
    durationMs: t.kind === 'cut' || t.kind === 'appear' ? Math.min(t.durationMs, 1) : t.durationMs,
    degraded: false,
    effectiveKind: t.kind,
  };
}
