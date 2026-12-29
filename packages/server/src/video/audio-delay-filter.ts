export function audioDelayFilter(audioDelayMs: number): string | null {
  const ms = Math.min(60_000, Math.max(-60_000, Math.round(audioDelayMs)));
  if (ms === 0) return null;
  if (ms > 0) return `adelay=${ms}:all=1`;
  return `atrim=start=${(-ms / 1000).toFixed(3)},asetpts=PTS-STARTPTS`;
}
