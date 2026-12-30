import type { MidiIssue, Reader } from '@dockflow/plugin-music/functions/music-midi';

/** SysEx body (status 0xf0/0xf7 already consumed); false stops the track. */
export function skipSysEx(reader: Reader, issues: MidiIssue[]): boolean {
  const length = reader.vlq();
  if (length === undefined || reader.take(length) === undefined) {
    issues.push({ code: 'truncated', message: 'SysEx event is truncated.' });
    return false;
  }
  return true;
}
