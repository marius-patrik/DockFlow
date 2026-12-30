import type { MidiIssue, Reader } from '@dockflow/plugin-music/functions/music-midi';

/** Status byte for the next event, applying running status. */
export function nextStatus(
  reader: Reader,
  runningStatus: number | undefined,
  issues: MidiIssue[],
): { status: number; runningStatus: number | undefined } | undefined {
  const peeked = reader.peek();
  if (peeked === undefined) {
    issues.push({ code: 'truncated', message: 'Track ends inside an event.' });
    return undefined;
  }
  if (peeked < 0x80) {
    if (runningStatus === undefined) {
      issues.push({
        code: 'truncated',
        message: 'Running-status event with no prior status byte.',
      });
      return undefined;
    }
    return { status: runningStatus, runningStatus };
  }
  reader.u8();
  return { status: peeked, runningStatus: peeked < 0xf0 ? peeked : undefined };
}
