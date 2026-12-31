import { describe, expect, test } from 'bun:test';
import { activeCueIndex } from '../../../packages/client/src/lib/active-cue-index';
import { bestTextOn } from '../../../packages/client/src/lib/best-text-on';
import { contrastRatio } from '../../../packages/client/src/lib/contrast-ratio';
import { COLOURBLIND_PALETTES } from '../../../packages/client/src/lib/music-accessibility';
import { nextListIndex } from '../../../packages/client/src/lib/next-list-index';
import { paletteColourAt } from '../../../packages/client/src/lib/palette-colour-at';
import { parseAccessibilityPrefs } from '../../../packages/client/src/lib/parse-accessibility-prefs';
import { parseCaptions } from '../../../packages/client/src/lib/parse-captions';
import { parseVoiceCommand } from '../../../packages/client/src/lib/parse-voice-command';
import { reducedMotionDecision } from '../../../packages/client/src/lib/reduced-motion-decision';
import { scrimOpacityForContrast } from '../../../packages/client/src/lib/scrim-opacity-for-contrast';
import { typeaheadIndex } from '../../../packages/client/src/lib/typeahead-index';

describe('music accessibility prefs', () => {
  test('defaults and junk repair', () => {
    expect(parseAccessibilityPrefs(null).announceTrackChanges).toBe(true);
    expect(parseAccessibilityPrefs('junk').palette).toBe('artwork');
    const prefs = parseAccessibilityPrefs(
      JSON.stringify({ palette: 'okabe-ito', motion: 'reduced', largeTargets: true, bogus: 1 }),
    );
    expect(prefs.palette).toBe('okabe-ito');
    expect(prefs.motion).toBe('reduced');
    expect(prefs.largeTargets).toBe(true);
    expect(parseAccessibilityPrefs(JSON.stringify({ palette: 'neon' })).palette).toBe('artwork');
  });

  test('colour-blind palettes are distinct swatches, sampled clamped', () => {
    for (const colours of Object.values(COLOURBLIND_PALETTES)) {
      expect(new Set(colours).size).toBe(colours.length);
      expect(colours.length).toBe(7);
    }
    expect(paletteColourAt('okabe-ito', 0)).toBe('#E69F00');
    expect(paletteColourAt('okabe-ito', 5)).toBe('#CC79A7');
    expect(paletteColourAt('monochrome', -1)).toBe('#0B1D33');
  });

  test('contrast maths: black/white 21:1, scrim reaches AA', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(bestTextOn('#FFFFFF').colour).toBe('#000000');
    expect(bestTextOn('#000000').colour).toBe('#FFFFFF');
    // Mid-grey artwork: white text alone fails AA, scrim fixes it.
    const grey = '#8A8A8A';
    expect(contrastRatio(grey, '#FFFFFF')).toBeLessThan(4.5);
    const opacity = scrimOpacityForContrast(grey, '#FFFFFF');
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThanOrEqual(1);
    expect(scrimOpacityForContrast('#000000', '#FFFFFF')).toBe(0);
  });

  test('keyboard list model clamps and pages', () => {
    expect(nextListIndex(0, 'ArrowDown', 5)).toBe(1);
    expect(nextListIndex(4, 'ArrowDown', 5)).toBe(4);
    expect(nextListIndex(0, 'ArrowUp', 5)).toBe(0);
    expect(nextListIndex(2, 'End', 5)).toBe(4);
    expect(nextListIndex(2, 'Home', 5)).toBe(0);
    expect(nextListIndex(0, 'PageDown', 100, 10)).toBe(10);
    expect(nextListIndex(95, 'PageDown', 100, 10)).toBe(99);
    expect(nextListIndex(3, 'x', 5)).toBe(3);
    expect(nextListIndex(0, 'ArrowDown', 0)).toBe(-1);
  });

  test('typeahead folds diacritics and wraps', () => {
    const labels = ['Yzomandias', 'Žena', 'Alpha'];
    expect(typeaheadIndex(labels, 'ze')).toBe(1);
    expect(typeaheadIndex(labels, 'y', 0)).toBe(0);
    expect(typeaheadIndex(labels, 'q')).toBe(-1);
    expect(typeaheadIndex(labels, '')).toBe(-1);
  });

  test('reduced motion decision honours pref over system', () => {
    expect(reducedMotionDecision('system', true)).toEqual({ reduced: true, fpsCap: 12 });
    expect(reducedMotionDecision('system', false).reduced).toBe(false);
    expect(reducedMotionDecision('full', true).reduced).toBe(false);
    expect(reducedMotionDecision('reduced', false).reduced).toBe(true);
  });
});

describe('voice commands EN/CS/SK', () => {
  test('transport words in three languages', () => {
    expect(parseVoiceCommand('Play')).toEqual({ kind: 'play' });
    expect(parseVoiceCommand('pauza')).toEqual({ kind: 'pause' });
    expect(parseVoiceCommand('Ďalšia')).toEqual({ kind: 'next' });
    expect(parseVoiceCommand('další')).toEqual({ kind: 'next' });
    expect(parseVoiceCommand('predchádzajúca')).toEqual({ kind: 'previous' });
    expect(parseVoiceCommand("what's playing?")).toEqual({ kind: 'whats-playing' });
    expect(parseVoiceCommand('čo hrá')).toEqual({ kind: 'whats-playing' });
  });

  test('volume, seek and play-query', () => {
    expect(parseVoiceCommand('volume 40')).toEqual({ kind: 'set-volume', percent: 40 });
    expect(parseVoiceCommand('hlasitosť 150')).toEqual({ kind: 'set-volume', percent: 100 });
    expect(parseVoiceCommand('seek forward 30 seconds')).toEqual({ kind: 'seek', seconds: 30 });
    expect(parseVoiceCommand('posuň dozadu 10')).toEqual({ kind: 'seek', seconds: -10 });
    expect(parseVoiceCommand('play Yzomandias')).toEqual({
      kind: 'play-query',
      query: 'yzomandias',
    });
    expect(parseVoiceCommand('hraj Co ty oči')).toEqual({
      kind: 'play-query',
      query: 'co ty oci',
    });
    expect(parseVoiceCommand('make me a sandwich')).toBeNull();
    expect(parseVoiceCommand('')).toBeNull();
  });
});

describe('captions', () => {
  test('WebVTT with voice speaker and markup stripped', () => {
    const { format, cues } = parseCaptions(
      'WEBVTT\n\n00:00:01.000 --> 00:00:03.500\n<v Anna>Hello <b>world</b></v>\n\n00:00:04.000 --> 00:00:05.000\nSecond line\n',
    );
    expect(format).toBe('vtt');
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ startSec: 1, endSec: 3.5, text: 'Hello world', speaker: 'Anna' });
    expect(activeCueIndex(cues, 0.5)).toBe(-1);
    expect(activeCueIndex(cues, 2)).toBe(0);
    expect(activeCueIndex(cues, 99)).toBe(1);
  });

  test('SRT comma timestamps', () => {
    const { format, cues } = parseCaptions(
      '1\n00:01:02,500 --> 00:01:04,000\nAhoj svet\n\n2\n00:01:05,000 --> 00:01:06,000\nDruhá veta\n',
    );
    expect(format).toBe('srt');
    expect(cues[0]?.startSec).toBe(62.5);
    expect(cues[1]?.text).toBe('Druhá veta');
  });

  test('Podcasting 2.0 transcript JSON segments', () => {
    const { format, cues } = parseCaptions(
      JSON.stringify({
        version: '1.0.0',
        segments: [
          { speaker: 'Host', startTime: 0, endTime: 2.5, body: 'Welcome' },
          { startTime: 2.5, endTime: 5, body: 'to the show' },
        ],
      }),
    );
    expect(format).toBe('json');
    expect(cues[0]?.speaker).toBe('Host');
    expect(cues[1]?.startSec).toBe(2.5);
  });

  test('plain text is one untimed cue, empty is none', () => {
    expect(parseCaptions('just words').cues).toHaveLength(1);
    expect(parseCaptions('  ').cues).toHaveLength(0);
  });
});
