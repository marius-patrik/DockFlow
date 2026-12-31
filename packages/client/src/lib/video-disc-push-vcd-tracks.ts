import type { DiscEntry, DiscTitle } from './video-disc';
import { base } from './video-disc-base';

export function pushVcdTracks(
  norm: Array<DiscEntry & { up: string }>,
  titles: DiscTitle[],
  pattern: RegExp,
): void {
  const tracks = norm.filter((e) => pattern.test(e.up)).sort((a, b) => a.up.localeCompare(b.up));
  const largest = tracks.reduce((m, e) => Math.max(m, e.sizeBytes), 0);
  tracks.forEach((e, i) => {
    titles.push({
      id: `track-${i + 1}`,
      kind: 'vcd-track',
      label: `Track ${i + 1} (${base(e.path)})`,
      files: [e.path],
      sizeBytes: e.sizeBytes,
      mainFeature: e.sizeBytes === largest && largest > 0,
      playable: true,
    });
  });
}
