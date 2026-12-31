import { geometryFilters } from '@dockflow/client/lib/geometry-filters';
import { snapshotDimensions } from '@dockflow/client/lib/snapshot-dimensions';
import { DEFAULT_EFFECTS, type DisplayState } from '@dockflow/client/lib/video-display';
import type { SnapshotOptions } from '@dockflow/client/lib/video-snapshot';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import type { VideoSession } from './session-store';
import { subtitleBurnFilter } from './snapshot-subtitle-burn-filter';
import { videoFilterGraph } from './video-filter-graph';
import type { VideoOptions } from './video-types';

/** Filter args for one snapshot frame honouring the §18 toggles. */
export function snapshotFilterArgs(
  session: VideoSession,
  display: DisplayState,
  options: SnapshotOptions,
  subtitleIndex: number | null,
): string[] {
  const video = session.probe.streams.find((s) => s.kind === 'video');
  const videoIndex = video?.index ?? 0;
  const effectiveOptions: VideoOptions = options.includeAdjustments
    ? session.options
    : {
        ...session.options,
        adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
        effects: DEFAULT_EFFECTS,
        deinterlace: 'off',
      };
  const extra: string[] = [];
  if (options.includeCrop) extra.push(...geometryFilters(display));
  const burn = options.includeSubtitles ? subtitleBurnFilter(session, subtitleIndex) : null;
  if (burn) extra.push(burn);
  const dims = snapshotDimensions(video?.width ?? 1280, video?.height ?? 720, options);
  if (dims.scaleFilter) extra.push(dims.scaleFilter);
  const bitmapBurn =
    options.includeSubtitles &&
    subtitleIndex !== null &&
    isBitmapSubtitle(session.probe.streams.find((s) => s.index === subtitleIndex)?.codec ?? '');
  const built = videoFilterGraph(
    effectiveOptions,
    null,
    `0:${videoIndex}`,
    options.includeAdjustments ? (session.logoAbsPath ?? null) : null,
    extra,
    bitmapBurn ? 'preburn' : 'vout',
  );
  // JPEG needs full-range YUV; limited-range yuv420p trips mjpeg
  // strict compliance on some frames (burst at t=0).
  const finalFormat = options.format === 'jpeg' ? 'format=yuvj420p' : 'format=rgb24';
  if (bitmapBurn) {
    const graph =
      'vf' in built
        ? `[0:${videoIndex}]${built.vf}[preburn];[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`
        : `${built.complex};[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`;
    return ['-filter_complex', graph, '-map', '[vout]'];
  }
  return 'complex' in built
    ? ['-filter_complex', `${built.complex};[vout]${finalFormat}[snapout]`, '-map', '[snapout]']
    : ['-vf', `${built.vf},${finalFormat}`, '-map', `0:${videoIndex}`];
}
