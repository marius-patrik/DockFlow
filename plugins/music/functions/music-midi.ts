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
export const DEFAULT_MICROSECONDS_PER_QUARTER = 500_000;
export class Reader {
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
export interface MidiRenderVoice extends MidiNote {
  startSample: number;
  endSample: number;
  /** Linear gain from velocity: (velocity / 127)^2. */
  gain: number;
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
