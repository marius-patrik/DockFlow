/** Part 2 of 2 — split from ../slide-animations.ts; entry re-exports all parts. */
import type { Slide, SlideAnimationEntry, SlideShape } from '../slide-model';
import { animationEffectInfo, normalizeAnimationEntry, animationPane } from './part-01';

export function defaultPathPoints(kind: string): { x: number; y: number }[] {
  const ring = (n: number, r: number, phase = -Math.PI / 2) =>
    Array.from({ length: n }, (_, i) => {
      const a = phase + (i / n) * Math.PI * 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  switch (kind) {
    case 'path-line-down':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
      ];
    case 'path-line-right':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ];
    case 'path-line-diagonal':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-arc-down':
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-arc-left':
      return [
        { x: 0, y: 0 },
        { x: -1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-right':
      return [
        { x: 0, y: 0 },
        { x: 1.4, y: 1 },
        { x: 0, y: 2 },
      ];
    case 'path-arc-up':
      return [
        { x: 0, y: 0 },
        { x: 1, y: -1.4 },
        { x: 2, y: 0 },
      ];
    case 'path-turn-down':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-right':
      return [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
        { x: 2, y: 2 },
      ];
    case 'path-turn-up':
      return [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: -2 },
      ];
    case 'path-circle':
      return ring(12, 1.2);
    case 'path-square':
      return [
        { x: -1, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ];
    case 'path-trapezoid':
      return [
        { x: -0.6, y: -1 },
        { x: 0.6, y: -1 },
        { x: 1.2, y: 1 },
        { x: -1.2, y: 1 },
      ];
    case 'path-heart':
      return ring(16, 1.1).map((p) => ({ x: p.x, y: p.y - Math.abs(p.x) * 0.35 }));
    case 'path-diamond':
      return [
        { x: 0, y: -1.4 },
        { x: 1, y: 0 },
        { x: 0, y: 1.4 },
        { x: -1, y: 0 },
      ];
    case 'path-hexagon':
      return ring(6, 1.2);
    case 'path-pentagon':
      return ring(5, 1.2);
    case 'path-star':
      return Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? 1.3 : 0.55;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });
    case 'path-loop':
      return ring(10, 0.9);
    case 'path-figure-8':
      return Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { x: Math.sin(a) * 1.4, y: Math.sin(a) * Math.cos(a) * 1.6 };
      });
    default:
      return [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 0 },
      ];
  }
}

export function pathPointsOf(entry: SlideAnimationEntry): { x: number; y: number }[] {
  const points =
    entry.pathPoints.length >= 2 ? entry.pathPoints : defaultPathPoints(entry.pathKind);
  return entry.pathReversed ? [...points].reverse() : points;
}

export function motionPathSvg(entry: SlideAnimationEntry, scalePxPerIn = 96): string {
  const points = pathPointsOf(entry);
  const d = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${(p.x * scalePxPerIn).toFixed(1)} ${(p.y * scalePxPerIn).toFixed(1)}`,
    )
    .join(' ');
  return entry.pathClosed ? `${d} Z` : d;
}

export function motionPathLengthIn(entry: SlideAnimationEntry): number {
  const points = pathPointsOf(entry);
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as { x: number; y: number };
    const b = points[i] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (entry.pathClosed && points.length > 2) {
    const a = points[points.length - 1] as { x: number; y: number };
    const b = points[0] as { x: number; y: number };
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

export type PathEditOp =
  | { op: 'move'; index: number; x: number; y: number }
  | { op: 'add'; afterIndex: number; x: number; y: number }
  | { op: 'remove'; index: number }
  | { op: 'reverse' }
  | { op: 'toggleClosed' }
  | { op: 'toggleOriginLocked' };

export function editMotionPath(entry: SlideAnimationEntry, edit: PathEditOp): SlideAnimationEntry {
  const points = [...pathPointsOf(entry)];
  if (edit.op === 'reverse') return { ...entry, pathReversed: !entry.pathReversed };
  if (edit.op === 'toggleClosed') return { ...entry, pathClosed: !entry.pathClosed };
  if (edit.op === 'toggleOriginLocked')
    return { ...entry, pathOriginLocked: !entry.pathOriginLocked };
  if (edit.op === 'move' && points[edit.index]) points[edit.index] = { x: edit.x, y: edit.y };
  if (edit.op === 'add')
    points.splice(Math.min(edit.afterIndex + 1, points.length), 0, { x: edit.x, y: edit.y });
  if (edit.op === 'remove' && points.length > 2) points.splice(edit.index, 1);
  return normalizeAnimationEntry({ ...entry, pathPoints: points, pathReversed: false });
}

/** CSS keyframes per motion template; exit reverses entrance. */
export function keyframesFor(
  motion: string,
  direction: string,
): { from: string; mid?: string; to: string } {
  const dx = direction === 'left' ? 60 : direction === 'right' ? -60 : 0;
  const dy = direction === 'top' ? 60 : direction === 'bottom' || direction === 'none' ? -60 : 0;
  switch (motion) {
    case 'appear':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fade':
      return { from: 'opacity:0', to: 'opacity:1' };
    case 'fly':
    case 'crawl':
      return {
        from: `opacity:0;transform:translate(${dx || 0}%,${dy}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'float':
      return {
        from: `opacity:0;transform:translate(${dx / 3}%,${dy / 3}%)`,
        to: 'opacity:1;transform:translate(0,0)',
      };
    case 'split':
      return {
        from: `clip-path:inset(${direction === 'vertical' ? '50% 0 50% 0' : '0 50% 0 50%'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'wipe':
      return {
        from: `clip-path:inset(0 ${direction === 'left' ? '0 0 100%' : '100% 0 0'})`,
        to: 'clip-path:inset(0 0 0 0)',
      };
    case 'shape-clip':
      return { from: 'clip-path:circle(0% at 50% 50%)', to: 'clip-path:circle(75% at 50% 50%)' };
    case 'wheel':
      return {
        from: 'opacity:0;transform:rotate(-90deg) scale(0.6)',
        to: 'opacity:1;transform:none',
      };
    case 'bars':
    case 'strips':
    case 'checker':
      return { from: 'opacity:0;filter:blur(6px)', to: 'opacity:1;filter:none' };
    case 'grow':
      return {
        from: 'opacity:0;transform:scale(0.4) rotate(-30deg)',
        to: 'opacity:1;transform:none',
      };
    case 'zoom':
    case 'faded-zoom':
      return {
        from: `opacity:0;transform:scale(${direction === 'out' ? 1.8 : 0.3})`,
        to: 'opacity:1;transform:none',
      };
    case 'swivel':
      return { from: 'opacity:0;transform:rotateY(90deg)', to: 'opacity:1;transform:none' };
    case 'bounce':
      return {
        from: 'opacity:0;transform:translateY(-120%)',
        mid: 'opacity:1;transform:translateY(8%)',
        to: 'opacity:1;transform:none',
      };
    case 'peek':
      return {
        from: `opacity:0;transform:translate(${dx / 2}%,${dy / 2}%) scale(0.8)`,
        to: 'opacity:1;transform:none',
      };
    case 'stretch':
      return {
        from: `opacity:0;transform:scale${direction === 'vertical' ? 'Y' : 'X'}(0.1)`,
        to: 'opacity:1;transform:none',
      };
    case 'wedge':
      return {
        from: 'clip-path:polygon(50% 50%,50% 0,50% 0)',
        to: 'clip-path:polygon(50% 50%,-50% 0,150% 0,150% 100%,-50% 100%)',
      };
    case 'dissolve':
      return { from: 'opacity:0;filter:contrast(2) blur(3px)', to: 'opacity:1;filter:none' };
    case 'flash':
      return {
        from: 'opacity:0',
        mid: 'opacity:1;filter:brightness(2)',
        to: 'opacity:1;filter:none',
      };
    case 'pinwheel':
    case 'spiral':
      return {
        from: 'opacity:0;transform:rotate(-360deg) scale(0.2)',
        to: 'opacity:1;transform:none',
      };
    case 'rise':
    case 'ascend':
      return { from: 'opacity:0;transform:translateY(40%)', to: 'opacity:1;transform:none' };
    case 'revolve':
      return {
        from: 'opacity:0;transform:rotate(180deg) scale(0.5)',
        to: 'opacity:1;transform:none',
      };
    case 'sling':
    case 'glide':
    case 'wind':
      return {
        from: `opacity:0;transform:translate(${dx || -80}%,0) skewX(-12deg)`,
        to: 'opacity:1;transform:none',
      };
    case 'thread':
    case 'curve':
    case 'boomerang':
      return {
        from: 'opacity:0;transform:translate(-40%,30%) rotate(-20deg)',
        mid: 'opacity:1;transform:translate(10%,-10%) rotate(6deg)',
        to: 'opacity:1;transform:none',
      };
    case 'unfold':
      return { from: 'opacity:0;transform:rotateX(90deg)', to: 'opacity:1;transform:none' };
    case 'credits':
      return { from: 'opacity:0;transform:translateY(80%)', to: 'opacity:1;transform:none' };
    case 'waterfall':
      return {
        from: 'opacity:0;transform:translateY(-60%) scaleY(1.4)',
        to: 'opacity:1;transform:none',
      };
    case 'pulse':
      return { from: 'transform:scale(1)', mid: 'transform:scale(1.15)', to: 'transform:scale(1)' };
    case 'teeter':
      return {
        from: 'transform:rotate(0)',
        mid: 'transform:rotate(4deg)',
        to: 'transform:rotate(0)',
      };
    case 'spin':
      return {
        from: 'transform:rotate(0)',
        to: `transform:rotate(${direction === 'counterclockwise' ? -360 : 360}deg)`,
      };
    case 'transparency':
      return { from: 'opacity:1', mid: 'opacity:0.4', to: 'opacity:1' };
    case 'color':
    case 'brush':
      return {
        from: 'filter:hue-rotate(0)',
        mid: 'filter:hue-rotate(90deg) saturate(2)',
        to: 'filter:none',
      };
    case 'darken':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(0.6)' };
    case 'lighten':
      return { from: 'filter:brightness(1)', to: 'filter:brightness(1.5)' };
    case 'desaturate':
      return { from: 'filter:saturate(1)', to: 'filter:saturate(0)' };
    case 'wave':
      return {
        from: 'transform:translateY(0)',
        mid: 'transform:translateY(-6%) rotate(2deg)',
        to: 'transform:none',
      };
    case 'shimmer':
      return { from: 'filter:brightness(1)', mid: 'filter:brightness(1.8)', to: 'filter:none' };
    case 'flicker':
      return { from: 'opacity:1', mid: 'opacity:0.2', to: 'opacity:1' };
    default:
      return { from: 'opacity:0', to: 'opacity:1' };
  }
}

export interface ShapePlayback {
  visible: boolean;
  dimmed: boolean;
  /** CSS animation shorthand for the currently-running group. */
  animation?: string;
  keyframes: string;
  offsetPath?: string;
}

/** Playback state of one shape at a present click step. Step 0 =
 * before first click; group g effects run when step reaches g. */
export function shapePlayback(
  slide: Slide,
  shape: SlideShape,
  step: number,
  scalePxPerIn = 96,
): ShapePlayback {
  const rows = animationPane(slide).filter((r) => r.shapeId === shape.id);
  let visible = true;
  let dimmed = false;
  let animation: string | undefined;
  let keyframes = '';
  let offsetPath: string | undefined;
  for (const row of rows) {
    const { entry } = row;
    const group = row.clickGroup;
    const started = group >= 0 && step >= group;
    const running = group >= 0 && step === group;
    if (entry.category === 'entrance' && group > 0 && !started) visible = false;
    if (entry.category === 'exit' && started) visible = false;
    if (started && entry.afterEffect === 'dim') dimmed = true;
    if (started && entry.afterEffect === 'hide-after' && !running) visible = false;
    if (running || (group === 0 && step === 0)) {
      const info = animationEffectInfo(entry.category, entry.effect);
      const name = `slide-anim-${entry.id.replace(/[^a-zA-Z0-9-]/g, '')}`;
      if (entry.category === 'path') {
        offsetPath = `path("${motionPathSvg(entry, scalePxPerIn)}")`;
        keyframes += `@keyframes ${name}{from{offset-distance:0%}to{offset-distance:100%}}`;
      } else {
        const frames = keyframesFor(info?.motion ?? 'fade', entry.direction);
        const exit = entry.category === 'exit';
        const from = exit ? frames.to : frames.from;
        const to = exit ? frames.from : frames.to;
        keyframes += `@keyframes ${name}{from{${from}}${frames.mid ? `60%{${frames.mid}}` : ''}to{${to}}}`;
      }
      const iterations =
        entry.repeatCount === -1 || entry.repeatCount === -2
          ? 'infinite'
          : entry.repeatCount > 0
            ? String(entry.repeatCount + 1)
            : '1';
      const easing = entry.bounceEnd
        ? 'cubic-bezier(0.34,1.8,0.64,1)'
        : entry.smoothStartPct > 0 && entry.smoothEndPct > 0
          ? 'ease-in-out'
          : entry.smoothStartPct > 0
            ? 'ease-in'
            : 'ease-out';
      animation = `${name} ${entry.durationMs}ms ${easing} ${entry.delayMs}ms ${iterations} ${entry.autoReverse ? 'alternate' : 'normal'} both`;
    }
  }
  return {
    visible,
    dimmed,
    ...(animation ? { animation } : {}),
    keyframes,
    ...(offsetPath ? { offsetPath } : {}),
  };
}

export function animationSummary(entry: SlideAnimationEntry): string {
  const info = animationEffectInfo(entry.category, entry.effect);
  const start =
    entry.start === 'on-click'
      ? 'On click'
      : entry.start === 'with-previous'
        ? 'With previous'
        : 'After previous';
  return `${info?.label ?? entry.effect} · ${start} · ${(entry.durationMs / 1000).toFixed(2)}s`;
}
