/** Parse itunes:duration (HH:MM:SS, MM:SS, or plain seconds). */
export function parseFeedDuration(value: string | null): number | null {
  if (!value) return null;
  const parts = value.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p))) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}
