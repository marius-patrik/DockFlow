import { describe, expect, test } from 'bun:test';
import { cueDuration } from '../../../packages/client/src/lib/sound-cues/cue-duration';
import { cueForCategory } from '../../../packages/client/src/lib/sound-cues/cue-for-category';
import { cueGain } from '../../../packages/client/src/lib/sound-cues/cue-gain';
import { resolveSoundPreferences } from '../../../packages/client/src/lib/sound-cues/resolve-sound-preferences';
import { shouldPlaySoundCue } from '../../../packages/client/src/lib/sound-cues/should-play-sound-cue';
import { soundEventForType } from '../../../packages/client/src/lib/sound-cues/sound-event-for-type';
import {
  DEFAULT_SOUND_PREFERENCES,
  type SoundPreferences,
} from '../../../packages/client/src/lib/sound-cues/sound-preferences';

const at = (hour: number, ms = 0) => new Date(2026, 11, 27, hour, 30, 0, ms);
const on: SoundPreferences = { ...DEFAULT_SOUND_PREFERENCES, enabled: true };

describe('sound cues', () => {
  test('stock defaults are silent and junk resolves to stock', () => {
    expect(DEFAULT_SOUND_PREFERENCES.enabled).toBe(false);
    expect(shouldPlaySoundCue('success', DEFAULT_SOUND_PREFERENCES, at(12), null)).toBeNull();
    expect(resolveSoundPreferences({})).toEqual(DEFAULT_SOUND_PREFERENCES);
    expect(
      resolveSoundPreferences({
        'general.soundEnabled': 'yes',
        'general.soundVolume': 'loud',
        'general.soundError': 0,
      }),
    ).toEqual(DEFAULT_SOUND_PREFERENCES);
  });

  test('volume clamps to 0-100 and gain is quadratic and capped', () => {
    expect(resolveSoundPreferences({ 'general.soundVolume': 250 }).volume).toBe(100);
    expect(resolveSoundPreferences({ 'general.soundVolume': -5 }).volume).toBe(0);
    expect(resolveSoundPreferences({ 'general.soundVolume': 33.6 }).volume).toBe(34);
    expect(cueGain(0)).toBe(0);
    expect(cueGain(50)).toBeCloseTo(0.0375);
    expect(cueGain(100)).toBeCloseTo(0.15);
    expect(cueGain(500)).toBeCloseTo(0.15);
    expect(cueGain(25)).toBeLessThan(cueGain(50));
    expect(shouldPlaySoundCue('success', { ...on, volume: 0 }, at(12), null)).toBeNull();
  });

  test('toast types map to events, loading never sounds', () => {
    expect(soundEventForType('success')).toBe('success');
    expect(soundEventForType('info')).toBe('message');
    expect(soundEventForType(undefined)).toBe('message');
    expect(soundEventForType('warning')).toBe('warning');
    expect(soundEventForType('error')).toBe('error');
    expect(soundEventForType('loading')).toBeNull();
    expect(shouldPlaySoundCue('loading', on, at(12), null)).toBeNull();
    expect(shouldPlaySoundCue(undefined, on, at(12), null)).toBe('message');
  });

  test('per-event toggles silence only their event', () => {
    const prefs = { ...on, success: false, error: false };
    expect(shouldPlaySoundCue('success', prefs, at(12), null)).toBeNull();
    expect(shouldPlaySoundCue('error', prefs, at(12), null)).toBeNull();
    expect(shouldPlaySoundCue('warning', prefs, at(12), null)).toBe('warning');
    expect(shouldPlaySoundCue('info', prefs, at(12), null)).toBe('message');
  });

  test('quiet hours silence every category, wrap-aware', () => {
    const prefs = { ...on, quietHours: true, quietHoursStart: 22, quietHoursEnd: 7 };
    for (const type of ['success', 'info', 'warning', 'error']) {
      expect(shouldPlaySoundCue(type, prefs, at(23), null)).toBeNull();
      expect(shouldPlaySoundCue(type, prefs, at(3), null)).toBeNull();
      expect(shouldPlaySoundCue(type, prefs, at(12), null)).not.toBeNull();
    }
    const resolved = resolveSoundPreferences({
      'general.soundEnabled': true,
      'general.quietHours': true,
      'general.quietHoursStart': 23,
      'general.quietHoursEnd': 6,
    });
    expect(shouldPlaySoundCue('error', resolved, at(23), null)).toBeNull();
  });

  test('bursts coalesce, error always sounds', () => {
    const first = at(12, 0).getTime();
    expect(shouldPlaySoundCue('success', on, at(12, 100), first)).toBeNull();
    expect(shouldPlaySoundCue('info', on, at(12, 149), first)).toBeNull();
    expect(shouldPlaySoundCue('success', on, at(12, 150), first)).toBe('success');
    expect(shouldPlaySoundCue('error', on, at(12, 10), first)).toBe('error');
  });

  test('cues are distinct, short and well-formed', () => {
    const events = ['success', 'message', 'warning', 'error'] as const;
    const shapes = events.map((event) =>
      cueForCategory(event)
        .map((note) => note.frequency)
        .join(','),
    );
    expect(new Set(shapes).size).toBe(events.length);
    for (const event of events) {
      expect(cueDuration(event)).toBeLessThanOrEqual(0.32);
      for (const note of cueForCategory(event)) {
        expect(note.frequency).toBeGreaterThan(100);
        expect(note.frequency).toBeLessThan(2000);
        expect(note.level).toBeGreaterThan(0);
        expect(note.level).toBeLessThanOrEqual(1);
      }
    }
    const success = cueForCategory('success');
    expect(success[1]?.frequency).toBeGreaterThan(success[0]?.frequency ?? 0);
    const error = cueForCategory('error');
    expect(error[1]?.frequency).toBeLessThan(error[0]?.frequency ?? 0);
  });
});
