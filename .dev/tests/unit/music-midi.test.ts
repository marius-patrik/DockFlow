import { describe, expect, test } from 'bun:test';
import { encodeWavPcm16 } from '../../../packages/client/src/lib/encode-wav-pcm16';
import { midiRenderSchedule } from '../../../packages/client/src/lib/midi-render-schedule';
import { midiTimeline } from '../../../packages/client/src/lib/midi-timeline';
import { parseMidiFile } from '../../../packages/client/src/lib/parse-midi-file';
import { renderMidiToPcm } from '../../../packages/client/src/lib/render-midi-to-pcm';

function vlq(value: number): number[] {
  const bytes = [value & 0x7f];
  let rest = value >> 7;
  while (rest > 0) {
    bytes.unshift((rest & 0x7f) | 0x80);
    rest >>= 7;
  }
  return bytes;
}

function track(events: number[]): number[] {
  return [
    ...'MTrk'.split('').map((char) => char.charCodeAt(0)),
    (events.length >> 24) & 0xff,
    (events.length >> 16) & 0xff,
    (events.length >> 8) & 0xff,
    events.length & 0xff,
    ...events,
  ];
}

function midiFile(tracks: number[][], division = 480): Uint8Array {
  return new Uint8Array([
    ...'MThd'.split('').map((char) => char.charCodeAt(0)),
    0,
    0,
    0,
    6,
    0,
    1,
    (tracks.length >> 8) & 0xff,
    tracks.length & 0xff,
    (division >> 8) & 0xff,
    division & 0xff,
    ...tracks.flatMap(track),
  ]);
}

/** Tempo 500000µs/qn at 0, program 5, A4 on at 0, off at 480, C5 on/off via running status. */
const song = midiFile([
  [
    ...vlq(0),
    0xff,
    0x51,
    0x03,
    0x07,
    0xa1,
    0x20,
    ...vlq(0),
    0xc0,
    5,
    ...vlq(0),
    0x90,
    69,
    100,
    ...vlq(480),
    0x80,
    69,
    64,
    ...vlq(0),
    0x90,
    72,
    127,
    ...vlq(240),
    72,
    0,
    ...vlq(0),
    0xff,
    0x2f,
    0x00,
  ],
]);

describe('parseMidiFile', () => {
  test('parses header, tempo, program and running-status notes', () => {
    const { ok, issues, file } = parseMidiFile(song);
    expect(ok).toBe(true);
    expect(issues).toEqual([]);
    expect(file?.format).toBe(1);
    expect(file?.ticksPerQuarter).toBe(480);
    expect(file?.tracks[0]?.events.map((event) => event.kind)).toEqual([
      'tempo',
      'program',
      'note-on',
      'note-off',
      'note-on',
      'note-off',
      'end-of-track',
    ]);
  });

  test('bad magic and truncated tracks are named refusals', () => {
    expect(parseMidiFile(new Uint8Array([1, 2, 3, 4])).issues[0]?.code).toBe('bad-magic');
    const truncated = song.subarray(0, song.length - 3);
    const result = parseMidiFile(truncated);
    expect(result.ok).toBe(false);
    expect(result.issues[0]?.code).toBe('truncated');
  });
});

describe('midiTimeline', () => {
  test('pairs notes with program, tick and second times, frequency', () => {
    const { file } = parseMidiFile(song);
    if (!file) throw new Error('parse failed');
    const timeline = midiTimeline(file);
    expect(timeline.issues).toEqual([]);
    expect(timeline.channels).toEqual([0]);
    expect(timeline.durationTicks).toBe(720);
    expect(timeline.durationSeconds).toBeCloseTo(0.75);
    expect(timeline.notes).toHaveLength(2);
    expect(timeline.notes[0]).toMatchObject({
      note: 69,
      velocity: 100,
      program: 5,
      startTick: 0,
      endTick: 480,
      startSeconds: 0,
      endSeconds: 0.5,
      frequencyHz: 440,
    });
    expect(timeline.notes[1]?.note).toBe(72);
    expect(timeline.notes[1]?.endSeconds).toBeCloseTo(0.75);
  });

  test('a tempo change bends later note times', () => {
    const bytes = midiFile([
      [
        ...vlq(0),
        0x90,
        60,
        90,
        ...vlq(480),
        0xff,
        0x51,
        0x03,
        0x0f,
        0x42,
        0x40,
        ...vlq(480),
        0x80,
        60,
        0,
        ...vlq(0),
        0xff,
        0x2f,
        0x00,
      ],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    // 480 ticks at default 500000µs/qn = 0.5s, then 480 at 1000000µs/qn = 1s.
    expect(midiTimeline(file).notes[0]?.endSeconds).toBeCloseTo(1.5);
  });

  test('an unmatched note-off is a named issue, notes still listed', () => {
    const bytes = midiFile([
      [...vlq(0), 0x80, 60, 0, ...vlq(0), 0x90, 62, 80, ...vlq(120), 0x80, 62, 0],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    const timeline = midiTimeline(file);
    expect(timeline.issues.map((issue) => issue.code)).toEqual(['unmatched-note-off']);
    expect(timeline.notes.map((note) => note.note)).toEqual([62]);
  });
});

describe('midiRenderSchedule', () => {
  test('voices carry sample positions and velocity gain', () => {
    const { file } = parseMidiFile(song);
    if (!file) throw new Error('parse failed');
    const schedule = midiRenderSchedule(file, 48_000);
    expect(schedule.totalSamples).toBe(36_000);
    expect(schedule.voices[0]).toMatchObject({ startSample: 0, endSample: 24_000 });
    expect(schedule.voices[0]?.gain).toBeCloseTo((100 / 127) ** 2);
    expect(schedule.voices[1]).toMatchObject({ startSample: 24_000, endSample: 36_000, gain: 1 });
  });
});

describe('midiTimeline pedals and channel controllers', () => {
  test('sustain pedal holds a released note until the pedal lifts', () => {
    const bytes = midiFile([
      [
        ...vlq(0),
        0xb0,
        64,
        127,
        ...vlq(0),
        0x90,
        60,
        90,
        ...vlq(480),
        0x80,
        60,
        0,
        ...vlq(480),
        0xb0,
        64,
        0,
        ...vlq(0),
        0xff,
        0x2f,
        0x00,
      ],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    const timeline = midiTimeline(file);
    expect(timeline.issues).toEqual([]);
    expect(timeline.notes).toHaveLength(1);
    expect(timeline.notes[0]).toMatchObject({ note: 60, startTick: 0, endTick: 960 });
    expect(timeline.notes[0]?.endSeconds).toBeCloseTo(1);
  });

  test('sostenuto holds only notes sounding when it went down', () => {
    const bytes = midiFile([
      [
        ...vlq(0),
        0x90,
        60,
        90,
        ...vlq(0),
        0xb0,
        66,
        127,
        ...vlq(0),
        0x90,
        64,
        90,
        ...vlq(480),
        0x80,
        60,
        0,
        ...vlq(0),
        0x80,
        64,
        0,
        ...vlq(480),
        0xb0,
        66,
        0,
        ...vlq(0),
        0xff,
        0x2f,
        0x00,
      ],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    const notes = midiTimeline(file).notes;
    expect(notes.find((note) => note.note === 60)?.endTick).toBe(960);
    expect(notes.find((note) => note.note === 64)?.endTick).toBe(480);
  });

  test('all-sound-off ends a pedal-held note immediately; reset-controllers lifts pedals', () => {
    const silenced = midiFile([
      [
        ...vlq(0),
        0xb0,
        64,
        127,
        ...vlq(0),
        0x90,
        60,
        90,
        ...vlq(240),
        0xb0,
        120,
        0,
        ...vlq(720),
        0xff,
        0x2f,
        0x00,
      ],
    ]);
    const reset = midiFile([
      [
        ...vlq(0),
        0xb0,
        7,
        0,
        ...vlq(0),
        0xb0,
        64,
        127,
        ...vlq(0),
        0x90,
        60,
        90,
        ...vlq(480),
        0x80,
        60,
        0,
        ...vlq(480),
        0xb0,
        121,
        0,
        ...vlq(0),
        0x90,
        62,
        90,
        ...vlq(480),
        0x80,
        62,
        0,
      ],
    ]);
    const silencedFile = parseMidiFile(silenced).file;
    const resetFile = parseMidiFile(reset).file;
    if (!silencedFile || !resetFile) throw new Error('parse failed');
    expect(midiTimeline(silencedFile).notes[0]?.endTick).toBe(240);
    const resetNotes = midiTimeline(resetFile).notes;
    expect(resetNotes[0]?.endTick).toBe(960);
    // CC121 restored the default channel volume (100) for the next note.
    expect(resetNotes[1]?.channelGain).toBeCloseTo(100 / 127);
  });

  test('pan, volume and expression at note start land on the note', () => {
    const bytes = midiFile([
      [
        ...vlq(0),
        0xb0,
        10,
        0,
        ...vlq(0),
        0xb0,
        7,
        127,
        ...vlq(0),
        0xb0,
        11,
        64,
        ...vlq(0),
        0x90,
        69,
        127,
        ...vlq(480),
        0x80,
        69,
        0,
      ],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    expect(midiTimeline(file).notes[0]).toMatchObject({ pan: -1 });
    expect(midiTimeline(file).notes[0]?.channelGain).toBeCloseTo(64 / 127);
  });
});

function rms(samples: Float32Array, fromFrame: number, toFrame: number): number {
  let sum = 0;
  let count = 0;
  for (let frame = fromFrame; frame < toFrame; frame++) {
    for (let channel = 0; channel < 2; channel++) {
      const value = samples[frame * 2 + channel] ?? 0;
      sum += value * value;
      count++;
    }
  }
  return Math.sqrt(sum / Math.max(count, 1));
}

describe('renderMidiToPcm', () => {
  test('renders the song to stereo PCM with a release tail, deterministically', () => {
    const { file } = parseMidiFile(song);
    if (!file) throw new Error('parse failed');
    const render = renderMidiToPcm(file, { sampleRate: 8000 });
    expect(render.issues).toEqual([]);
    expect(render.channels).toBe(2);
    // 0.75s of notes + 0.25s release tail at 8kHz, interleaved stereo.
    expect(render.samples).toHaveLength(16_000);
    expect(render.durationSeconds).toBeCloseTo(1);
    expect(render.peak).toBeGreaterThan(0.1);
    expect(render.peak).toBeLessThanOrEqual(1);
    expect(rms(render.samples, 0, 4000)).toBeGreaterThan(0.05);
    expect(renderMidiToPcm(file, { sampleRate: 8000 }).samples).toEqual(render.samples);
  });

  test('leading silence is exact, hard-left pan silences the right channel, pitch is A4', () => {
    const bytes = midiFile([
      [
        ...vlq(0),
        0xb0,
        10,
        0,
        ...vlq(0),
        0xc0,
        72,
        ...vlq(480),
        0x90,
        69,
        127,
        ...vlq(480),
        0x80,
        69,
        0,
      ],
    ]);
    const { file } = parseMidiFile(bytes);
    if (!file) throw new Error('parse failed');
    const render = renderMidiToPcm(file, { sampleRate: 8000, releaseSeconds: 0 });
    // Note starts at 0.5s = frame 4000.
    expect([...render.samples.subarray(0, 8000)].every((sample) => sample === 0)).toBe(true);
    let rightPeak = 0;
    let leftPeak = 0;
    let crossings = 0;
    let previous = 0;
    for (let frame = 4000; frame < 8000; frame++) {
      const left = render.samples[frame * 2] ?? 0;
      rightPeak = Math.max(rightPeak, Math.abs(render.samples[frame * 2 + 1] ?? 0));
      leftPeak = Math.max(leftPeak, Math.abs(left));
      if (previous !== 0 && Math.sign(left) !== Math.sign(previous)) crossings++;
      if (left !== 0) previous = left;
    }
    expect(rightPeak).toBe(0);
    expect(leftPeak).toBeGreaterThan(0.1);
    // 440Hz over 0.5s crosses zero about 440 times.
    expect(crossings).toBeGreaterThan(400);
    expect(crossings).toBeLessThan(480);
  });

  test('velocity drives loudness and GM drums decay like hits, not notes', () => {
    const noteFile = (velocity: number) =>
      parseMidiFile(midiFile([[...vlq(0), 0x90, 69, velocity, ...vlq(480), 0x80, 69, 0]])).file;
    const loud = noteFile(127);
    const quiet = noteFile(32);
    const drums = parseMidiFile(
      midiFile([
        [
          ...vlq(0),
          0x99,
          36,
          127,
          ...vlq(0),
          0x99,
          42,
          100,
          ...vlq(480),
          0x89,
          36,
          0,
          ...vlq(0),
          0x89,
          42,
          0,
        ],
      ]),
    ).file;
    if (!loud || !quiet || !drums) throw new Error('parse failed');
    const loudRender = renderMidiToPcm(loud, { sampleRate: 8000 });
    const quietRender = renderMidiToPcm(quiet, { sampleRate: 8000 });
    expect(rms(loudRender.samples, 0, 4000)).toBeGreaterThan(rms(quietRender.samples, 0, 4000) * 4);
    const drumRender = renderMidiToPcm(drums, { sampleRate: 8000 });
    expect(drumRender.peak).toBeGreaterThan(0.1);
    expect(rms(drumRender.samples, 0, 400)).toBeGreaterThan(
      rms(drumRender.samples, 3200, 4000) * 5,
    );
  });

  test('invalid sample rate and over-long renders are named refusals', () => {
    const { file } = parseMidiFile(song);
    if (!file) throw new Error('parse failed');
    const badRate = renderMidiToPcm(file, { sampleRate: 100 });
    expect(badRate.issues[0]?.code).toBe('invalid-sample-rate');
    expect(badRate.samples).toHaveLength(0);
    const tooLong = renderMidiToPcm(file, { maxDurationSeconds: 0.5 });
    expect(tooLong.issues.at(-1)?.code).toBe('render-too-long');
    expect(tooLong.samples).toHaveLength(0);
  });
});

describe('encodeWavPcm16', () => {
  test('writes a RIFF/WAVE header and clamped 16-bit samples', () => {
    const wav = encodeWavPcm16(new Float32Array([0, 1, -1, 0.5, 2]), 44_100, 2);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const text = (offset: number, length: number) =>
      String.fromCharCode(...wav.subarray(offset, offset + length));
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(text(36, 4)).toBe('data');
    expect(view.getUint32(4, true)).toBe(36 + 10);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44_100);
    expect(view.getUint32(40, true)).toBe(10);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(0x7fff);
    expect(view.getInt16(48, true)).toBe(-0x7fff);
    expect(view.getInt16(52, true)).toBe(0x7fff);
  });

  test('a rendered song encodes to a WAV of exactly header + samples', () => {
    const { file } = parseMidiFile(song);
    if (!file) throw new Error('parse failed');
    const render = renderMidiToPcm(file, { sampleRate: 8000 });
    const wav = encodeWavPcm16(render.samples, render.sampleRate, render.channels);
    expect(wav).toHaveLength(44 + render.samples.length * 2);
  });
});
