import type { MixtapeChapter, MixtapePlan, MixtapeTrack } from './music-creation';
import { finiteOr } from './music-creation-finite-or';
import { round3 } from './music-creation-round3';

/**
 * Plan a playlist-to-mixtape render: tracks concatenated, optionally
 * crossfaded (equal-power `acrossfade`) and loudness-normalised per
 * track, with chapter timings that account for the overlaps.
 */
export function planMixtape(
  tracks: MixtapeTrack[],
  options: { crossfadeSec: number; normalise: boolean },
): MixtapePlan {
  const usable = tracks.filter((track) => track.durationSec > 0.1);
  if (!usable.length) throw new Error('Mixtape needs at least one track with a duration');
  const shortest = Math.min(...usable.map((track) => track.durationSec));
  const crossfadeSec =
    usable.length > 1
      ? round3(Math.min(Math.max(0, finiteOr(options.crossfadeSec, 0)), shortest / 2, 30))
      : 0;

  const chapters: MixtapeChapter[] = [];
  let cursor = 0;
  usable.forEach((track, index) => {
    const startSec = round3(cursor);
    const endSec = round3(cursor + track.durationSec);
    chapters.push({ index, title: track.title, artist: track.artist, startSec, endSec });
    cursor = endSec - (index < usable.length - 1 ? crossfadeSec : 0);
  });
  const totalSec = chapters[chapters.length - 1]?.endSec ?? 0;

  const prep = usable.map((_, index) => {
    const chain = ['aresample=44100', 'aformat=sample_fmts=fltp:channel_layouts=stereo'];
    if (options.normalise) chain.push('loudnorm=I=-14:TP=-1:LRA=11');
    return `[${index}:a]${chain.join(',')}[a${index}]`;
  });
  const joins: string[] = [];
  if (usable.length === 1) {
    joins.push('[a0]anull[out]');
  } else if (crossfadeSec > 0) {
    let current = 'a0';
    for (let index = 1; index < usable.length; index += 1) {
      const label = index === usable.length - 1 ? 'out' : `x${index}`;
      joins.push(`[${current}][a${index}]acrossfade=d=${crossfadeSec}:c1=qsin:c2=qsin[${label}]`);
      current = label;
    }
  } else {
    const inputs = usable.map((_, index) => `[a${index}]`).join('');
    joins.push(`${inputs}concat=n=${usable.length}:v=0:a=1[out]`);
  }
  return { chapters, totalSec, crossfadeSec, filterComplex: [...prep, ...joins].join(';') };
}
