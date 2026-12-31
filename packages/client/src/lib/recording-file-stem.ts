import { expandFilenamePattern } from './video-preferences';

/** Recording file stem from the §17 pattern ({title} {date} {time}
 * {seq}); falls back to the stock timestamped name when the pattern
 * expands to nothing. */
export function recordingFileStem(input: {
  pattern: string;
  title: string;
  sequence?: number;
  now?: Date;
}): string {
  // {time} is the wall clock here (snapshot patterns use position).
  const now = input.now ?? new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const clock = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const stem = expandFilenamePattern(
    (input.pattern || '{title}-{date}-{time}').replaceAll('{time}', clock),
    { title: input.title, sequence: input.sequence ?? 1, now },
  );
  return stem || 'recording';
}
