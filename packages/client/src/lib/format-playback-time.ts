export function formatPlaybackTime(sec: number, showMs = false): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const base =
    h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  if (!showMs) return base;
  return `${base}.${String(Math.floor((sec % 1) * 1000)).padStart(3, '0')}`;
}
