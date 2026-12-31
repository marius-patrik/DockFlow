/**
 * Changelog excerpt for the native update offer (TODO row 69):
 * first non-empty lines of the manifest notes, bounded so the toast
 * stays a toast. Empty notes yield the signed-update hint alone.
 */
export function formatNativeUpdateNotes(notes: string, hint: string): string {
  const lines = notes
    .split('\n')
    .map((line) => line.trim().replace(/^#+\s*/, ''))
    .filter(Boolean)
    .slice(0, 3);
  const excerpt = lines.join(' · ');
  const bounded = excerpt.length > 240 ? `${excerpt.slice(0, 237)}…` : excerpt;
  return bounded ? `${bounded}\n${hint}` : hint;
}
