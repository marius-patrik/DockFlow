import type { SnapshotOptions } from './video-snapshot';
import { even } from './video-snapshot-even';

/**
 * Output pixel size for a snapshot. 'original' keeps the (possibly
 * cropped) source size; 'display' scales to the displayed size,
 * preserving the source aspect inside the display box so the frame
 * is never stretched. Both dimensions are even for encoder safety.
 */
export function snapshotDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: SnapshotOptions,
): { width: number; height: number; scaleFilter: string | null } {
  const width = Math.max(2, Math.round(sourceWidth) || 2);
  const height = Math.max(2, Math.round(sourceHeight) || 2);
  if (options.resolution === 'original') {
    return { width, height, scaleFilter: null };
  }
  const scale = Math.min(options.displayWidth / width, options.displayHeight / height);
  const outWidth = even(width * scale);
  const outHeight = even(height * scale);
  return {
    width: outWidth,
    height: outHeight,
    scaleFilter:
      outWidth === width && outHeight === height
        ? null
        : `scale=${outWidth}:${outHeight}:flags=lanczos`,
  };
}
