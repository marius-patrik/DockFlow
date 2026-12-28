import type { Rendition, VideoProbe } from './video-types';

const LADDER: Array<{ height: number; videoBitrate: number; audioBitrate: number }> = [
  { height: 1080, videoBitrate: 8_000_000, audioBitrate: 192_000 },
  { height: 720, videoBitrate: 4_000_000, audioBitrate: 160_000 },
  { height: 480, videoBitrate: 1_500_000, audioBitrate: 128_000 },
  { height: 360, videoBitrate: 800_000, audioBitrate: 96_000 },
  { height: 240, videoBitrate: 400_000, audioBitrate: 64_000 },
];
/** ABR ladder capped by source (and maxHeight), pure for smoke. */
export function ladderFor(probe: VideoProbe, maxHeight: number | null): Rendition[] {
  const v = probe.streams.find((x) => x.kind === 'video');
  const srcH = v?.height ?? 720;
  const srcW = v?.width ?? 1280;
  const cap = Math.min(srcH, maxHeight ?? srcH);
  const rungs = LADDER.filter((r) => r.height <= cap);
  const list = rungs.length
    ? rungs
    : [{ height: cap, videoBitrate: 800_000, audioBitrate: 96_000 }];
  // Always include source height as top rung when below 1080 and not a rung.
  if (cap < 1080 && !list.some((r) => r.height === cap))
    list.unshift({ height: cap, videoBitrate: 4_000_000, audioBitrate: 160_000 });
  return list.map((r, i) => ({
    id: `v${i}`,
    height: r.height,
    width: Math.max(2, Math.round((srcW * r.height) / srcH / 2) * 2),
    videoBitrate: r.videoBitrate,
    audioBitrate: r.audioBitrate,
  }));
}
