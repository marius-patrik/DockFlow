import type { MidiEvent, MidiIssue, Reader } from '@dockflow/plugin-music/functions/music-midi';

/** Meta event body (status 0xff already consumed); ok=false stops the track. */
export function metaEvent(
  reader: Reader,
  tick: number,
  issues: MidiIssue[],
): { event: MidiEvent | undefined; ok: boolean } {
  const metaType = reader.u8();
  const length = reader.vlq();
  const data = length === undefined ? undefined : reader.take(length);
  if (metaType === undefined || data === undefined) {
    issues.push({ code: 'truncated', message: 'Meta event is truncated.' });
    return { event: undefined, ok: false };
  }
  if (metaType === 0x51 && data.length === 3) {
    return {
      event: {
        tick,
        kind: 'tempo',
        microsecondsPerQuarter: ((data[0] ?? 0) << 16) | ((data[1] ?? 0) << 8) | (data[2] ?? 0),
      },
      ok: true,
    };
  }
  if (metaType === 0x58 && data.length >= 2) {
    return {
      event: {
        tick,
        kind: 'time-signature',
        numerator: data[0] ?? 0,
        denominatorPower: data[1] ?? 0,
      },
      ok: true,
    };
  }
  if (metaType === 0x03) {
    return { event: { tick, kind: 'track-name', name: new TextDecoder().decode(data) }, ok: true };
  }
  if (metaType === 0x2f) return { event: { tick, kind: 'end-of-track' }, ok: true };
  return { event: undefined, ok: true };
}
