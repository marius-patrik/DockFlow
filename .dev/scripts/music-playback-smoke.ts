import { EQ_FREQUENCIES } from '@dockflow/plugin-music/functions/music-playback';
import { abLoopJump } from '../../packages/client/src/lib/ab-loop-jump';
import { advanceAbLoop } from '../../packages/client/src/lib/advance-ab-loop';
import { clampEqGains } from '../../packages/client/src/lib/clamp-eq-gains';
import { clampSpeed } from '../../packages/client/src/lib/clamp-speed';
import { clampVolume } from '../../packages/client/src/lib/clamp-volume';
import { eqPresetName } from '../../packages/client/src/lib/eq-preset-name';
import { parsePlaybackPrefs } from '../../packages/client/src/lib/music-playback-parse-playback-prefs';
import { playbackRecoveryPlan } from '../../packages/client/src/lib/playback-recovery-plan';
import { resolvePlaybackGain } from '../../packages/client/src/lib/resolve-playback-gain';
import { seekBarModel } from '../../packages/client/src/lib/seek-bar-model';
import { seekTarget } from '../../packages/client/src/lib/seek-target';
import { sleepTimerExpired } from '../../packages/client/src/lib/sleep-timer-expired';
import { sleepTimerFromMinutes } from '../../packages/client/src/lib/sleep-timer-from-minutes';
import { sleepTimerRemainingMs } from '../../packages/client/src/lib/sleep-timer-remaining-ms';
import { musicPlaybackProcedures } from '../../packages/server/src/music-playback';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

check('10 EQ bands', EQ_FREQUENCIES.length === 10);
check('eq gains clamp', clampEqGains([99, -99]).join() === '12,-12,0,0,0,0,0,0,0,0');
check('preset detected', eqPresetName([6, 5, 4, 2, 0, 0, 0, 0, 0, 0]) === 'bass');
check('custom detected', eqPresetName([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]) === 'custom');
check('speed clamps', clampSpeed(9) === 3 && clampSpeed(0.1) === 0.5);
check('volume clamps', clampVolume(2) === 1 && clampVolume(-1) === 0);
check('seek clamps to duration', seekTarget(55, 10, 60) === 60);
check('seek clamps to zero', seekTarget(5, -30, 60) === 0);
check('seek unknown duration', seekTarget(5, 30, Number.NaN) === 35);

let loop = advanceAbLoop({ aSec: null, bSec: null, repeatsLeft: null }, 10);
check('ab sets A', loop.aSec === 10 && loop.bSec === null);
loop = advanceAbLoop(loop, 20);
check('ab sets B', loop.aSec === 10 && loop.bSec === 20);
check('ab jumps at B', abLoopJump(loop, 20.1) === 10);
check('ab holds before B', abLoopJump(loop, 15) === null);
loop = advanceAbLoop(loop, 30);
check('ab clears', loop.aSec === null && loop.bSec === null);
check(
  'ab B before A restarts',
  advanceAbLoop({ aSec: 20, bSec: null, repeatsLeft: null }, 10).aSec === 10,
);

const timer = sleepTimerFromMinutes(15, 1_000);
check('sleep remaining', sleepTimerRemainingMs(timer, 1_000) === 900_000);
check('sleep not expired', !sleepTimerExpired(timer, 1_000));
check('sleep expired', sleepTimerExpired(timer, 901_000));
check('sleep zero is off', sleepTimerFromMinutes(0, 0) === null);

const prefs = parsePlaybackPrefs('{"volume":2,"speed":9,"muted":true,"eqGains":[99]}');
check(
  'prefs clamp',
  prefs.volume === 1 && prefs.speed === 3 && prefs.muted && prefs.eqGains[0] === 12,
);
check('prefs garbage defaults', parsePlaybackPrefs('nope').volume === 1);
check('prefs null defaults', parsePlaybackPrefs(null).eqGains.length === 10);

check(
  'replaygain peak-safe',
  resolvePlaybackGain(
    { replayGainMode: 'track', preampDb: 0 },
    { replayGainTrackGainDb: 6, replayGainTrackPeak: 0.9 },
  ).peakLimited,
);
check(
  'seek buffered model',
  seekBarModel({ positionSec: 30, durationSec: 120, buffered: [[0, 60]] }).remainingSec === 90,
);
check(
  'recovery bounded',
  playbackRecoveryPlan({ attempt: 3, errorKind: 'network' }).action === 'skip',
);
check(
  'playback procedures present',
  ['playbackCatalogue', 'playbackResolve', 'playbackRecovery'].every(
    (name) => name in musicPlaybackProcedures,
  ),
);

if (failures) process.exit(1);
console.log('music-playback-smoke: all ok');
