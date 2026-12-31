export function mediaSessionPosition(input: {
  duration: number;
  position: number;
  rate: number;
}): { duration: number; playbackRate: number; position: number } | null {
  if (!Number.isFinite(input.duration) || input.duration <= 0) return null;
  const position = Number.isFinite(input.position)
    ? Math.min(Math.max(input.position, 0), input.duration)
    : 0;
  const playbackRate = Number.isFinite(input.rate) && input.rate > 0 ? input.rate : 1;
  return { duration: input.duration, playbackRate, position };
}
