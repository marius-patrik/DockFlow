export function planStreamRecording(input: {
  stationName: string;
  streamUrl: string;
  startsAt: string;
  durationMin: number;
  format?: string | undefined;
}) {
  const errors: string[] = [];
  let url: URL | null = null;
  try {
    url = new URL(input.streamUrl);
  } catch {
    errors.push('invalid stream URL');
  }
  if (url && !['http:', 'https:'].includes(url.protocol)) errors.push('stream URL must be http(s)');
  if (url?.username || url?.password) errors.push('credentials in stream URL refused');
  const start = Date.parse(input.startsAt);
  if (!Number.isFinite(start)) errors.push('invalid start time');
  const durationMin = Math.min(Math.max(Math.round(input.durationMin) || 0, 1), 24 * 60);
  const format = ['mp3', 'aac', 'ogg', 'opus'].includes(input.format ?? '') ? input.format : 'mp3';
  return {
    ok: errors.length === 0,
    errors,
    stationName: input.stationName.slice(0, 200),
    startsAt: Number.isFinite(start) ? new Date(start).toISOString() : null,
    endsAt: Number.isFinite(start) ? new Date(start + durationMin * 60000).toISOString() : null,
    durationMin,
    format,
    estimatedMb: Math.round(((durationMin * 60 * 128) / 8 / 1024) * 10) / 10,
    note: 'Plan validated; capture transport is the follow-up slice.',
  };
}
