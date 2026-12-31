import { describe, expect, test } from 'bun:test';
import type { MidiEvent, MidiFile } from '@dockflow/plugin-music/functions/music-midi';

import {
  midiNoteBendSegments,
  midiPitchBendAt,
  midiPitchBendAutomation,
} from '../../../packages/client/src/lib/music-midi-pitch-bend';
import { parseMidiFile } from '../../../packages/client/src/lib/parse-midi-file';

function fileOf(events: MidiEvent[]): MidiFile {
  return { format: 1, ticksPerQuarter: 480, smpte: undefined, tracks: [{ events }] };
}

const bend = (tick: number, channel: number, value: number): MidiEvent => ({
  tick,
  kind: 'pitch-bend',
  channel,
  value,
});
const cc = (tick: number, channel: number, controller: number, value: number): MidiEvent => ({
  tick,
  kind: 'control',
  channel,
  controller,
  value,
});

describe('midiPitchBendAutomation', () => {
  test('default ±2 semitones: full up/down/centre map exactly', () => {
    const automation = midiPitchBendAutomation(
      fileOf([bend(0, 0, 16_383), bend(480, 0, 0), bend(960, 0, 8192)]),
    );
    expect(automation.channels).toEqual([0]);
    const points = automation.byChannel.get(0) ?? [];
    expect(points.map((p) => p.tick)).toEqual([0, 480, 960]);
    expect(points[0]?.normalized).toBeCloseTo(8191 / 8192);
    expect(points[0]?.semitones).toBeCloseTo((8191 / 8192) * 2);
    expect(points[1]?.normalized).toBe(-1);
    expect(points[1]?.semitones).toBe(-2);
    expect(points[2]).toMatchObject({ value: 8192, normalized: 0, semitones: 0 });
  });

  test('RPN 0 sets per-channel sensitivity, coarse resets fine, null RPN deselects', () => {
    const automation = midiPitchBendAutomation(
      fileOf([
        bend(0, 0, 16_383),
        // Channel 0: RPN 0, coarse 12, fine 50 cents -> ±12.5.
        cc(10, 0, 101, 0),
        cc(10, 0, 100, 0),
        cc(10, 0, 6, 12),
        cc(20, 0, 38, 50),
        // Null RPN deselects: later data entry must not move sensitivity.
        cc(30, 0, 101, 127),
        cc(30, 0, 100, 127),
        cc(30, 0, 6, 24),
        // Channel 1 never selects RPN 0: data entry is not sensitivity.
        cc(10, 1, 6, 12),
        bend(40, 1, 16_383),
        // A fresh coarse entry on channel 0 drops the fine part.
        cc(50, 0, 101, 0),
        cc(50, 0, 100, 0),
        cc(50, 0, 6, 5),
      ]),
    );
    // Sensitivity changes re-emit the sounding bend at their tick.
    expect(midiPitchBendAt(automation, 0, 15).sensitivitySemitones).toBe(12);
    expect(midiPitchBendAt(automation, 0, 15).semitones).toBeCloseTo((8191 / 8192) * 12);
    expect(midiPitchBendAt(automation, 0, 25).sensitivitySemitones).toBe(12.5);
    expect(midiPitchBendAt(automation, 0, 35).sensitivitySemitones).toBe(12.5);
    expect(midiPitchBendAt(automation, 0, 60).sensitivitySemitones).toBe(5);
    expect(midiPitchBendAt(automation, 1, 40).sensitivitySemitones).toBe(2);
    expect(automation.channels).toEqual([0, 1]);
  });

  test('step-held lookup: centred before first point, last value holds', () => {
    const automation = midiPitchBendAutomation(fileOf([bend(480, 2, 12_288)]));
    expect(midiPitchBendAt(automation, 2, 0)).toMatchObject({
      value: 8192,
      normalized: 0,
      semitones: 0,
      sensitivitySemitones: 2,
    });
    // Half-way up (12288) at ±2 = +1 semitone, held until changed.
    expect(midiPitchBendAt(automation, 2, 480).semitones).toBeCloseTo(1);
    expect(midiPitchBendAt(automation, 2, 100_000).semitones).toBeCloseTo(1);
    expect(midiPitchBendAt(automation, 9, 480).semitones).toBe(0);
  });

  test('parsed SMF pitch-bend and RPN bytes drive the automation end to end', () => {
    // Track: RPN0 coarse 12 at 0, bend full up (0x7f,0x7f) at 0,
    // A4 on at 0, bend centre (0x00,0x40) at 480, A4 off at 960.
    const events = [
      0, 0xb0, 101, 0, 0, 0xb0, 100, 0, 0, 0xb0, 6, 12, 0, 0xe0, 0x7f, 0x7f, 0, 0x90, 69, 100, 0x83,
      0x60, 0xe0, 0x00, 0x40, 0x83, 0x60, 0x80, 69, 0, 0, 0xff, 0x2f, 0,
    ];
    const bytes = new Uint8Array([
      ...'MThd'.split('').map((c) => c.charCodeAt(0)),
      0,
      0,
      0,
      6,
      0,
      1,
      0,
      1,
      0x01,
      0xe0,
      ...'MTrk'.split('').map((c) => c.charCodeAt(0)),
      0,
      0,
      0,
      events.length,
      ...events,
    ]);
    const { ok, file } = parseMidiFile(bytes);
    expect(ok).toBe(true);
    if (!file) throw new Error('parse failed');
    const automation = midiPitchBendAutomation(file);
    expect(midiPitchBendAt(automation, 0, 0).value).toBe(16_383);
    expect(midiPitchBendAt(automation, 0, 0).semitones).toBeCloseTo((8191 / 8192) * 12);
    expect(midiPitchBendAt(automation, 0, 480)).toMatchObject({ value: 8192, semitones: 0 });
  });
});

describe('midiNoteBendSegments', () => {
  test('a note splits at bend points inside it, bent frequencies exact', () => {
    const automation = midiPitchBendAutomation(
      fileOf([bend(0, 0, 8192), bend(240, 0, 12_288), bend(480, 0, 4096), bend(720, 0, 8192)]),
    );
    const segments = midiNoteBendSegments(automation, {
      channel: 0,
      startTick: 0,
      endTick: 960,
      frequencyHz: 440,
    });
    expect(segments.map((s) => [s.startTick, s.endTick])).toEqual([
      [0, 240],
      [240, 480],
      [480, 720],
      [720, 960],
    ]);
    expect(segments.map((s) => s.semitones)).toEqual([0, 1, -1, 0]);
    expect(segments[0]?.frequencyHz).toBe(440);
    expect(segments[1]?.frequencyHz).toBeCloseTo(440 * 2 ** (1 / 12));
    expect(segments[2]?.frequencyHz).toBeCloseTo(440 * 2 ** (-1 / 12));
  });

  test('bend in force at note start applies; other channels do not leak', () => {
    const automation = midiPitchBendAutomation(
      fileOf([bend(0, 0, 12_288), bend(100, 1, 0), bend(200, 0, 12_288)]),
    );
    const segments = midiNoteBendSegments(automation, {
      channel: 0,
      startTick: 50,
      endTick: 300,
      frequencyHz: 440,
    });
    // The repeated same-value point at 200 merges into one segment.
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({ startTick: 50, endTick: 300, semitones: 1 });
    expect(
      midiNoteBendSegments(automation, {
        channel: 0,
        startTick: 300,
        endTick: 300,
        frequencyHz: 440,
      }),
    ).toEqual([]);
  });
});
