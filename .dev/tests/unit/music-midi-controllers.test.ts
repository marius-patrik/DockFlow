import { describe, expect, test } from 'bun:test';
import { parseMidiFile } from '../../../packages/client/src/lib/parse-midi-file';
import type { MidiEvent, MidiFile } from '../../../plugins/music/functions/music-midi';
import {
  midiControllerAutomation,
  midiControllerDefaults,
  midiControllerStateAt,
  midiNoteControllerSegments,
} from '../../../plugins/music/functions/music-midi-controllers';

function fileOf(events: MidiEvent[]): MidiFile {
  return { format: 1, ticksPerQuarter: 480, smpte: undefined, tracks: [{ events }] };
}

const cc = (tick: number, channel: number, controller: number, value: number): MidiEvent => ({
  tick,
  kind: 'control',
  channel,
  controller,
  value,
});

describe('midiControllerAutomation', () => {
  test('GM defaults: volume 100, expression full, pan centred equal-power', () => {
    const state = midiControllerDefaults();
    expect(state.values.volume).toBe(100 << 7);
    expect(state.values.expression).toBe(16_383);
    expect(state.expression).toBe(1);
    expect(state.pan).toBe(0);
    expect(state.panLeft).toBeCloseTo(Math.SQRT1_2);
    expect(state.panRight).toBeCloseTo(Math.SQRT1_2);
    expect(state.gain).toBeCloseTo(((100 << 7) / 16_383) ** 2);
    expect(state.values.reverb).toBe(40 << 7);
    expect(state.values.brightness).toBe(8192);
  });

  test('mid-note expression and pan moves land as step-held points', () => {
    const automation = midiControllerAutomation(
      fileOf([
        cc(0, 0, 7, 127),
        cc(240, 0, 11, 64), // expression halves mid-note
        cc(480, 0, 10, 0), // pan hard left
        cc(720, 0, 10, 127), // pan hard right (MSB only)
      ]),
    );
    expect(automation.channels).toEqual([0]);
    const points = automation.byChannel.get(0) ?? [];
    expect(points.map((p) => [p.tick, p.name])).toEqual([
      [0, 'volume'],
      [240, 'expression'],
      [480, 'pan'],
      [720, 'pan'],
    ]);
    // Step-held: just before the move the old value still holds.
    expect(midiControllerStateAt(automation, 0, 239).expression).toBe(1);
    expect(midiControllerStateAt(automation, 0, 240).expression).toBeCloseTo((64 << 7) / 16_383);
    const left = midiControllerStateAt(automation, 0, 480);
    expect(left.pan).toBe(-1);
    expect(left.panLeft).toBeCloseTo(1);
    expect(left.panRight).toBeCloseTo(0);
    const right = midiControllerStateAt(automation, 0, 720);
    expect(right.pan).toBeCloseTo(((127 << 7) - 8192) / 8192);
    expect(right.panRight).toBeGreaterThan(right.panLeft);
    // Gain follows volume × expression, both squared.
    expect(left.gain).toBeCloseTo(((127 << 7) / 16_383) ** 2 * ((64 << 7) / 16_383) ** 2);
  });

  test('14-bit LSB partners refine, MSB entry resets the fine part', () => {
    const automation = midiControllerAutomation(
      fileOf([
        cc(0, 1, 10, 64), // pan MSB centre
        cc(10, 1, 42, 127), // pan LSB: just right of centre
        cc(20, 1, 10, 64), // MSB again: fine part drops
        cc(30, 1, 43, 64), // expression LSB against default full MSB
      ]),
    );
    expect(midiControllerStateAt(automation, 1, 10).values.pan).toBe(8192 + 127);
    expect(midiControllerStateAt(automation, 1, 10).pan).toBeCloseTo(127 / 8192);
    expect(midiControllerStateAt(automation, 1, 20).values.pan).toBe(8192);
    expect(midiControllerStateAt(automation, 1, 30).values.expression).toBe((127 << 7) | 64);
    const points = automation.byChannel.get(1) ?? [];
    expect(points.map((p) => p.controller)).toEqual([10, 42, 10, 43]);
  });

  test('CC121 resets modulation and expression, volume and pan survive', () => {
    const automation = midiControllerAutomation(
      fileOf([
        cc(0, 0, 1, 90),
        cc(0, 0, 11, 20),
        cc(0, 0, 7, 50),
        cc(0, 0, 10, 100),
        cc(480, 0, 121, 0),
      ]),
    );
    const after = midiControllerStateAt(automation, 0, 480);
    expect(after.values.modulation).toBe(0);
    expect(after.expression).toBe(1);
    expect(after.values.volume).toBe(50 << 7);
    expect(after.values.pan).toBe(100 << 7);
    expect(automation.byChannel.get(0)?.at(-1)?.name).toBe('resetAllControllers');
  });

  test('pedals, RPN/data entry, bank select and channel mode emit no points', () => {
    const automation = midiControllerAutomation(
      fileOf([
        cc(0, 0, 64, 127), // sustain pedal — pedal slice
        cc(0, 0, 66, 127), // sostenuto — pedal slice
        cc(0, 0, 101, 0), // RPN select — pitch-bend slice
        cc(0, 0, 100, 0),
        cc(0, 0, 6, 12), // data entry coarse
        cc(0, 0, 38, 50), // data entry fine
        cc(0, 0, 0, 3), // bank select MSB
        cc(0, 0, 32, 3), // bank select LSB
        cc(0, 0, 120, 0), // all sound off — pedal slice
        cc(0, 0, 123, 0), // all notes off — pedal slice
        cc(10, 0, 74, 96), // brightness — tracked here
      ]),
    );
    const points = automation.byChannel.get(0) ?? [];
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ tick: 10, controller: 74, name: 'brightness' });
    expect(points[0]?.state.brightness).toBeCloseTo((96 << 7) / 16_383);
  });

  test('channels are independent and defaults hold before any point', () => {
    const automation = midiControllerAutomation(fileOf([cc(100, 3, 7, 0), cc(50, 1, 93, 127)]));
    expect(automation.channels).toEqual([1, 3]);
    expect(midiControllerStateAt(automation, 3, 99).values.volume).toBe(100 << 7);
    expect(midiControllerStateAt(automation, 3, 100).gain).toBe(0);
    expect(midiControllerStateAt(automation, 1, 100).chorus).toBeCloseTo((127 << 7) / 16_383);
    expect(midiControllerStateAt(automation, 9, 100)).toEqual(midiControllerDefaults());
  });
});

describe('midiNoteControllerSegments', () => {
  test('a note splits at mid-note moves and tiles its span exactly', () => {
    const automation = midiControllerAutomation(
      fileOf([
        cc(0, 0, 11, 127),
        cc(240, 0, 11, 32),
        cc(240, 0, 10, 127), // same tick: collapses into one boundary
        cc(480, 0, 11, 127),
        cc(960, 0, 11, 0), // at note end: no segment
      ]),
    );
    const segments = midiNoteControllerSegments(automation, {
      channel: 0,
      startTick: 0,
      endTick: 960,
    });
    expect(segments.map((s) => [s.startTick, s.endTick])).toEqual([
      [0, 240],
      [240, 480],
      [480, 960],
    ]);
    expect(segments[0]?.gain).toBeGreaterThan(segments[1]?.gain ?? 0);
    expect(segments[1]?.state.pan).toBeGreaterThan(0.9);
    expect(segments[1]?.panRight).toBeGreaterThan(segments[1]?.panLeft ?? 0);
    expect(segments[2]?.state.expression).toBeCloseTo((127 << 7) / 16_383);
    // Tiling invariant: contiguous, covering [start, end).
    let cursor = 0;
    for (const segment of segments) {
      expect(segment.startTick).toBe(cursor);
      cursor = segment.endTick;
    }
    expect(cursor).toBe(960);
  });

  test('controller at the note start tick applies; untouched channel is one default segment', () => {
    const automation = midiControllerAutomation(fileOf([cc(480, 2, 7, 127)]));
    const [segment] = midiNoteControllerSegments(automation, {
      channel: 2,
      startTick: 480,
      endTick: 960,
    });
    expect(segment?.state.values.volume).toBe(127 << 7);
    const plain = midiNoteControllerSegments(automation, {
      channel: 5,
      startTick: 0,
      endTick: 480,
    });
    expect(plain).toHaveLength(1);
    expect(plain[0]?.state).toEqual(midiControllerDefaults());
    expect(
      midiNoteControllerSegments(automation, { channel: 5, startTick: 480, endTick: 480 }),
    ).toEqual([]);
  });

  test('expression sweep is monotonic in gain across segments', () => {
    const events: MidiEvent[] = [];
    for (let step = 0; step <= 8; step++) events.push(cc(step * 120, 0, 11, step * 15));
    const automation = midiControllerAutomation(fileOf(events));
    const segments = midiNoteControllerSegments(automation, {
      channel: 0,
      startTick: 0,
      endTick: 1080,
    });
    const gains = segments.map((s) => s.gain);
    expect(gains).toEqual([...gains].sort((a, b) => a - b));
    expect(gains[0]).toBe(0);
    expect(gains.at(-1)).toBeGreaterThan(0);
  });

  test('end-to-end: parsed SMF control changes drive the segments', () => {
    // Format 0, PPQ 480: CC11=127, note 69 on, +240 CC11=0, +240 note off.
    const track = [
      0x00, 0xb0, 11, 127, 0x00, 0x90, 69, 100, 0x81, 0x70, 0xb0, 11, 0, 0x81, 0x70, 0x80, 69, 64,
      0x00, 0xff, 0x2f, 0x00,
    ];
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('MThd'),
      0,
      0,
      0,
      6,
      0,
      0,
      0,
      1,
      0x01,
      0xe0,
      ...new TextEncoder().encode('MTrk'),
      0,
      0,
      0,
      track.length,
      ...track,
    ]);
    const parsed = parseMidiFile(bytes);
    expect(parsed.ok).toBe(true);
    if (!parsed.file) throw new Error('expected a parsed file');
    const automation = midiControllerAutomation(parsed.file);
    const segments = midiNoteControllerSegments(automation, {
      channel: 0,
      startTick: 0,
      endTick: 480,
    });
    expect(segments.map((s) => [s.startTick, s.endTick])).toEqual([
      [0, 240],
      [240, 480],
    ]);
    expect(segments[0]?.gain).toBeGreaterThan(0);
    expect(segments[1]?.gain).toBe(0);
  });
});
