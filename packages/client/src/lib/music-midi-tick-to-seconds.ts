import {
  DEFAULT_MICROSECONDS_PER_QUARTER,
  type MidiFile,
} from '@dockflow/plugin-music/functions/music-midi';

/** Seconds at a tick through the file's tempo map (PPQ) or SMPTE rate. */
export function tickToSeconds(
  file: MidiFile,
  tempos: Array<{ tick: number; usPerQuarter: number }>,
) {
  return (tick: number): number => {
    if (file.smpte) {
      return tick / (file.smpte.framesPerSecond * file.smpte.ticksPerFrame);
    }
    const ppq = file.ticksPerQuarter ?? 480;
    let seconds = 0;
    let lastTick = 0;
    let usPerQuarter = DEFAULT_MICROSECONDS_PER_QUARTER;
    for (const tempo of tempos) {
      if (tempo.tick >= tick) break;
      seconds += ((tempo.tick - lastTick) * usPerQuarter) / ppq / 1_000_000;
      lastTick = tempo.tick;
      usPerQuarter = tempo.usPerQuarter;
    }
    return seconds + ((tick - lastTick) * usPerQuarter) / ppq / 1_000_000;
  };
}
