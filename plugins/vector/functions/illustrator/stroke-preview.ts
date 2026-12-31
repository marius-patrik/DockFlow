import {
  blobOutline,
  type DrawingOptions,
  normalizeDrawingOptions,
  pencilSubpath,
  type StylusSample,
} from './drawing';
import type { StrokePreview, StrokePreviewKind } from './drawing-finish';
import { clamp } from './drawing-finish-clamp';
import { flattenSubpath, type Vec } from './model';
import { pencilWidthPoints } from './pencil-width-points';
import { variableWidthOutline } from './variable-width-outline';

/**
 * In-progress stroke preview with final appearance: Pencil/Paintbrush
 * show the variable-width outline of the fitted centreline in the
 * current stroke paint; Blob/Eraser show their exact nib outline.
 */
export function strokePreview(
  kind: StrokePreviewKind,
  points: Vec[],
  options: Partial<DrawingOptions> & { baseWidth?: number | undefined } = {},
  samples: StylusSample[] = [],
): StrokePreview {
  const opts = normalizeDrawingOptions({ ...options });
  const baseWidth = clamp(options.baseWidth ?? 2, 0.1, 1000);
  if (points.length < 2) return { outlines: [], centreline: null, widthPoints: [] };
  if (kind === 'blob' || kind === 'eraser') {
    return { outlines: [blobOutline(points, opts, samples)], centreline: null, widthPoints: [] };
  }
  const pressures = samples.map((s) => s.pressure ?? 0.5);
  const widthPoints = opts.pencilPressureWidth
    ? pencilWidthPoints(points, pressures, baseWidth, Math.max(opts.pressureVariation, 60))
    : [];
  const { subpath } = pencilSubpath(points, opts);
  const centrelinePts = flattenSubpath(subpath, 8);
  return {
    outlines: [variableWidthOutline(centrelinePts, widthPoints, baseWidth)],
    centreline: subpath,
    widthPoints,
  };
}
