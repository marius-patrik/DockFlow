/**
 * Music slice 12 smoke: automix / harmonic mixing — Camelot parsing,
 * key relations, folded BPM (half/double-time), transition scoring and
 * crossfade plans, greedy set ordering with artist spacing and energy
 * arc, harmonic-next ranking, deterministic smart shuffle, and MCP
 * projection of the automix procedures.
 */

import { foldedBpmDeltaPct } from '../../packages/client/src/lib/folded-bpm-delta-pct';
import { harmonicNext } from '../../packages/client/src/lib/harmonic-next';
import { keyRelation } from '../../packages/client/src/lib/key-relation';
import type { AutomixTrack } from '../../packages/client/src/lib/music-automix';
import { parseCamelot } from '../../packages/client/src/lib/parse-camelot';
import { planAutomix } from '../../packages/client/src/lib/plan-automix';
import { scoreTransition } from '../../packages/client/src/lib/score-transition';
import { smartShuffle } from '../../packages/client/src/lib/smart-shuffle';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

check('parse camelot code', parseCamelot('8a') === '8A');
check('parse A minor', parseCamelot('A minor') === '8A');
check('parse Am', parseCamelot('Am') === '8A');
check('parse C major relative', parseCamelot('C major') === '8B');
check('parse F# minor', parseCamelot('F# minor') === '11A');
check('parse Eb major', parseCamelot('Eb major') === '5B');
check('parse junk', parseCamelot('banana') === null && parseCamelot('') === null);

check('relation same', keyRelation('8A', 'A minor') === 'same');
check('relation relative', keyRelation('8A', '8B') === 'relative');
check('relation adjacent', keyRelation('8A', '9A') === 'adjacent');
check('relation adjacent wrap', keyRelation('12A', '1A') === 'adjacent');
check('relation energy boost', keyRelation('8A', '10A') === 'energy-boost');
check('relation mood shift', keyRelation('8A', '9B') === 'mood-shift');
check('relation clash', keyRelation('8A', '2B') === 'clash');
check('relation unknown', keyRelation('', '8A') === 'unknown');

check('bpm identical', foldedBpmDeltaPct(120, 120) === 0);
check('bpm double-time folds', foldedBpmDeltaPct(120, 240) === 0);
check('bpm half-time folds', foldedBpmDeltaPct(140, 70) === 0);
check('bpm +5pct', foldedBpmDeltaPct(120, 126) === 5);

const track = (partial: Partial<AutomixTrack> & { id: number }): AutomixTrack => ({
  title: `Track ${partial.id}`,
  artist: `Artist ${partial.id}`,
  bpm: 120,
  musicalKey: '8A',
  energy: 0.6,
  loudnessLufs: -14,
  durationMs: 200_000,
  ...partial,
});

const perfect = scoreTransition(track({ id: 1 }), track({ id: 2 }));
check('perfect transition scores high', perfect.score >= 90, String(perfect.score));
check(
  'perfect transition long equal-power crossfade',
  perfect.crossfadeSec === 12 && perfect.curve === 'equal-power',
);
const clash = scoreTransition(
  track({ id: 1 }),
  track({ id: 2, bpm: 97, musicalKey: '2B', energy: 0.1, loudnessLufs: -6 }),
);
check('clash transition scores low', clash.score < 35, String(clash.score));
check(
  'clash transition short linear crossfade',
  clash.crossfadeSec === 2 && clash.curve === 'linear',
);
const adjust = scoreTransition(track({ id: 1 }), track({ id: 2, bpm: 126 }));
check('tempo adjust compensates', adjust.tempoAdjustPct === -5, String(adjust.tempoAdjustPct));
const silence = scoreTransition(
  track({ id: 1, outroSilenceSec: 4 }),
  track({ id: 2, introSilenceSec: 2 }),
);
check(
  'silence shifts crossfade start',
  silence.startBeforeEndSec === 14,
  String(silence.startBeforeEndSec),
);

// A small harmonic library: seed 8A/120, compatible neighbours, one clash,
// and a same-artist repeat that spacing must push back.
const library: AutomixTrack[] = [
  track({ id: 1, artist: 'Alpha', musicalKey: '8A', bpm: 120, energy: 0.4 }),
  track({ id: 2, artist: 'Alpha', musicalKey: '8A', bpm: 121, energy: 0.45 }),
  track({ id: 3, artist: 'Beta', musicalKey: '9A', bpm: 122, energy: 0.55 }),
  track({ id: 4, artist: 'Gamma', musicalKey: '8B', bpm: 124, energy: 0.65 }),
  track({ id: 5, artist: 'Delta', musicalKey: '10A', bpm: 126, energy: 0.8 }),
  track({ id: 6, artist: 'Epsilon', musicalKey: '2B', bpm: 90, energy: 0.2 }),
  track({ id: 7, artist: 'Zeta', musicalKey: '11A', bpm: 128, energy: 0.9 }),
  track({ id: 8, artist: 'Eta', musicalKey: '12A', bpm: 130, energy: 0.85 }),
];
const plan = planAutomix(library, { seedId: 1, length: 6, arc: 'build' });
check('plan starts at seed', plan.tracks[0]?.id === 1);
check('plan length honoured', plan.tracks.length === 6 && plan.transitions.length === 5);
check(
  'artist spacing pushes same-artist back',
  plan.tracks[1]?.id !== 2,
  plan.tracks.map((t) => t.id).join(','),
);
check('clash track excluded from short set', !plan.tracks.some((t) => t.id === 6));
check(
  'build arc ends hotter than it starts',
  (plan.tracks.at(-1)?.energy ?? 0) > (plan.tracks[0]?.energy ?? 0),
);
check('average score sane', plan.averageScore >= 60, String(plan.averageScore));
check('total duration sums', plan.totalDurationMs === 6 * 200_000);
const again = planAutomix(library, { seedId: 1, length: 6, arc: 'build' });
check(
  'plan deterministic',
  again.tracks.map((t) => t.id).join() === plan.tracks.map((t) => t.id).join(),
);
check('empty library plans empty', planAutomix([], {}).tracks.length === 0);

const next = harmonicNext(library[0] as AutomixTrack, library, 3);
check(
  'harmonic next ranks compatible first',
  next.length === 3 && next[0]!.transition.score >= next[2]!.transition.score,
);
check('harmonic next excludes seed', !next.some((entry) => entry.track.id === 1));

const many = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  artist: `Artist ${i % 5}`,
}));
const shuffled = smartShuffle(many, 42);
check(
  'smart shuffle keeps every track',
  shuffled.length === 30 && new Set(shuffled.map((t) => t.id)).size === 30,
);
check(
  'smart shuffle deterministic',
  smartShuffle(many, 42)
    .map((t) => t.id)
    .join() === shuffled.map((t) => t.id).join(),
);
let spacingOk = true;
for (let i = 0; i < shuffled.length; i++)
  for (let j = i + 1; j < Math.min(i + 4, shuffled.length); j++)
    if (shuffled[i]?.artist === shuffled[j]?.artist) spacingOk = false;
check('smart shuffle spaces artists', spacingOk);

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of ['automixPlan', 'harmonicNext', 'automixSavePlaylist'])
  check(`procedure music.${name}`, procedures.includes(name));

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-automix-smoke all ok');
