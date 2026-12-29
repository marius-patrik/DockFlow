import { describe, expect, test } from 'bun:test';
import { commitNumericInput } from '../../../packages/client/src/lib/numeric-input/commit-numeric-input';
import { formatNumericInput } from '../../../packages/client/src/lib/numeric-input/format-numeric-input';
import { parseNumericInput } from '../../../packages/client/src/lib/numeric-input/parse-numeric-input';

describe('parseNumericInput', () => {
  test('plain, signed and grouped values', () => {
    expect(parseNumericInput('42')).toBe(42);
    expect(parseNumericInput(' -3.5 ')).toBe(-3.5);
    expect(parseNumericInput('100 000')).toBe(100000);
    expect(parseNumericInput('100 000')).toBe(100000);
    expect(parseNumericInput('.5')).toBe(0.5);
  });

  test('decimal comma and mixed separators', () => {
    expect(parseNumericInput('1,5')).toBe(1.5);
    expect(parseNumericInput('1.234,5')).toBe(1234.5);
    expect(parseNumericInput('1,234.5')).toBe(1234.5);
    expect(parseNumericInput('1,2,3')).toBeNull();
  });

  test('magnitude suffixes', () => {
    expect(parseNumericInput('20k')).toBe(20000);
    expect(parseNumericInput('1.5k')).toBe(1500);
    expect(parseNumericInput('2M')).toBe(2000000);
  });

  test('unit suffix converts into the field unit', () => {
    expect(parseNumericInput('2s', 'ms')).toBe(2000);
    expect(parseNumericInput('500ms', 's')).toBe(0.5);
    expect(parseNumericInput('1,5min', 's')).toBe(90);
    expect(parseNumericInput('2h', 'min')).toBe(120);
    expect(parseNumericInput('1GB', 'MB')).toBe(1000);
    expect(parseNumericInput('250MB', 'MB')).toBe(250);
    expect(parseNumericInput('16px', 'px')).toBe(16);
    expect(parseNumericInput('50%', '%')).toBe(50);
  });

  test('junk and wrong units are null, never a guess', () => {
    expect(parseNumericInput('')).toBeNull();
    expect(parseNumericInput('abc')).toBeNull();
    expect(parseNumericInput('12px')).toBeNull();
    expect(parseNumericInput('12em', 'px')).toBeNull();
    expect(parseNumericInput('1.2.3')).toBeNull();
    expect(parseNumericInput('--5')).toBeNull();
  });
});

describe('formatNumericInput', () => {
  test('locale grouping and decimal separator', () => {
    expect(formatNumericInput(100000, { locale: 'en' })).toBe('100,000');
    expect(formatNumericInput(1.5, { locale: 'sk', step: 0.5 })).toBe('1,5');
    expect(formatNumericInput(1.5, { locale: 'cs', step: 0.05 })).toBe('1,5');
  });

  test('step controls decimal places', () => {
    expect(formatNumericInput(2, { step: 1 })).toBe('2');
    expect(formatNumericInput(1.25, { step: 0.25 })).toBe('1.25');
    expect(formatNumericInput(1.2, { step: 0.25 })).toBe('1.2');
  });
});

describe('commitNumericInput', () => {
  test('clamps to min/max', () => {
    expect(commitNumericInput('99999', { min: 100, max: 60000, step: 100 })).toBe(60000);
    expect(commitNumericInput('1', { min: 100, max: 60000, step: 100 })).toBe(100);
  });

  test('snaps to step anchored at min', () => {
    expect(commitNumericInput('257', { min: 180, max: 480, step: 4 })).toBe(256);
    expect(commitNumericInput('259', { min: 180, max: 480, step: 4 })).toBe(260);
    expect(commitNumericInput('1,53', { min: 1, max: 2.5, step: 0.05 })).toBe(1.55);
  });

  test('unit conversion then clamp', () => {
    expect(commitNumericInput('2s', { unit: 'ms', min: 100, max: 60000, step: 100 })).toBe(2000);
    expect(commitNumericInput('5min', { unit: 's', min: 0, max: 3600, step: 1 })).toBe(300);
  });

  test('float noise rounded, invalid is null', () => {
    expect(commitNumericInput('0.30000000004', { step: 0.1 })).toBe(0.3);
    expect(commitNumericInput('nope', { step: 1 })).toBeNull();
    expect(commitNumericInput('', { step: 1 })).toBeNull();
  });

  // Field configs the 3D (blender) sections render (TODO row 53):
  // bounds match the section normalisers, so a typed value commits
  // exactly what the engine would keep.
  test('render output fields clamp to normaliser bounds', () => {
    const width = { min: 4, max: 65536, step: 1, unit: 'px' };
    expect(commitNumericInput('1920px', width)).toBe(1920);
    expect(commitNumericInput('2', width)).toBe(4);
    expect(commitNumericInput('999999', width)).toBe(65536);
    expect(commitNumericInput('50%', { min: 1, max: 1000, step: 1, unit: '%' })).toBe(50);
    expect(commitNumericInput('0', { min: 1, max: 1048576, step: 1 })).toBe(1);
  });

  test('sequencer fps and workspace preferences snap and clamp', () => {
    expect(commitNumericInput('24fps', { min: 1, max: 240, step: 1, unit: 'fps' })).toBe(24);
    expect(commitNumericInput('480', { min: 1, max: 240, step: 1, unit: 'fps' })).toBe(240);
    expect(commitNumericInput('1,3', { min: 0.5, max: 4, step: 0.25 })).toBe(1.25);
    expect(commitNumericInput('40px', { min: 8, max: 32, step: 1, unit: 'px' })).toBe(32);
  });

  test('grease-pencil brush fields keep their floors', () => {
    expect(commitNumericInput('0', { min: 0.001, step: 0.001 })).toBe(0.001);
    expect(commitNumericInput('0,05', { min: 0.001, step: 0.001 })).toBe(0.05);
    expect(commitNumericInput('2', { min: 0, max: 1, step: 0.1 })).toBe(1);
  });

  // Field configs the Video sections render (TODO row 53): typed
  // units convert into the field unit, bounds clamp, clearing
  // commits nothing.
  test('video fields convert units and clamp to their bounds', () => {
    expect(commitNumericInput('1000nits', { min: 0, max: 10000, step: 1, unit: 'nits' })).toBe(
      1000,
    );
    expect(commitNumericInput('240fps', { min: 1, max: 120, step: 1, unit: 'fps' })).toBe(120);
    expect(commitNumericInput('200%', { min: 0, max: 150, step: 1, unit: '%' })).toBe(150);
    expect(commitNumericInput('2s', { min: 500, max: 10000, step: 250, unit: 'ms' })).toBe(2000);
    expect(commitNumericInput('1h', { min: 1, max: 1440, step: 1, unit: 'min' })).toBe(60);
    expect(commitNumericInput('', { min: 0, max: 100, step: 1, unit: '%' })).toBeNull();
  });

  test('video channel-matrix gains snap to tenths within range', () => {
    const gain = { min: -2, max: 2, step: 0.1 };
    expect(commitNumericInput('0,5', gain)).toBe(0.5);
    expect(commitNumericInput('-3', gain)).toBe(-2);
    expect(commitNumericInput('1.26', gain)).toBe(1.3);
  });

  // Field configs the Document bars render (TODO row 53): bounds
  // match the old markup, typed units convert, clearing commits
  // nothing instead of the old 0/fallback.
  test('document bar fields clamp, convert units and keep value on clear', () => {
    expect(commitNumericInput('0', { min: 1, max: 99, step: 1 })).toBe(1);
    expect(commitNumericInput('', { min: 1, max: 9, step: 1 })).toBeNull();
    expect(commitNumericInput('2cm', { min: 0.1, max: 5, step: 0.1, unit: 'cm' })).toBe(2);
    expect(commitNumericInput('0,53', { min: 0.1, max: 5, step: 0.1, unit: 'cm' })).toBe(0.5);
    expect(commitNumericInput('400%', { min: 50, max: 300, step: 10, unit: '%' })).toBe(300);
    expect(commitNumericInput('1', { min: 2, max: 16, step: 1 })).toBe(2);
  });

  // Field configs the Sheet sections render (TODO row 53): iteration
  // bounds clamp, margins accept typed lengths in cm/mm and convert
  // to inches, scale/zoom percent clamps, clearing commits nothing
  // instead of the old 0/fallback.
  test('sheet fields clamp, convert lengths and keep value on clear', () => {
    expect(commitNumericInput('0', { min: 1, max: 32767, step: 1 })).toBe(1);
    expect(commitNumericInput('0,0015', { min: 0, step: 0.0001 })).toBe(0.0015);
    expect(commitNumericInput('2.54cm', { min: 0, max: 10, step: 0.05, unit: 'in' })).toBe(1);
    expect(commitNumericInput('12.7mm', { min: 0, max: 10, step: 0.05, unit: 'in' })).toBe(0.5);
    expect(commitNumericInput('1in', { min: 0.1, max: 5, step: 0.1, unit: 'cm' })).toBe(2.5);
    expect(commitNumericInput('500%', { min: 10, max: 400, step: 1, unit: '%' })).toBe(400);
    expect(commitNumericInput('', { min: 0, step: 1 })).toBeNull();
  });

  // Field configs the Slide sections render (TODO row 53): deck size
  // and grid spacing clamp in inches with typed cm converting, table
  // columns/rows clamp to their dialog bounds, fill scale/offset
  // percent parses, clearing commits nothing instead of the old 0.
  test('slide fields clamp, convert lengths and keep value on clear', () => {
    expect(commitNumericInput('0', { min: 1, max: 30, step: 0.1, unit: 'in' })).toBe(1);
    expect(commitNumericInput('25.4cm', { min: 1, max: 30, step: 0.1, unit: 'in' })).toBe(10);
    expect(commitNumericInput('0', { min: 0.01, max: 5, step: 0.01, unit: 'in' })).toBe(0.01);
    expect(commitNumericInput('99', { min: 1, max: 20, step: 1 })).toBe(20);
    expect(commitNumericInput('99', { min: 1, max: 50, step: 1 })).toBe(50);
    expect(commitNumericInput('150%', { step: 1, unit: '%' })).toBe(150);
    expect(commitNumericInput('', { min: 1, max: 30, step: 0.1, unit: 'in' })).toBeNull();
  });

  // Field configs the Illustrator gradient/pattern editors render
  // (TODO row 53): angle/tile bounds clamp, aspect snaps to tenths,
  // percent fields parse typed %, clearing commits nothing instead
  // of the old mid-edit parse.
  test('illustrator fields clamp, snap and keep value on clear', () => {
    expect(commitNumericInput('720', { min: -360, max: 360, step: 1 })).toBe(360);
    expect(commitNumericInput('1,26', { min: 0.1, max: 4, step: 0.1 })).toBe(1.3);
    expect(commitNumericInput('150%', { min: 0, max: 100, step: 1, unit: '%' })).toBe(100);
    expect(commitNumericInput('1', { min: 2, max: 2000, step: 1 })).toBe(2);
    expect(commitNumericInput('99', { min: 1, max: 9, step: 1 })).toBe(9);
    expect(commitNumericInput('', { min: 0, max: 100, step: 1 })).toBeNull();
  });

  // Field configs the Image sections render (TODO row 53): amount
  // and bend clamp to their preview bounds, opacity/contrast snap
  // to twentieths, LUT size and quality clamp, clearing commits
  // nothing instead of the old 0/fallback mid-edit.
  test('image fields clamp, snap and keep value on clear', () => {
    expect(commitNumericInput('150', { min: -100, max: 100, step: 5 })).toBe(100);
    expect(commitNumericInput('0,53', { min: 0, max: 1, step: 0.05 })).toBe(0.55);
    expect(commitNumericInput('1', { min: 2, max: 64, step: 1 })).toBe(2);
    expect(commitNumericInput('0', { min: 1, max: 100, step: 1 })).toBe(1);
    expect(commitNumericInput('0,1', { min: 0.1, max: 8, step: 0.25 })).toBe(0.1);
    expect(commitNumericInput('', { min: 0, max: 250, step: 1 })).toBeNull();
  });

  // Field configs Music/CAD/VS Code Testing render (TODO row 53):
  // speech speed snaps to twentieths, residency cap and part length
  // clamp, typed seconds convert to debounce ms, clearing commits
  // nothing instead of the old 0/fallback mid-edit.
  test('music/cad/testing fields clamp, convert and keep value on clear', () => {
    expect(commitNumericInput('1,53', { min: 0.5, max: 3, step: 0.05 })).toBe(1.55);
    expect(commitNumericInput('10', { min: 50, max: 20000, step: 1 })).toBe(50);
    expect(commitNumericInput('2cm', { min: 1, max: 500, step: 1, unit: 'mm' })).toBe(20);
    expect(commitNumericInput('2s', { min: 100, max: 10000, step: 100, unit: 'ms' })).toBe(2000);
    expect(commitNumericInput('99', { min: 8, max: 32, step: 1, unit: 'px' })).toBe(32);
    expect(commitNumericInput('', { min: 0.5, max: 3, step: 0.05 })).toBeNull();
  });

  // Field configs the KiCad/theme-var sections render (TODO row 53):
  // stackup thickness and margins accept typed cm converting to mm,
  // epsilon clamps to its markup bound, easing snaps to twentieths,
  // clearing commits nothing instead of the old 0/NaN/fallback.
  // CAD part length and VS Code Testing debounce/indent are covered
  // by the music/cad/testing test above (shared fields, one copy).
  test('kicad and theme fields clamp, convert and keep value on clear', () => {
    expect(commitNumericInput('0', { min: 0.001, step: 0.005, unit: 'mm' })).toBe(0.001);
    expect(commitNumericInput('1.6mm', { min: 0.001, step: 0.005, unit: 'mm' })).toBe(1.601);
    expect(commitNumericInput('0', { min: 1, step: 0.1 })).toBe(1);
    expect(commitNumericInput('2.5cm', { min: 0, max: 50, unit: 'mm' })).toBe(25);
    expect(commitNumericInput('0,53', { step: 0.05 })).toBe(0.55);
    expect(commitNumericInput('', { min: 0, max: 50, unit: 'mm' })).toBeNull();
  });

  // Music fields ported from duplicate PR #823: speech speed snaps to
  // twentieths, residency cap clamps, clearing commits nothing.
  test('music fields snap, clamp and keep value on clear', () => {
    expect(commitNumericInput('1,53', { min: 0.5, max: 3, step: 0.05 })).toBe(1.55);
    expect(commitNumericInput('10', { min: 50, max: 20000, step: 1 })).toBe(50);
    expect(commitNumericInput('', { min: 0.5, max: 3, step: 0.05 })).toBeNull();
  });
});
