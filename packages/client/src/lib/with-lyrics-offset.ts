export function withLyricsOffset(
  offsets: Record<string, number>,
  key: string,
  offsetMs: number,
): Record<string, number> {
  const next = { ...offsets };
  const clamped = Math.min(30_000, Math.max(-30_000, Math.round(offsetMs)));
  if (clamped === 0) delete next[key];
  else next[key] = clamped;
  return next;
}
