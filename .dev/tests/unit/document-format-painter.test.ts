import { describe, expect, test } from 'bun:test';
import {
  applyFormatPainter,
  cancelFormatPainter,
  captureFormatPainter,
  type FormatPainterSource,
  type FormatPainterState,
  idleFormatPainter,
  isFormatPainterArmed,
  pressFormatPainter,
} from '../../../packages/client/src/lib/document/format-painter';

const source: FormatPainterSource = {
  character: { fontFamily: 'Georgia', fontSizePt: 14, shadingColor: '#FFEE00' },
  paragraph: {
    spaceAfterPt: 12,
    indentLevel: 2,
    tabStops: [{ positionCm: 2.54, alignment: 'center', leader: 'dots' }],
  },
};

describe('document format painter', () => {
  test('capture normalises and gates paragraph formatting on the mark', () => {
    const withoutMark = captureFormatPainter(source);
    expect(withoutMark.character.fontFamily).toBe('Georgia');
    expect(withoutMark.character.shadingColor).toBe('#ffee00');
    expect(withoutMark.paragraph).toBeNull();

    const withMark = captureFormatPainter({
      ...source,
      includesParagraphMark: true,
    });
    expect(withMark.paragraph?.spaceAfterPt).toBe(12);
    expect(withMark.paragraph?.tabStops).toEqual([
      { positionCm: 2.54, alignment: 'center', leader: 'dots' },
    ]);
  });

  test('single use paints once, replaces character formatting, then disarms', () => {
    const armed = pressFormatPainter(idleFormatPainter(), source, 1);
    expect(armed.mode).toBe('single');
    expect(isFormatPainterArmed(armed)).toBe(true);

    const painted = applyFormatPainter(armed, {
      character: { fontFamily: 'Arial', underlineStyle: 'wavy' },
      paragraph: { spaceAfterPt: 6, indentLevel: 1 },
    });
    expect(painted.applied).toBe(true);
    expect(painted.character.fontFamily).toBe('Georgia');
    expect(painted.character.fontSizePt).toBe(14);
    // Target-only character formatting does not survive a paint.
    expect(painted.character.underlineStyle).toBeNull();
    // No paragraph mark in the source: target paragraph formatting stays.
    expect(painted.paragraph.spaceAfterPt).toBe(6);
    expect(painted.paragraph.indentLevel).toBe(1);
    expect(painted.state).toEqual({
      mode: 'off',
      snapshot: null,
      applications: 1,
    });

    const refused = applyFormatPainter(painted.state, {
      character: { fontFamily: 'Arial' },
    });
    expect(refused.applied).toBe(false);
    expect(refused.refusal).toBe('format-painter-not-armed');
    expect(refused.character.fontFamily).toBe('Arial');
  });

  test('double-click lock paints repeatedly incl. paragraph, snapshot immutable', () => {
    let state: FormatPainterState = pressFormatPainter(
      idleFormatPainter(),
      { ...source, includesParagraphMark: true },
      2,
    );
    expect(state.mode).toBe('locked');

    const first = applyFormatPainter(state, {
      character: { fontFamily: 'Arial' },
      paragraph: { spaceAfterPt: 6 },
    });
    expect(first.paragraph.spaceAfterPt).toBe(12);
    expect(first.state.mode).toBe('locked');
    expect(first.state.applications).toBe(1);

    // Mutating a painted target must not corrupt the locked snapshot.
    first.character.fontFamily = 'Mutated';
    if (first.paragraph.tabStops?.[0]) {
      first.paragraph.tabStops[0].positionCm = 9.99;
    }
    state = first.state;
    const second = applyFormatPainter(state, {});
    expect(second.character.fontFamily).toBe('Georgia');
    expect(second.paragraph.tabStops?.[0]?.positionCm).toBe(2.54);
    expect(second.state.applications).toBe(2);
  });

  test('pressing while armed or cancelling turns the painter off', () => {
    const armed = pressFormatPainter(idleFormatPainter(3), source, 2);
    expect(pressFormatPainter(armed, source, 1)).toEqual({
      mode: 'off',
      snapshot: null,
      applications: 3,
    });
    expect(cancelFormatPainter(armed)).toEqual({
      mode: 'off',
      snapshot: null,
      applications: 3,
    });
    expect(isFormatPainterArmed(idleFormatPainter())).toBe(false);
  });
});
