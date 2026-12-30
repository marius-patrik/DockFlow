import { describe, expect, test } from 'bun:test';
import { applySoutUrlOptions } from '../../../packages/client/src/lib/apply-sout-url-options';
import { applyWatchCommand } from '../../../packages/client/src/lib/apply-watch-command';
import { buildSapPacket } from '../../../packages/client/src/lib/build-sap-packet';
import { buildSdp } from '../../../packages/client/src/lib/build-sdp';
import { buildTeeOutput } from '../../../packages/client/src/lib/build-tee-output';
import { clampTtl } from '../../../packages/client/src/lib/clamp-ttl';
import { hardwareEncoderStatus } from '../../../packages/client/src/lib/hardware-encoder-status';
import { isMulticastHost } from '../../../packages/client/src/lib/is-multicast-host';
import { normalizeRoomCode } from '../../../packages/client/src/lib/normalize-room-code';
import { parseSapHeader } from '../../../packages/client/src/lib/parse-sap-header';
import { parseSoutDestination } from '../../../packages/client/src/lib/parse-sout-destination';
import { projectedWatchPosition } from '../../../packages/client/src/lib/projected-watch-position';
import { validateWatchAgent } from '../../../packages/client/src/lib/validate-watch-agent';
import type { WatchState } from '../../../packages/client/src/lib/video-sout';
import { watchDriftAction } from '../../../packages/client/src/lib/watch-drift-action';

describe('sout destination + TTL', () => {
  test('parses schemes and multicast ranges', () => {
    expect(parseSoutDestination('udp://239.1.2.3:1234')).toEqual({
      ok: true,
      destination: { scheme: 'udp', host: '239.1.2.3', port: 1234, multicast: true },
    });
    expect(isMulticastHost('224.0.0.1')).toBe(true);
    expect(isMulticastHost('240.0.0.1')).toBe(false);
    expect(isMulticastHost('192.168.1.10')).toBe(false);
    expect(isMulticastHost('[ff02::1]')).toBe(true);
    expect(parseSoutDestination('http://example.com/x').ok).toBe(false);
    expect(parseSoutDestination('rtmp://a|b').ok).toBe(false);
  });
  test('ttl clamps and only applies to udp/rtp with a warning otherwise', () => {
    expect(clampTtl(0)).toBe(1);
    expect(clampTtl(999)).toBe(255);
    expect(clampTtl(null)).toBeNull();
    expect(applySoutUrlOptions('udp://239.0.0.1:1234', { ttl: 5 }).url).toContain('ttl=5');
    const rtmp = applySoutUrlOptions('rtmp://example.com/live/key', { ttl: 5 });
    expect(rtmp.url).toBe('rtmp://example.com/live/key');
    expect(rtmp.warnings[0]).toContain('udp/rtp');
  });
});

describe('SDP + SAP', () => {
  test('sdp carries multicast connection with ttl and MP2T payload', () => {
    const sdp = buildSdp({
      name: 'Movie night',
      host: '239.1.2.3',
      port: 1234,
      originIp: '192.168.1.5',
      ttl: 5,
    });
    expect(sdp).toContain('s=Movie night');
    expect(sdp).toContain('c=IN IP4 239.1.2.3/5');
    expect(sdp).toContain('m=video 1234 RTP/AVP 33');
    expect(sdp).toContain('a=rtpmap:33 MP2T/90000');
  });
  test('sap packet round-trips header, origin and sdp; deletion bit set', () => {
    const sdp = buildSdp({ name: 'X', host: '239.0.0.1', port: 5004, originIp: '10.0.0.2' });
    const packet = buildSapPacket({ sdp, originIp: '10.0.0.2', msgIdHash: 0x1234 });
    const parsed = parseSapHeader(packet);
    expect(parsed?.version).toBe(1);
    expect(parsed?.deletion).toBe(false);
    expect(parsed?.msgIdHash).toBe(0x1234);
    expect(parsed?.originIp).toBe('10.0.0.2');
    expect(parsed?.payloadType).toBe('application/sdp');
    expect(parsed?.sdp).toBe(sdp);
    const deletion = parseSapHeader(buildSapPacket({ sdp, originIp: '10.0.0.2', deletion: true }));
    expect(deletion?.deletion).toBe(true);
    expect(parseSapHeader(new Uint8Array([1, 2]))).toBeNull();
  });
});

describe('tee duplicate output', () => {
  test('builds slaves with onfail=ignore and refuses metacharacters', () => {
    expect(
      buildTeeOutput([
        { format: 'hls', target: '/tmp/index.m3u8', options: 'hls_time=4' },
        { format: 'flv', target: 'rtmp://example.com/live/key' },
        { format: 'matroska', target: '/tmp/rec.mkv' },
      ]),
    ).toBe(
      '[f=hls:hls_time=4:onfail=ignore]/tmp/index.m3u8|[f=flv:onfail=ignore]rtmp://example.com/live/key|[f=matroska:onfail=ignore]/tmp/rec.mkv',
    );
    expect(() => buildTeeOutput([{ format: 'mpegts', target: 'udp://a|b' }])).toThrow();
    expect(() => buildTeeOutput([])).toThrow();
  });
});

const baseState: WatchState = {
  title: 'Film',
  path: 'film.mkv',
  streamUrl: null,
  playing: false,
  positionSec: 100,
  rate: 1,
  durationSec: 600,
  revision: 1,
  updatedAtMs: 1_000_000,
};

describe('watch together state', () => {
  test('projection advances only while playing and clamps to duration', () => {
    expect(projectedWatchPosition(baseState, 1_060_000)).toBe(100);
    const playing = { ...baseState, playing: true, rate: 2 };
    expect(projectedWatchPosition(playing, 1_010_000)).toBe(120);
    expect(projectedWatchPosition(playing, 9_999_999)).toBe(600);
  });
  test('commands fold current position, bump revision and clamp', () => {
    const playing = applyWatchCommand(baseState, { kind: 'play' }, 1_000_000);
    expect(playing.playing).toBe(true);
    expect(playing.revision).toBe(2);
    const paused = applyWatchCommand(playing, { kind: 'pause' }, 1_030_000);
    expect(paused.positionSec).toBe(130);
    expect(applyWatchCommand(baseState, { kind: 'seek', positionSec: 9999 }, 0).positionSec).toBe(
      600,
    );
    expect(applyWatchCommand(baseState, { kind: 'rate', rate: 99 }, 0).rate).toBe(4);
    const retitled = applyWatchCommand(
      baseState,
      { kind: 'title', title: 'Next', path: 'next.mkv', durationSec: 60 },
      0,
    );
    expect(retitled.positionSec).toBe(0);
    expect(retitled.playing).toBe(false);
  });
  test('drift thresholds, room codes and agent validation', () => {
    expect(watchDriftAction(0.1)).toBe('none');
    expect(watchDriftAction(-1.5)).toBe('nudge');
    expect(watchDriftAction(5)).toBe('seek');
    expect(normalizeRoomCode(' ab-cd 1234 ')).toBe('ABCD1234');
    expect(validateWatchAgent('  hello  ')).toBe('hello');
    expect(validateWatchAgent('   ')).toBeNull();
    expect(validateWatchAgent('x'.repeat(900))?.length).toBe(500);
  });
});

describe('hardware encoder status', () => {
  const encoders = [
    ' V....D h264_nvenc           NVIDIA NVENC H.264 encoder (codec h264)',
    ' V..... h264_qsv             Intel Quick Sync (codec h264)',
    ' V....D libx264              libx264 H.264 (codec h264)',
  ].join('\n');
  test('compiled families report honestly with and without a device', () => {
    const noDevice = hardwareEncoderStatus(encoders, false);
    expect(noDevice.find((f) => f.id === 'nvenc')?.compiled).toEqual(['h264_nvenc']);
    expect(noDevice.find((f) => f.id === 'nvenc')?.usable).toBe(false);
    expect(noDevice.find((f) => f.id === 'nvenc')?.status).toContain('no GPU device');
    expect(noDevice.find((f) => f.id === 'vaapi')?.status).toContain('not compiled');
    const withDevice = hardwareEncoderStatus(encoders, true);
    expect(withDevice.find((f) => f.id === 'qsv')?.usable).toBe(true);
  });

  test('absent ffmpeg reports the capability state for every family', () => {
    const absent = hardwareEncoderStatus(null, true);
    expect(absent.length).toBeGreaterThan(0);
    for (const family of absent) {
      expect(family.compiled).toEqual([]);
      expect(family.usable).toBe(false);
      expect(family.status).toBe('ffmpeg is not installed on this server');
    }
  });
});
