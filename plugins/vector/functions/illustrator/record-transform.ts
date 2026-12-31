import type { LastTransform } from './transform-again';
import { finite } from './transform-again-finite';
import { validSpec } from './transform-again-valid-spec';
import type { DialogTransform, DialogTransformOptions } from './transform-system';

/**
 * Record a dialog transform for Transform Again. Returns null for a
 * no-op/invalid transform so Ctrl+D never repeats nothing silently.
 */
export function recordTransform(
  spec: DialogTransform,
  options: DialogTransformOptions = {},
): LastTransform | null {
  if (!validSpec(spec)) return null;
  if (options.pivot && !finite(options.pivot.x, options.pivot.y)) return null;
  return {
    spec,
    copy: options.copy ?? false,
    scaleStrokes: options.scaleStrokes ?? false,
    transformFills: options.transformFills ?? true,
    pivotMode: options.pivot ? 'absolute' : 'reference',
    pivot: options.pivot ? { x: options.pivot.x, y: options.pivot.y } : undefined,
    referencePoint: options.referencePoint ?? 4,
  };
}
