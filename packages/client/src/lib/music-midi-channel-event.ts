import type { MidiEvent, MidiIssue, Reader } from '@dockflow/plugin-music/functions/music-midi';

/** Channel event body; ok=false stops the track. Unmodelled kinds consume bytes only. */
export function channelEvent(
  reader: Reader,
  status: number,
  tick: number,
  issues: MidiIssue[],
): { event: MidiEvent | undefined; ok: boolean } {
  const kind = status & 0xf0;
  const channel = status & 0x0f;
  const first = reader.u8();
  const second = kind === 0xc0 || kind === 0xd0 ? 0 : reader.u8();
  if (first === undefined || second === undefined || first >= 0x80 || second >= 0x80) {
    issues.push({ code: 'truncated', message: 'Channel event is truncated or malformed.' });
    return { event: undefined, ok: false };
  }
  if (kind === 0x90 && second > 0) {
    return { event: { tick, kind: 'note-on', channel, note: first, velocity: second }, ok: true };
  }
  if (kind === 0x80 || kind === 0x90) {
    return { event: { tick, kind: 'note-off', channel, note: first, velocity: second }, ok: true };
  }
  if (kind === 0xc0) return { event: { tick, kind: 'program', channel, program: first }, ok: true };
  if (kind === 0xb0) {
    return {
      event: { tick, kind: 'control', channel, controller: first, value: second },
      ok: true,
    };
  }
  if (kind === 0xe0) {
    return { event: { tick, kind: 'pitch-bend', channel, value: (second << 7) | first }, ok: true };
  }
  return { event: undefined, ok: true };
}
