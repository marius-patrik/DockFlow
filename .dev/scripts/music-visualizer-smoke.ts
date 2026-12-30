import assert from 'node:assert/strict';
import { VISUALIZER_PRESETS } from '@dockflow/plugin-music/functions/music-visualizer';
import { artworkPalette } from '../../packages/client/src/lib/artwork-palette';
import { bassEnergy } from '../../packages/client/src/lib/bass-energy';
import { beatPulse } from '../../packages/client/src/lib/beat-pulse';
import { frameLevels } from '../../packages/client/src/lib/frame-levels';
import { lyricsOffsetKey } from '../../packages/client/src/lib/lyrics-offset-key';
import { spectrumBars } from '../../packages/client/src/lib/music-visualizer-spectrum-bars';
import { parseLyricsOffsets } from '../../packages/client/src/lib/parse-lyrics-offsets';
import { parseVisualizerPrefs } from '../../packages/client/src/lib/parse-visualizer-prefs';
import { waveformPeaks } from '../../packages/client/src/lib/waveform-peaks';
import { withLyricsOffset } from '../../packages/client/src/lib/with-lyrics-offset';
import { musicRouter } from '../../packages/server/src/music';

// Prefs parse/clamp.
assert.equal(parseVisualizerPrefs(null).mode, 'spectrum');
assert.equal(parseVisualizerPrefs('{"mode":"aurora","fpsCap":999,"fftSize":123}').fpsCap, 120);
assert.equal(parseVisualizerPrefs('{"mode":"aurora","fftSize":123}').fftSize, 2048);
assert.equal(parseVisualizerPrefs('not json').palette, 'artwork');
assert.ok(VISUALIZER_PRESETS.length >= 5);

// Spectrum: bass-heavy bins light the low bars, silence stays dark.
const bins = new Uint8Array(1024);
bins.fill(255, 0, 12);
const bars = spectrumBars(bins, 48, 48000, 2048);
assert.equal(bars.length, 48);
assert.ok((bars[0] ?? 0) > 0.9, 'low bar lit');
assert.equal(bars[47], 0);
assert.ok(bassEnergy(bars) > 0);
assert.deepEqual(spectrumBars(new Uint8Array(0), 8), new Array(8).fill(0));

// Levels + beat.
const loud = frameLevels(new Uint8Array([128, 255, 0, 128]));
assert.ok(loud.peak > 0.99 && loud.rms > 0.5);
assert.deepEqual(frameLevels(new Uint8Array(0)), { rms: 0, peak: 0 });
assert.equal(beatPulse(0.5, 0.5), 0);
assert.ok(beatPulse(1, 0.5) > 0.9);

// Palette: mostly red artwork with a saturated blue accent.
const pixels: number[] = [];
for (let i = 0; i < 900; i++) pixels.push(200, 30, 30, 255);
for (let i = 0; i < 100; i++) pixels.push(20, 40, 230, 255);
for (let i = 0; i < 50; i++) pixels.push(0, 0, 0, 0);
const palette = artworkPalette(pixels);
assert.ok(palette);
assert.match(palette.dominant, /^#[0-9a-f]{6}$/);
assert.ok(palette.dominant.startsWith('#c'), `dominant red-ish: ${palette.dominant}`);
assert.equal(artworkPalette([]), null);

// Waveform peaks normalise to the loudest bucket.
const samples = new Float32Array(1000);
samples[500] = 0.5;
samples[100] = 0.25;
const peaks = waveformPeaks(samples, 10);
assert.equal(peaks.length, 10);
assert.equal(peaks[5], 1);
assert.equal(peaks[1], 0.5);
assert.deepEqual(waveformPeaks(new Float32Array(0), 4), [0, 0, 0, 0]);
const intPeaks = waveformPeaks(new Int16Array([0, 16384, -32768, 0]), 2, true);
assert.deepEqual(intPeaks, [0.5, 1]);

// Lyrics offsets round-trip + clamp + zero clears.
const key = lyricsOffsetKey(' Yzomandias ', 'Co Ty Oči??');
assert.equal(key, 'yzomandias|co ty oči??');
let offsets = withLyricsOffset({}, key, 450);
assert.equal(offsets[key], 450);
offsets = withLyricsOffset(offsets, key, 999_999);
assert.equal(offsets[key], 30_000);
offsets = withLyricsOffset(offsets, key, 0);
assert.equal(offsets[key], undefined);
assert.deepEqual(parseLyricsOffsets('{"a|b":250,"x":"no"}'), { 'a|b': 250 });

// Server waveform procedure exists (auto-MCP projection source).
assert.ok('waveform' in musicRouter._def.procedures, 'music.waveform procedure');

console.log('music-visualizer-smoke: all ok');
