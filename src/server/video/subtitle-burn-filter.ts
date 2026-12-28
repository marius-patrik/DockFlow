import { isBitmapSubtitle } from './is-bitmap-subtitle';
import type { VideoSession } from './video-session-state';

export function subtitleBurnFilter(
  session: VideoSession,
  subtitleIndex: number | null,
): string | null {
  if (subtitleIndex === null) return null;
  const stream = session.probe.streams.find((s) => s.index === subtitleIndex);
  if (!stream || stream.kind !== 'subtitle' || isBitmapSubtitle(stream.codec)) return null;
  const esc = session.absPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const si = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .findIndex((s) => s.index === subtitleIndex);
  return `subtitles='${esc}':si=${si}`;
}

/** Filter args for one snapshot frame honouring the §18 toggles. */
