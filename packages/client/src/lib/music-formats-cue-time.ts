export function cueTime(value: string): number | null {
  const match = value.trim().match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
  if (!match) return null;
  const [, minutes, seconds, frames] = match;
  return (Number(minutes) * 60 + Number(seconds)) * 1000 + Math.round((Number(frames) / 75) * 1000);
}
