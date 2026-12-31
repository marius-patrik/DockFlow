import { describe, expect, test } from 'bun:test';
import type { MusicDeviceRecord } from '@dockflow/plugin-music/functions/music-devices';
import { buildTransferPayload } from '../../../packages/client/src/lib/build-transfer-payload';
import { defaultDeviceName } from '../../../packages/client/src/lib/default-device-name';
import { detectDeviceKind } from '../../../packages/client/src/lib/detect-device-kind';
import { deviceOnline } from '../../../packages/client/src/lib/device-online';
import { emptyDeviceState } from '../../../packages/client/src/lib/empty-device-state';
import { extrapolatedPositionSec } from '../../../packages/client/src/lib/extrapolated-position-sec';
import { isMusicDeviceId } from '../../../packages/client/src/lib/is-music-device-id';
import { isWirelessOutput } from '../../../packages/client/src/lib/is-wireless-output';
import { latencyCompensationSec } from '../../../packages/client/src/lib/latency-compensation-sec';
import { normalizeDeviceCommand } from '../../../packages/client/src/lib/normalize-device-command';
import { normalizeDeviceState } from '../../../packages/client/src/lib/normalize-device-state';
import { normalizeTransferPayload } from '../../../packages/client/src/lib/normalize-transfer-payload';
import { sortDevices } from '../../../packages/client/src/lib/sort-devices';

function record(partial: Partial<MusicDeviceRecord> = {}): MusicDeviceRecord {
  return {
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
      volume: 0.8,
    },
    ...partial,
  };
}

describe('music devices', () => {
  test('kind + default name from user agent', () => {
    expect(detectDeviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS) Safari')).toBe('phone');
    expect(detectDeviceKind('Mozilla/5.0 (iPad) Safari')).toBe('tablet');
    expect(detectDeviceKind('Mozilla/5.0 (SMART-TV; Linux)')).toBe('tv');
    expect(detectDeviceKind('Mozilla/5.0 (Macintosh) Chrome/140')).toBe('browser');
    expect(defaultDeviceName('Mozilla/5.0 (Macintosh) Chrome/140 Safari')).toBe('Chrome on macOS');
    expect(defaultDeviceName('Mozilla/5.0 (iPhone) Safari')).toBe('Safari on iPhone');
    expect(isMusicDeviceId('abc12345')).toBe(true);
    expect(isMusicDeviceId('x')).toBe(false);
    expect(isMusicDeviceId(42)).toBe(false);
  });

  test('state normalisation clamps junk', () => {
    const state = normalizeDeviceState({
      title: 'T',
      playing: 'yes',
      positionSec: 9999,
      durationSec: 100,
      volume: 4,
      trackId: -2,
      queueIndex: 1.9,
      outputLatencyMs: 99999,
    });
    expect(state.playing).toBe(false);
    expect(state.positionSec).toBe(100);
    expect(state.volume).toBe(1);
    expect(state.trackId).toBeNull();
    expect(state.queueIndex).toBe(1);
    expect(state.outputLatencyMs).toBe(2000);
    expect(normalizeDeviceState(null)).toEqual(emptyDeviceState());
  });

  test('online window + extrapolated position', () => {
    const device = record();
    expect(deviceOnline(device, 110_000)).toBe(true);
    expect(deviceOnline(device, 200_000)).toBe(false);
    expect(extrapolatedPositionSec(device, 110_000)).toBe(70);
    // Clamped at duration; paused devices do not advance.
    expect(extrapolatedPositionSec(device, 999_000)).toBe(180);
    const paused = record({ state: { ...device.state, playing: false } });
    expect(extrapolatedPositionSec(paused, 999_000)).toBe(60);
  });

  test('latency compensation + wireless detection', () => {
    const base = emptyDeviceState();
    expect(latencyCompensationSec({ ...base, outputLatencyMs: 180 })).toBeCloseTo(0.18);
    expect(latencyCompensationSec({ ...base, outputLatencyMs: 5000 })).toBe(0.5);
    expect(latencyCompensationSec({ ...base, outputLabel: 'AirPods Pro' })).toBe(0.2);
    expect(latencyCompensationSec(base)).toBe(0);
    expect(isWirelessOutput('Bluetooth speaker')).toBe(true);
    expect(isWirelessOutput('Built-in output')).toBe(false);
  });

  test('command validation', () => {
    const meta = { id: 'c1', fromDeviceId: 'device-1234', createdAtMs: 1 };
    expect(normalizeDeviceCommand({ type: 'pause' }, meta)?.type).toBe('pause');
    expect(normalizeDeviceCommand({ type: 'seek', seekSec: -5 }, meta)?.seekSec).toBe(0);
    expect(normalizeDeviceCommand({ type: 'seek' }, meta)).toBeNull();
    expect(normalizeDeviceCommand({ type: 'volume', volume: 2 }, meta)?.volume).toBe(1);
    expect(normalizeDeviceCommand({ type: 'explode' }, meta)).toBeNull();
    expect(normalizeDeviceCommand({ type: 'transfer', transfer: { items: [] } }, meta)).toBeNull();
  });

  test('transfer payload carries queue + extrapolated position', () => {
    const device = record({
      state: { ...record().state, outputLatencyMs: 200 },
    });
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
        shuffle: true,
        repeat: 'all',
      },
      record: device,
      nowMs: 110_000,
    });
    expect(payload?.positionSec).toBeCloseTo(70.2);
    expect(payload?.playing).toBe(true);
    expect(payload?.volume).toBe(0.8);
    expect(payload?.repeat).toBe('all');
    expect(
      buildTransferPayload({
        queue: { items: [], currentIndex: 0, contextLabel: '', shuffle: false, repeat: 'off' },
        record: device,
        nowMs: 110_000,
      }),
    ).toBeNull();
    expect(normalizeTransferPayload({ items: [{ title: '' }] })).toBeNull();
  });

  test('sort: online + playing first', () => {
    const offline = record({ deviceId: 'offline-1', lastSeenMs: 0 });
    const onlinePaused = record({
      deviceId: 'paused-1',
      state: { ...record().state, playing: false },
    });
    const onlinePlaying = record({ deviceId: 'playing-1' });
    const sorted = sortDevices([offline, onlinePaused, onlinePlaying], 110_000);
    expect(sorted.map((d) => d.deviceId)).toEqual(['playing-1', 'paused-1', 'offline-1']);
  });
});
