import type { TimeshiftBufferStats } from './video-recording';

/** Human readout: "12:34 buffered · 48.2 MB · up to 12:34 behind live". */
export function describeTimeshiftBuffer(stats: TimeshiftBufferStats): string {
  const clock = (sec: number) => {
    const whole = Math.floor(sec);
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const s = whole % 60;
    const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
  };
  const mb = (stats.sizeBytes / 1_000_000).toFixed(1);
  return `${clock(stats.bufferedSec)} buffered · ${mb} MB · up to ${clock(stats.maxBehindLiveSec)} behind live`;
}

/* ---------------- Recording filename pattern ---------------- */
