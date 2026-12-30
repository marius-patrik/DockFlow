import type { WindowMinimizeEffect } from './resolve-window-minimize-effect';

/** Viewport rect of the window (source) or pinned button (target). */
export interface MinimizeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MinimizeKeyframeOptions {
  effect: Exclude<WindowMinimizeEffect, 'none'>;
  direction: 'minimize' | 'restore';
  source: MinimizeRect;
  /** Pinned-button rect to minimise into; null animates in place. */
  target: MinimizeRect | null;
  /** Final scale when animating in place (`--window-minimize-scale`). */
  finalScale: number;
  /** Peak genie skew in degrees (`--window-minimize-genie-skew`). */
  genieSkewDeg: number;
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function frame(
  offset: number,
  dx: number,
  dy: number,
  scaleX: number,
  scaleY: number,
  skewDeg: number,
  opacity: number,
): Keyframe {
  return {
    offset,
    transform:
      `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) ` +
      `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}) skewX(${skewDeg.toFixed(2)}deg)`,
    transformOrigin: 'center',
    opacity,
  };
}

/**
 * WAAPI keyframes for one minimize/restore (contract
 * .agents/notes/requirements/styling-minimize-effect.md). Scale shrinks uniformly
 * into the target centre (or in place); genie squeezes horizontally
 * first and skews toward the target, macOS-style. Restore is the
 * exact reverse of minimize. Degenerate rects stay finite.
 */
export function minimizeKeyframes(options: MinimizeKeyframeOptions): Keyframe[] {
  const sourceWidth = Math.max(1, options.source.width);
  const sourceHeight = Math.max(1, options.source.height);
  const inPlaceScale = clamp(options.finalScale, 0.01, 0.9);
  const dx = options.target
    ? options.target.x + options.target.width / 2 - (options.source.x + sourceWidth / 2)
    : 0;
  const dy = options.target
    ? options.target.y + options.target.height / 2 - (options.source.y + sourceHeight / 2)
    : 0;
  const targetScaleX = options.target
    ? clamp(options.target.width / sourceWidth, 0.01, 1)
    : inPlaceScale;
  const targetScaleY = options.target
    ? clamp(options.target.height / sourceHeight, 0.01, 1)
    : inPlaceScale;

  let frames: Keyframe[];
  if (options.effect === 'genie') {
    const skew = clamp(-dx / sourceWidth, -1, 1) * clamp(options.genieSkewDeg, 0, 30);
    frames = [
      frame(0, 0, 0, 1, 1, 0, 1),
      frame(
        0.45,
        dx * 0.35,
        dy * 0.25,
        Math.max(targetScaleX, targetScaleX ** 0.65),
        Math.max(targetScaleY, 0.72),
        skew,
        0.92,
      ),
      frame(1, dx, dy, targetScaleX, Math.max(targetScaleY, inPlaceScale), skew * 0.4, 0),
    ];
  } else {
    const finalScale = Math.min(targetScaleX, targetScaleY);
    frames = [
      frame(0, 0, 0, 1, 1, 0, 1),
      frame(0.55, dx * 0.55, dy * 0.55, Math.sqrt(finalScale), Math.sqrt(finalScale), 0, 0.85),
      frame(1, dx, dy, finalScale, finalScale, 0, 0),
    ];
  }

  if (options.direction === 'minimize') return frames;
  return frames
    .slice()
    .reverse()
    .map((keyframe) => ({ ...keyframe, offset: 1 - (keyframe.offset ?? 0) }));
}
