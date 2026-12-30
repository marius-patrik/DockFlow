import { describe, expect, test } from 'bun:test';
import {
  assessHardLimits,
  VIDEO_HARD_LIMITS,
} from '../../../packages/client/src/lib/video-hard-limits';

describe('video hard limits (§30)', () => {
  test('catalogue covers all 8 §30 boxes with statements + web/tauri', () => {
    expect(VIDEO_HARD_LIMITS).toHaveLength(8);
    expect(
      VIDEO_HARD_LIMITS.map((entry) => [
        entry.statement.length,
        entry.web.length,
        entry.tauri.length,
      ]),
    ).toEqual([
      [115, 106, 127],
      [128, 115, 103],
      [121, 89, 68],
      [120, 62, 69],
      [164, 82, 93],
      [117, 83, 97],
      [143, 50, 75],
      [126, 96, 82],
    ]);
    const ids = VIDEO_HARD_LIMITS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(8);
  });

  test('probe folds EME + hardware decode into live verdicts', () => {
    const verdicts = assessHardLimits({
      shell: 'web',
      emeKeySystems: ['Widevine'],
      hardwareDecode: { 'H.264': true, HEVC: false },
    });
    expect(verdicts.find((v) => v.id === 'drm-eme')?.live).toContain('widevine');
    expect(verdicts.find((v) => v.id === 'hardware-codecs')?.live).toContain('H.264: hardware');
    expect(verdicts.find((v) => v.id === 'hardware-codecs')?.live).toContain('HEVC: software');
  });

  test('absent probe stays honest unknown, never guessed', () => {
    const verdicts = assessHardLimits({});
    expect(verdicts.find((v) => v.id === 'drm-eme')?.live).toContain('No EME');
    expect(verdicts.find((v) => v.id === 'hardware-codecs')?.live).toContain('unavailable');
    expect(verdicts.find((v) => v.id === 'capture-disc-access')?.live).toContain('unknown');
  });

  test('tauri shell gets desktop statements', () => {
    const verdicts = assessHardLimits({ shell: 'tauri', bitstreamPassthrough: true });
    expect(verdicts.find((v) => v.id === 'capture-disc-access')?.live).toContain('Desktop shell');
    expect(verdicts.find((v) => v.id === 'bitstream-passthrough')?.live).toContain('reports');
  });
});
