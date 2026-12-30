/**
 * Music slice 11 smoke: pure analysis engine on synthetic PCM
 * (120 BPM click track, C-major and A-minor chords, silence/segments),
 * loudnorm JSON parsing, Camelot compatibility, smart-playlist
 * analysis fields, and MCP projection of the analysis procedures.
 */
import { analyzePcm } from '../../packages/client/src/lib/analyze-pcm';
import { camelotCompatible } from '../../packages/client/src/lib/camelot-compatible';
import { evaluateSmartPlaylist } from '../../packages/client/src/lib/evaluate-smart-playlist';
import { parseLoudnormJson } from '../../packages/client/src/lib/parse-loudnorm-json';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const sr = 22_050;
const click = new Float32Array(sr * 17);
for (let beat = 0; beat < 32; beat++) {
  const start = sr + Math.round(beat * 0.5 * sr);
  for (let i = 0; i < 600; i++) click[start + i] = Math.sin(i / 8) * (1 - i / 600) * 0.9;
}
const clickResult = analyzePcm(click, sr);
check('bpm 120 click track', Math.abs((clickResult.bpm ?? 0) - 120) < 2, String(clickResult.bpm));
check('bpm confidence high', (clickResult.bpmConfidence ?? 0) > 0.5);
check(
  'intro silence detected',
  clickResult.introSilenceSec > 0.4,
  String(clickResult.introSilenceSec),
);
check('danceability high for steady beat', clickResult.danceability > 0.7);

function chord(freqs: number[]): Float32Array {
  const samples = new Float32Array(sr * 8);
  for (let i = 0; i < samples.length; i++) {
    const t = i / sr;
    samples[i] = 0.25 * freqs.reduce((sum, freq) => sum + Math.sin(2 * Math.PI * freq * t), 0);
  }
  return samples;
}
const cMajor = analyzePcm(chord([261.63, 329.63, 392, 523.25]), sr);
check('key C major', cMajor.key === 'C' && cMajor.mode === 'major', `${cMajor.key} ${cMajor.mode}`);
check('camelot 8B', cMajor.camelot === '8B');
const aMinor = analyzePcm(chord([220, 261.63, 329.63, 440]), sr);
check('key A minor', aMinor.key === 'A' && aMinor.mode === 'minor', `${aMinor.key} ${aMinor.mode}`);
check('camelot 8A', aMinor.camelot === '8A');
check('valence major > minor', cMajor.valence > aMinor.valence);
check(
  'camelot neighbours compatible',
  camelotCompatible('8A', '9A') && camelotCompatible('8A', '8B'),
);
check('camelot distant incompatible', !camelotCompatible('8A', '3A'));

const loudness = parseLoudnormJson(
  'noise {"input_i":"-9.50","input_tp":"-0.30","input_lra":"7.2","input_thresh":"-20.1"} tail',
);
check('loudnorm parsed', loudness?.integratedLufs === -9.5 && loudness?.truePeakDb === -0.3);
check('normalisation gain peak-capped', loudness?.normalisationGainDb === -4.5);
check('loudnorm junk rejected', parseLoudnormJson('no json here') === null);

const tracks = [
  {
    id: 1,
    title: 'Loud',
    artist: 'A',
    album: '',
    durationMs: 1,
    artworkUrl: null,
    residency: 'server',
    format: 'flac',
    sizeBytes: 1,
    favourite: false,
    energy: 0.9,
    danceability: 0.8,
    valence: 0.7,
    loudnessLufs: -8,
    bpm: 128,
    createdAt: new Date(),
  },
  {
    id: 2,
    title: 'Quiet',
    artist: 'B',
    album: '',
    durationMs: 1,
    artworkUrl: null,
    residency: 'server',
    format: 'flac',
    sizeBytes: 1,
    favourite: false,
    energy: 0.2,
    danceability: 0.3,
    valence: 0.4,
    loudnessLufs: -22,
    bpm: 80,
    createdAt: new Date(),
  },
];
const highEnergy = evaluateSmartPlaylist(tracks, {
  match: 'all',
  rules: [{ field: 'energy', operator: 'atLeast', value: 0.7 }],
  limit: null,
  limitBy: 'mostRecent',
});
check('smart field energy filters', highEnergy.length === 1 && highEnergy[0]?.id === 1);
const loud = evaluateSmartPlaylist(tracks, {
  match: 'all',
  rules: [{ field: 'loudnessLufs', operator: 'greaterThan', value: -14 }],
  limit: null,
  limitBy: 'mostRecent',
});
check('smart field loudness filters', loud.length === 1 && loud[0]?.id === 1);

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'analyzeTrack',
  'analyzeLibrary',
  'analysisQueue',
  'analysisQueueControl',
  'analysisOverview',
])
  check(`procedure music.${name}`, procedures.includes(name));

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-analysis-smoke all ok');
