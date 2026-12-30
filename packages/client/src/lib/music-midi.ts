/**
 * MIDI file support (music parity, PLAN row 69): parse a Standard
 * MIDI File, build the merged note timeline through its tempo map
 * (sustain/sostenuto pedals, channel volume/expression/pan captured
 * at note start), produce a sample-accurate render schedule, and
 * render that schedule to stereo PCM / 16-bit WAV with a built-in
 * General-MIDI-family synth — no external synth dependency.
 *
 * Pure and dependency-free. Fail-closed with named issues: bad
 * magic, truncated chunks/events and malformed variable-length
 * quantities are reported, never half-parsed into a
 * plausible-looking timeline. Pitch-bend and mid-note controller
 * automation are not yet applied to rendered audio.
 */

export interface MidiIssue {
  code:
    | 'bad-magic'
    | 'truncated'
    | 'malformed-vlq'
    | 'unsupported-format'
    | 'invalid-division'
    | 'unmatched-note-off'
    | 'invalid-sample-rate'
    | 'render-too-long';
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
  /** Stereo pan at note start (CC10): -1 left, 0 centre, 1 right. */
  pan: number;
  /** Channel volume (CC7) × expression (CC11) at note start, 0..1. */
  channelGain: number;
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

interface SoundingNote {
  tick: number;
  velocity: number;
  program: number;
  pan: number;
  channelGain: number;
  /** Note-off received while the sustain pedal (CC64) was down. */
  sustainHeld: boolean;
  /** Sounding when the sostenuto pedal (CC66) went down. */
  sostenutoCaptured: boolean;
  /** Note-off received while sostenuto-captured. */
  sostenutoHeld: boolean;
  /** A note-off has been received (pedal is the only thing holding it). */
  released: boolean;
}

interface ChannelState {
  program: number;
  volume: number;
  expression: number;
  pan: number;
  sustainDown: boolean;
  sostenutoDown: boolean;
}

/**
 * Merge all tracks into one note timeline: note-on/off pairs
 * (velocity-0 note-on is a note-off), program/volume/expression/pan
 * at note start, times in ticks and seconds. The sustain pedal
 * (CC64) holds released notes until it lifts; sostenuto (CC66)
 * holds only notes sounding when it went down; CC120 (all sound
 * off) ends a channel immediately, CC123 (all notes off) releases
 * every note as if keyed off, CC121 (reset controllers) lifts both
 * pedals. Notes still sounding at the last event end there; a
 * note-off with no sounding note is a named issue.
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
  const channels = new Map<number, ChannelState>();
  const channelState = (channel: number): ChannelState => {
    let state = channels.get(channel);
    if (!state) {
      state = {
        program: 0,
        volume: 100,
        expression: 127,
        pan: 64,
        sustainDown: false,
        sostenutoDown: false,
      };
      channels.set(channel, state);
    }
    return state;
  };
  const sounding = new Map<string, SoundingNote[]>();
  const notes: MidiNote[] = [];
  const finish = (channel: number, note: number, start: SoundingNote, endTick: number) => {
    notes.push({
      channel,
      note,
      velocity: start.velocity,
      program: start.program,
      startTick: start.tick,
      endTick: Math.max(endTick, start.tick),
      startSeconds: toSeconds(start.tick),
      endSeconds: toSeconds(Math.max(endTick, start.tick)),
      frequencyHz: 440 * 2 ** ((note - 69) / 12),
      pan: start.pan,
      channelGain: start.channelGain,
    });
  };
  /** Remove and finish every sounding entry on a channel matching `pick`. */
  const closeWhere = (channel: number, endTick: number, pick: (entry: SoundingNote) => boolean) => {
    for (const [key, queue] of sounding) {
      const [entryChannel, note] = key.split(':').map(Number);
      if (entryChannel !== channel) continue;
      for (let i = queue.length - 1; i >= 0; i--) {
        const entry = queue[i];
        if (entry && pick(entry)) {
          queue.splice(i, 1);
          finish(channel, note ?? 0, entry, endTick);
        }
      }
    }
  };
  /** A key release: finish now, or let a pedal hold the note. */
  const release = (channel: number, entry: SoundingNote, tick: number, note: number) => {
    const state = channelState(channel);
    entry.released = true;
    if (state.sustainDown) entry.sustainHeld = true;
    if (entry.sostenutoCaptured) entry.sostenutoHeld = true;
    if (!entry.sustainHeld && !entry.sostenutoHeld) {
      const queue = sounding.get(`${channel}:${note}`) ?? [];
      const index = queue.indexOf(entry);
      if (index >= 0) queue.splice(index, 1);
      finish(channel, note, entry, tick);
    }
  };
  const liftSustain = (channel: number, tick: number) => {
    channelState(channel).sustainDown = false;
    closeWhere(channel, tick, (entry) => {
      if (!entry.sustainHeld) return false;
      entry.sustainHeld = false;
      return !entry.sostenutoHeld;
    });
  };
  const liftSostenuto = (channel: number, tick: number) => {
    channelState(channel).sostenutoDown = false;
    closeWhere(channel, tick, (entry) => {
      entry.sostenutoCaptured = false;
      if (!entry.sostenutoHeld) return false;
      entry.sostenutoHeld = false;
      return !entry.sustainHeld;
    });
  };
  const applyControl = (event: Extract<MidiEvent, { kind: 'control' }>) => {
    const state = channelState(event.channel);
    const down = event.value >= 64;
    switch (event.controller) {
      case 7:
        state.volume = event.value;
        break;
      case 10:
        state.pan = event.value;
        break;
      case 11:
        state.expression = event.value;
        break;
      case 64:
        if (down) state.sustainDown = true;
        else liftSustain(event.channel, event.tick);
        break;
      case 66:
        if (down && !state.sostenutoDown) {
          state.sostenutoDown = true;
          closeWhere(event.channel, event.tick, (entry) => {
            if (!entry.released) entry.sostenutoCaptured = true;
            return false;
          });
        } else if (!down) {
          liftSostenuto(event.channel, event.tick);
        }
        break;
      case 120:
        closeWhere(event.channel, event.tick, () => true);
        break;
      case 121:
        liftSustain(event.channel, event.tick);
        liftSostenuto(event.channel, event.tick);
        state.volume = 100;
        state.expression = 127;
        state.pan = 64;
        break;
      case 123: {
        const held: Array<{ note: number; entry: SoundingNote }> = [];
        for (const [key, queue] of sounding) {
          const [entryChannel, note] = key.split(':').map(Number);
          if (entryChannel !== event.channel) continue;
          for (const entry of queue) {
            if (!entry.released) held.push({ note: note ?? 0, entry });
          }
        }
        for (const { note, entry } of held) release(event.channel, entry, event.tick, note);
        break;
      }
      default:
        break;
    }
  };
  for (const event of all) {
    if (event.kind === 'program') {
      channelState(event.channel).program = event.program;
    } else if (event.kind === 'note-on') {
      const state = channelState(event.channel);
      const key = `${event.channel}:${event.note}`;
      const queue = sounding.get(key) ?? [];
      queue.push({
        tick: event.tick,
        velocity: event.velocity,
        program: state.program,
        // CC10: 0 hard left, 64 centre, 127 hard right.
        pan: Math.max(-1, Math.min(1, (state.pan - 64) / 64)),
        channelGain: (state.volume / 127) * (state.expression / 127),
        sustainHeld: false,
        sostenutoCaptured: false,
        sostenutoHeld: false,
        released: false,
      });
      sounding.set(key, queue);
    } else if (event.kind === 'note-off') {
      const queue = sounding.get(`${event.channel}:${event.note}`) ?? [];
      const entry = queue.find((candidate) => !candidate.released);
      if (!entry) {
        issues.push({
          code: 'unmatched-note-off',
          message: `Note-off for note ${event.note} on channel ${event.channel} at tick ${event.tick} has no note-on.`,
        });
      } else {
        release(event.channel, entry, event.tick, event.note);
      }
    } else if (event.kind === 'control') {
      applyControl(event);
    }
  }
  for (const [key, queue] of sounding) {
    const [channel, note] = key.split(':').map(Number);
    for (const entry of queue) finish(channel ?? 0, note ?? 0, entry, durationTicks);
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
 * Sample-accurate render schedule: every timeline note with
 * start/end samples at `sampleRate` and velocity gain.
 * `renderMidiToPcm` renders exactly this schedule to audio.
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

export interface MidiPcmOptions {
  /** Frames per second, 8000..192000. Default 44100. */
  sampleRate?: number;
  /** Overall gain before soft clipping, clamped to 0..2. Default 0.9. */
  masterGain?: number;
  /** Release tail rendered past the last note end, seconds. Default 0.25. */
  releaseSeconds?: number;
  /** Refuse (named issue, no audio) past this duration. Default 1800. */
  maxDurationSeconds?: number;
}

export interface MidiPcmRender {
  sampleRate: number;
  channels: 2;
  /** Interleaved stereo frames, each sample in -1..1. */
  samples: Float32Array;
  durationSeconds: number;
  /** Loudest absolute sample, 0..1. */
  peak: number;
  issues: MidiIssue[];
}

/**
 * Per General-MIDI program family (program / 8): harmonic weights
 * and an amplitude envelope. Families: piano, chromatic percussion,
 * organ, guitar, bass, strings, ensemble, brass, reed, pipe, synth
 * lead, synth pad, synth effects, ethnic, percussive, sound effects.
 */
const GM_FAMILIES: Array<{
  harmonics: number[];
  attackSeconds: number;
  /** Exponential decay toward `sustainLevel` while the note sounds. */
  decaySeconds: number;
  sustainLevel: number;
}> = [
  { harmonics: [1, 0.5, 0.25, 0.12], attackSeconds: 0.003, decaySeconds: 1.2, sustainLevel: 0.25 },
  { harmonics: [1, 0.3, 0.6], attackSeconds: 0.002, decaySeconds: 0.4, sustainLevel: 0.05 },
  { harmonics: [1, 0.6, 0.3, 0.2], attackSeconds: 0.01, decaySeconds: 4, sustainLevel: 0.9 },
  { harmonics: [1, 0.4, 0.2, 0.08], attackSeconds: 0.003, decaySeconds: 0.8, sustainLevel: 0.2 },
  { harmonics: [1, 0.35, 0.1], attackSeconds: 0.005, decaySeconds: 1.5, sustainLevel: 0.5 },
  {
    harmonics: [1, 0.5, 0.33, 0.25, 0.2],
    attackSeconds: 0.08,
    decaySeconds: 4,
    sustainLevel: 0.85,
  },
  { harmonics: [1, 0.5, 0.33, 0.25], attackSeconds: 0.06, decaySeconds: 4, sustainLevel: 0.85 },
  { harmonics: [1, 0.6, 0.4, 0.25, 0.15], attackSeconds: 0.03, decaySeconds: 3, sustainLevel: 0.8 },
  { harmonics: [1, 0.1, 0.45, 0.05, 0.2], attackSeconds: 0.02, decaySeconds: 3, sustainLevel: 0.8 },
  { harmonics: [1, 0.15, 0.05], attackSeconds: 0.02, decaySeconds: 4, sustainLevel: 0.9 },
  {
    harmonics: [1, 0.5, 0.33, 0.25, 0.2, 0.16],
    attackSeconds: 0.01,
    decaySeconds: 3,
    sustainLevel: 0.8,
  },
  { harmonics: [1, 0.4, 0.2, 0.1], attackSeconds: 0.25, decaySeconds: 5, sustainLevel: 0.85 },
  { harmonics: [1, 0.3, 0.5, 0.2], attackSeconds: 0.05, decaySeconds: 2, sustainLevel: 0.5 },
  { harmonics: [1, 0.45, 0.18], attackSeconds: 0.003, decaySeconds: 0.7, sustainLevel: 0.15 },
  { harmonics: [1, 0.7, 0.4], attackSeconds: 0.002, decaySeconds: 0.3, sustainLevel: 0.05 },
  { harmonics: [1, 0.5, 0.7, 0.3], attackSeconds: 0.01, decaySeconds: 1, sustainLevel: 0.3 },
];

/** Deterministic per-voice noise (seeded LCG), so renders repeat exactly. */
function noiseSource(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x8000_0000 - 1;
  };
}

/**
 * One GM drum hit (channel 10, index 9): kick/toms are pitch-dropping
 * sines, snare/hats/cymbals are shaped noise. Returns the hit length
 * in seconds; the note's own length only caps open hats/cymbals.
 */
function drumShape(note: number): {
  seconds: number;
  kind: 'kick' | 'tom' | 'noise';
  decay: number;
} {
  if (note === 35 || note === 36) return { seconds: 0.35, kind: 'kick', decay: 9 };
  if (note >= 41 && note <= 50) return { seconds: 0.4, kind: 'tom', decay: 7 };
  if (note === 42 || note === 44) return { seconds: 0.06, kind: 'noise', decay: 55 };
  if (note === 46) return { seconds: 0.6, kind: 'noise', decay: 6 };
  if (note === 49 || note === 52 || note === 55 || note === 57)
    return { seconds: 1.2, kind: 'noise', decay: 3.5 };
  if (note === 51 || note === 53 || note === 59) return { seconds: 0.5, kind: 'noise', decay: 8 };
  if (note === 38 || note === 40) return { seconds: 0.22, kind: 'noise', decay: 16 };
  return { seconds: 0.25, kind: 'noise', decay: 12 };
}

function renderVoice(
  out: Float32Array,
  voice: MidiRenderVoice,
  sampleRate: number,
  masterGain: number,
  releaseSeconds: number,
): void {
  const startFrame = Math.max(0, voice.startSample);
  const totalFrames = out.length / 2;
  // Equal-power pan from the note's CC10 position.
  const panAngle = ((voice.pan + 1) * Math.PI) / 4;
  const gain = voice.gain * voice.channelGain * masterGain * 0.5;
  const leftGain = gain * Math.cos(panAngle) * Math.SQRT2;
  const rightGain = gain * Math.sin(panAngle) * Math.SQRT2;
  const add = (frame: number, value: number) => {
    if (frame < 0 || frame >= totalFrames) return;
    out[frame * 2] = (out[frame * 2] ?? 0) + value * leftGain;
    out[frame * 2 + 1] = (out[frame * 2 + 1] ?? 0) + value * rightGain;
  };
  if (voice.channel === 9) {
    const shape = drumShape(voice.note);
    const frames = Math.min(
      Math.ceil(shape.seconds * sampleRate),
      Math.max(voice.endSample - startFrame, Math.ceil(0.03 * sampleRate)),
      totalFrames - startFrame,
    );
    const noise = noiseSource(voice.note * 131 + startFrame);
    let previousNoise = 0;
    let phase = 0;
    const baseFrequency = shape.kind === 'kick' ? 120 : voice.frequencyHz;
    for (let i = 0; i < frames; i++) {
      const t = i / sampleRate;
      const envelope = Math.exp(-shape.decay * t);
      let value: number;
      if (shape.kind === 'noise') {
        // One-pole high-pass so hats/snare read as noise, not rumble.
        const raw = noise();
        value = (raw - previousNoise * 0.7) * envelope;
        previousNoise = raw;
        if (voice.note === 38 || voice.note === 40) {
          value += 0.6 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-22 * t);
        }
      } else {
        const frequency = baseFrequency * (0.5 + 0.5 * Math.exp(-18 * t)) + 30;
        phase += (2 * Math.PI * frequency) / sampleRate;
        value = Math.sin(phase) * envelope;
      }
      add(startFrame + i, value);
    }
    return;
  }
  const family = GM_FAMILIES[Math.min(15, Math.floor(voice.program / 8))] ?? GM_FAMILIES[0];
  if (!family) return;
  const harmonicSum = family.harmonics.reduce((sum, weight) => sum + weight, 0);
  const noteFrames = Math.max(voice.endSample - startFrame, 1);
  const releaseFrames = Math.ceil(releaseSeconds * sampleRate);
  const frames = Math.min(noteFrames + releaseFrames, totalFrames - startFrame);
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / family.attackSeconds);
    const decay =
      family.sustainLevel + (1 - family.sustainLevel) * Math.exp(-t / family.decaySeconds);
    let envelope = attack * decay;
    if (i >= noteFrames) {
      const releaseT = (i - noteFrames) / sampleRate;
      envelope *= Math.exp(-releaseT / (releaseSeconds / 4));
    }
    let value = 0;
    for (let h = 0; h < family.harmonics.length; h++) {
      value += (family.harmonics[h] ?? 0) * Math.sin(2 * Math.PI * voice.frequencyHz * (h + 1) * t);
    }
    add(startFrame + i, (value / harmonicSum) * envelope);
  }
}

/**
 * Render a MIDI file to interleaved stereo PCM with the built-in
 * synth: GM-family harmonic voices with attack/decay/release
 * envelopes, GM drums on channel 10, velocity/channel gain and
 * equal-power pan, soft-clipped so chords never exceed ±1.
 * Deterministic — the same file renders byte-identical audio.
 */
export function renderMidiToPcm(file: MidiFile, options: MidiPcmOptions = {}): MidiPcmRender {
  const sampleRate = options.sampleRate ?? 44_100;
  const empty = (issues: MidiIssue[]): MidiPcmRender => ({
    sampleRate,
    channels: 2,
    samples: new Float32Array(0),
    durationSeconds: 0,
    peak: 0,
    issues,
  });
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192_000) {
    return empty([
      {
        code: 'invalid-sample-rate',
        message: `Sample rate ${sampleRate} is not an integer in 8000..192000.`,
      },
    ]);
  }
  const releaseSeconds = Math.max(0, Math.min(2, options.releaseSeconds ?? 0.25));
  const masterGain = Math.max(0, Math.min(2, options.masterGain ?? 0.9));
  const maxDurationSeconds = options.maxDurationSeconds ?? 1800;
  const schedule = midiRenderSchedule(file, sampleRate);
  const durationSeconds = schedule.totalSamples / sampleRate + releaseSeconds;
  if (durationSeconds > maxDurationSeconds) {
    return empty([
      ...schedule.issues,
      {
        code: 'render-too-long',
        message: `Render of ${durationSeconds.toFixed(1)}s exceeds the ${maxDurationSeconds}s limit.`,
      },
    ]);
  }
  const samples = new Float32Array(Math.ceil(durationSeconds * sampleRate) * 2);
  for (const voice of schedule.voices) {
    renderVoice(samples, voice, sampleRate, masterGain, releaseSeconds);
  }
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const clipped = Math.tanh(samples[i] ?? 0);
    samples[i] = clipped;
    peak = Math.max(peak, Math.abs(clipped));
  }
  return { sampleRate, channels: 2, samples, durationSeconds, peak, issues: schedule.issues };
}

/** Encode interleaved float samples (-1..1) as a 16-bit PCM WAV file. */
export function encodeWavPcm16(
  samples: Float32Array,
  sampleRate: number,
  channels: number,
): Uint8Array {
  const bytesPerSample = 2;
  const dataBytes = samples.length * bytesPerSample;
  const wav = new Uint8Array(44 + dataBytes);
  const view = new DataView(wav.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * bytesPerSample, Math.round(clamped * 0x7fff), true);
  }
  return wav;
}
