/** Parse ffmpeg -progress pipe output chunk for out_time. */
export function parseProgressSec(chunk: string): number | null {
  const m = /out_time_ms=(\d+)/.exec(chunk) ?? /out_time=(\d+):(\d+):([\d.]+)/.exec(chunk);
  if (!m) return null;
  if (m.length === 2) return Number(m[1]) / 1_000_000;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
