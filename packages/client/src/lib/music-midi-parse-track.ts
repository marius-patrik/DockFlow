import {
  type MidiEvent,
  type MidiIssue,
  type MidiTrack,
  Reader,
} from '@dockflow/plugin-music/functions/music-midi';
import { channelEvent } from './music-midi-channel-event';
import { metaEvent } from './music-midi-meta-event';
import { nextStatus } from './music-midi-next-status';
import { skipSysEx } from './music-midi-skip-sys-ex';

export function parseTrack(bytes: Uint8Array, issues: MidiIssue[]): MidiTrack {
  const reader = new Reader(bytes);
  const events: MidiEvent[] = [];
  let tick = 0;
  let runningStatus: number | undefined;
  while (reader.remaining > 0) {
    const delta = reader.vlq();
    if (delta === undefined) {
      issues.push({ code: 'malformed-vlq', message: 'Track delta-time is truncated or overlong.' });
      break;
    }
    tick += delta;
    const next = nextStatus(reader, runningStatus, issues);
    if (!next) break;
    runningStatus = next.runningStatus;
    const { status } = next;
    if (status === 0xff) {
      const { event, ok } = metaEvent(reader, tick, issues);
      if (event) events.push(event);
      if (!ok) break;
    } else if (status === 0xf0 || status === 0xf7) {
      if (!skipSysEx(reader, issues)) break;
    } else {
      const { event, ok } = channelEvent(reader, status, tick, issues);
      if (event) events.push(event);
      if (!ok) break;
    }
  }
  return { events };
}
