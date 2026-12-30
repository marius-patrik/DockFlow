/**
 * Music slice 18 smoke: device kind/name detection, heartbeat state
 * normalisation, online window + extrapolated position, latency
 * compensation, remote-command validation, transfer payloads, and
 * MCP projection of the device procedures.
 */

import type { MusicDeviceRecord } from '@dockflow/plugin-music/functions/music-devices';
import { buildTransferPayload } from '../../packages/client/src/lib/build-transfer-payload';
import { defaultDeviceName } from '../../packages/client/src/lib/default-device-name';
import { detectDeviceKind } from '../../packages/client/src/lib/detect-device-kind';
import { deviceOnline } from '../../packages/client/src/lib/device-online';
import { emptyDeviceState } from '../../packages/client/src/lib/empty-device-state';
import { extrapolatedPositionSec } from '../../packages/client/src/lib/extrapolated-position-sec';
import { latencyCompensationSec } from '../../packages/client/src/lib/latency-compensation-sec';
import { normalizeDeviceCommand } from '../../packages/client/src/lib/normalize-device-command';
import { normalizeDeviceState } from '../../packages/client/src/lib/normalize-device-state';
import { musicDeviceProcedures } from '../../packages/server/src/music-devices';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

check('phone kind', detectDeviceKind('Mozilla/5.0 (iPhone) Safari') === 'phone');
check(
  'default name',
  defaultDeviceName('Mozilla/5.0 (Windows NT) Chrome/140') === 'Chrome on Windows',
);
const state = normalizeDeviceState({ positionSec: 500, durationSec: 100, volume: 9 });
check('state clamped', state.positionSec === 100 && state.volume === 1);

const record: MusicDeviceRecord = {
  deviceId: 'device-1234',
  name: 'Chrome on macOS',
  kind: 'browser',
  firstSeenMs: 0,
  lastSeenMs: 100_000,
  state: {
    ...emptyDeviceState(),
    title: 'Song',
    artist: 'Artist',
    playing: true,
    positionSec: 60,
    durationSec: 180,
    outputLatencyMs: 250,
  },
};
check('online window', deviceOnline(record, 110_000) && !deviceOnline(record, 200_000));
check('extrapolated position', extrapolatedPositionSec(record, 110_000) === 70);
check('latency compensation', latencyCompensationSec(record.state) === 0.25);

const meta = { id: 'c1', fromDeviceId: 'device-1234', createdAtMs: 1 };
check('seek command', normalizeDeviceCommand({ type: 'seek', seekSec: 42 }, meta)?.seekSec === 42);
check('bad command rejected', normalizeDeviceCommand({ type: 'seek' }, meta) === null);

const payload = buildTransferPayload({
  queue: {
    items: [
      {
        trackId: 7,
        title: 'Song',
        artist: 'Artist',
        artworkUrl: null,
        url: null,
        durationMs: 180_000,
      },
    ],
    currentIndex: 0,
    contextLabel: 'Album',
    shuffle: false,
    repeat: 'off',
  },
  record,
  nowMs: 110_000,
});
check(
  'transfer position + latency',
  payload != null && Math.abs(payload.positionSec - 70.25) < 1e-9,
);

for (const name of [
  'deviceHeartbeat',
  'devices',
  'deviceCommand',
  'transferPlayback',
  'deviceForget',
]) {
  check(`procedure ${name}`, name in musicDeviceProcedures);
}

if (failures > 0) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('music devices smoke ok');
