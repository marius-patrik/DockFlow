import { describe, expect, test } from 'bun:test';
import {
  midiRenderSchedule,
  midiTimeline,
  parseMidiFile,
} from '../../../packages/client/src/lib/music-midi';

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
