/**
 * MIDI file support (music parity, PLAN 100): parse a Standard MIDI
 * File, build the merged note timeline through its tempo map, and
 * produce a sample-accurate render schedule for a synth.
 *
 * Pure and dependency-free: the synth itself (server render to
 * audio) is still a dependency decision, so this module stops at
 * the exact schedule a synth consumes — notes with start/end in
 * ticks, seconds and samples, frequency, velocity, channel and
 * program. Fail-closed with named issues: bad magic, truncated
 * chunks/events and malformed variable-length quantities are
 * reported, never half-parsed into a plausible-looking timeline.
 */

export interface MidiIssue {
  code:
    | 'bad-magic'
    | 'truncated'
    | 'malformed-vlq'
    | 'unsupported-format'
    | 'invalid-division'
    | 'unmatched-note-off';
  message: string;
}

export type MidiEvent =
  | { tick: number; kind: 'note-on'; channel: number; note: number; velocity: number }
  | { tick: number; kind: 'note-off'; channel: number; note: number; velocity: number }
  | { tick: number; kind: 'program'; channel: number; program: number }
  | { tick: number; kind: 'control'; channel: number; controller: number; value: number }
  | { tick: number; kind: 'pitch-bend'; channel: number; value: number }
  | { tick: number; kind: 'tempo'; microsecondsPerQuarter: number }
  | { tick: number; kind: 'time-signature'; numerator: number; denominatorPower: number }
  | { tick: number; kind: 'track-name'; name: string }
  | { tick: number; kind: 'end-of-track' };

export interface MidiTrack {
  events: MidiEvent[];
}

export interface MidiFile {
  format: number;
  /** Ticks per quarter note; undefined for SMPTE division. */
  ticksPerQuarter: number | undefined;
  /** SMPTE frames per second × ticks per frame; undefined for PPQ. */
  smpte: { framesPerSecond: number; ticksPerFrame: number } | undefined;
  tracks: MidiTrack[];
}

export interface MidiNote {
  channel: number;
  note: number;
  velocity: number;
  program: number;
  startTick: number;
  endTick: number;
  startSeconds: number;
  endSeconds: number;
  frequencyHz: number;
}

export interface MidiTimeline {
  notes: MidiNote[];
  durationTicks: number;
  durationSeconds: number;
  /** Channels that carry at least one note, ascending. */
  channels: number[];
  issues: MidiIssue[];
}

const DEFAULT_MICROSECONDS_PER_QUARTER = 500_000;

class Reader {
  offset = 0;
  constructor(readonly bytes: Uint8Array) {}
  get remaining(): number {
    return this.bytes.length - this.offset;
  }
  u8(): number | undefined {
    return this.offset < this.bytes.length ? this.bytes[this.offset++] : undefined;
  }
  peek(): number | undefined {
    return this.bytes[this.offset];
  }
  u16(): number | undefined {
    const hi = this.u8();
    const lo = this.u8();
    return hi === undefined || lo === undefined ? undefined : (hi << 8) | lo;
  }
  u32(): number | undefined {
    const a = this.u16();
    const b = this.u16();
    return a === undefined || b === undefined ? undefined : a * 0x1_0000 + b;
  }
  ascii(length: number): string | undefined {
    if (this.remaining < length) return undefined;
    let text = '';
    for (let i = 0; i < length; i++) text += String.fromCharCode(this.bytes[this.offset++] ?? 0);
    return text;
  }
  take(length: number): Uint8Array | undefined {
    if (this.remaining < length) return undefined;
    const slice = this.bytes.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }
  /** Variable-length quantity; undefined on truncation/overlong. */
  vlq(): number | undefined {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = this.u8();
      if (byte === undefined) return undefined;
      value = (value << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    return undefined;
  }
}

/** Status byte for the next event, applying running status. */
function nextStatus(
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

/** Meta event body (status 0xff already consumed); ok=false stops the track. */
function metaEvent(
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

/** SysEx body (status 0xf0/0xf7 already consumed); false stops the track. */
function skipSysEx(reader: Reader, issues: MidiIssue[]): boolean {
  const length = reader.vlq();
  if (length === undefined || reader.take(length) === undefined) {
    issues.push({ code: 'truncated', message: 'SysEx event is truncated.' });
    return false;
  }
  return true;
}

/** Channel event body; ok=false stops the track. Unmodelled kinds consume bytes only. */
function channelEvent(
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

function parseTrack(bytes: Uint8Array, issues: MidiIssue[]): MidiTrack {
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

/** Parse a Standard MIDI File (formats 0, 1 and 2). */
export function parseMidiFile(bytes: Uint8Array): {
  ok: boolean;
  issues: MidiIssue[];
  file: MidiFile | undefined;
} {
  const issues: MidiIssue[] = [];
  const reader = new Reader(bytes);
  if (reader.ascii(4) !== 'MThd') {
    return {
      ok: false,
      issues: [{ code: 'bad-magic', message: 'File does not start with an MThd header chunk.' }],
      file: undefined,
    };
  }
  const headerLength = reader.u32();
  const format = reader.u16();
  const trackCount = reader.u16();
  const division = reader.u16();
  if (
    headerLength === undefined ||
    format === undefined ||
    trackCount === undefined ||
    division === undefined ||
    headerLength < 6 ||
    reader.take(headerLength - 6) === undefined
  ) {
    return {
      ok: false,
      issues: [{ code: 'truncated', message: 'MThd header chunk is truncated.' }],
      file: undefined,
    };
  }
  if (format > 2) {
    issues.push({ code: 'unsupported-format', message: `MIDI format ${format} is not 0, 1 or 2.` });
    return { ok: false, issues, file: undefined };
  }
  let ticksPerQuarter: number | undefined;
  let smpte: MidiFile['smpte'];
  if (division & 0x8000) {
    const framesPerSecond = 256 - ((division >> 8) & 0xff);
    const ticksPerFrame = division & 0xff;
    if (framesPerSecond <= 0 || ticksPerFrame === 0) {
      issues.push({ code: 'invalid-division', message: `SMPTE division ${division} is invalid.` });
      return { ok: false, issues, file: undefined };
    }
    smpte = { framesPerSecond, ticksPerFrame };
  } else if (division === 0) {
    issues.push({ code: 'invalid-division', message: 'Ticks-per-quarter division is zero.' });
    return { ok: false, issues, file: undefined };
  } else {
    ticksPerQuarter = division;
  }
  const tracks: MidiTrack[] = [];
  while (tracks.length < trackCount) {
    const chunkType = reader.ascii(4);
    const chunkLength = reader.u32();
    const chunk = chunkLength === undefined ? undefined : reader.take(chunkLength);
    if (chunkType === undefined || chunk === undefined) {
      issues.push({
        code: 'truncated',
        message: `Expected ${trackCount} track chunks, found ${tracks.length}.`,
      });
      return { ok: false, issues, file: undefined };
    }
    if (chunkType === 'MTrk') tracks.push(parseTrack(chunk, issues));
  }
  return {
    ok: issues.length === 0,
    issues,
    file: { format, ticksPerQuarter, smpte, tracks },
  };
}

/** Seconds at a tick through the file's tempo map (PPQ) or SMPTE rate. */
function tickToSeconds(file: MidiFile, tempos: Array<{ tick: number; usPerQuarter: number }>) {
  return (tick: number): number => {
    if (file.smpte) {
      return tick / (file.smpte.framesPerSecond * file.smpte.ticksPerFrame);
    }
    const ppq = file.ticksPerQuarter ?? 480;
    let seconds = 0;
    let lastTick = 0;
    let usPerQuarter = DEFAULT_MICROSECONDS_PER_QUARTER;
    for (const tempo of tempos) {
      if (tempo.tick >= tick) break;
      seconds += ((tempo.tick - lastTick) * usPerQuarter) / ppq / 1_000_000;
      lastTick = tempo.tick;
      usPerQuarter = tempo.usPerQuarter;
    }
    return seconds + ((tick - lastTick) * usPerQuarter) / ppq / 1_000_000;
  };
}

/**
 * Merge all tracks into one note timeline: note-on/off pairs
 * (velocity-0 note-on is a note-off), program at note start, times
 * in ticks and seconds. Notes still sounding at the last event end
 * there; a note-off with no sounding note is a named issue.
 */
export function midiTimeline(file: MidiFile): MidiTimeline {
  const issues: MidiIssue[] = [];
  const all = file.tracks.flatMap((track) => track.events).sort((a, b) => a.tick - b.tick);
  const tempos = all.flatMap((event) =>
    event.kind === 'tempo'
      ? [{ tick: event.tick, usPerQuarter: event.microsecondsPerQuarter }]
      : [],
  );
  const toSeconds = tickToSeconds(file, tempos);
  const durationTicks = all.reduce((max, event) => Math.max(max, event.tick), 0);
  const programs = new Map<number, number>();
  const sounding = new Map<string, Array<{ tick: number; velocity: number; program: number }>>();
  const notes: MidiNote[] = [];
  const close = (channel: number, note: number, endTick: number) => {
    const queue = sounding.get(`${channel}:${note}`);
    const start = queue?.shift();
    if (!start) {
      issues.push({
        code: 'unmatched-note-off',
        message: `Note-off for note ${note} on channel ${channel} at tick ${endTick} has no note-on.`,
      });
      return;
    }
    notes.push({
      channel,
      note,
      velocity: start.velocity,
      program: start.program,
      startTick: start.tick,
      endTick,
      startSeconds: toSeconds(start.tick),
      endSeconds: toSeconds(endTick),
      frequencyHz: 440 * 2 ** ((note - 69) / 12),
    });
  };
  for (const event of all) {
    if (event.kind === 'program') programs.set(event.channel, event.program);
    else if (event.kind === 'note-on') {
      const key = `${event.channel}:${event.note}`;
      const queue = sounding.get(key) ?? [];
      queue.push({
        tick: event.tick,
        velocity: event.velocity,
        program: programs.get(event.channel) ?? 0,
      });
      sounding.set(key, queue);
    } else if (event.kind === 'note-off') {
      close(event.channel, event.note, event.tick);
    }
  }
  for (const [key, queue] of sounding) {
    const [channel, note] = key.split(':').map(Number);
    while (queue.length > 0) close(channel ?? 0, note ?? 0, durationTicks);
  }
  notes.sort((a, b) => a.startTick - b.startTick || a.channel - b.channel || a.note - b.note);
  return {
    notes,
    durationTicks,
    durationSeconds: toSeconds(durationTicks),
    channels: [...new Set(notes.map((note) => note.channel))].sort((a, b) => a - b),
    issues,
  };
}

export interface MidiRenderVoice extends MidiNote {
  startSample: number;
  endSample: number;
  /** Linear gain from velocity: (velocity / 127)^2. */
  gain: number;
}

/**
 * Sample-accurate render schedule a synth consumes: every timeline
 * note with start/end samples at `sampleRate` and velocity gain.
 * Rendering those voices to audio remains the synth decision.
 */
export function midiRenderSchedule(
  file: MidiFile,
  sampleRate: number,
): { voices: MidiRenderVoice[]; totalSamples: number; issues: MidiIssue[] } {
  const timeline = midiTimeline(file);
  const voices = timeline.notes.map((note) => ({
    ...note,
    startSample: Math.round(note.startSeconds * sampleRate),
    endSample: Math.round(note.endSeconds * sampleRate),
    gain: (note.velocity / 127) ** 2,
  }));
  return {
    voices,
    totalSamples: Math.ceil(timeline.durationSeconds * sampleRate),
    issues: timeline.issues,
  };
}
