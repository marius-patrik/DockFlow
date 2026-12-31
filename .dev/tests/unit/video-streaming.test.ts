import { describe, expect, test } from 'bun:test';
import { analyzeCadence } from '../../../packages/client/src/lib/analyze-cadence';
import { avSyncCorrection } from '../../../packages/client/src/lib/av-sync-correction';
import { classifyPageUrl } from '../../../packages/client/src/lib/classify-page-url';
import { deinterlaceDecision } from '../../../packages/client/src/lib/deinterlace-decision';
import { formatDigestAuthorization } from '../../../packages/client/src/lib/format-digest-authorization';
import { frameDropPolicy } from '../../../packages/client/src/lib/frame-drop-policy';
import { frameFilterChain } from '../../../packages/client/src/lib/frame-filter-chain';
import { normalizeAdvancedOpen } from '../../../packages/client/src/lib/normalize-advanced-open';
import { normalizeCacheSettings } from '../../../packages/client/src/lib/normalize-cache-settings';
import { normalizeReconnectPolicy } from '../../../packages/client/src/lib/normalize-reconnect-policy';
import { parseDidlLite } from '../../../packages/client/src/lib/parse-didl-lite';
import { parseDigestChallenge } from '../../../packages/client/src/lib/parse-digest-challenge';
import { parseSapAnnouncement } from '../../../packages/client/src/lib/parse-sap-announcement';
import { parseSsdpResponse } from '../../../packages/client/src/lib/parse-ssdp-response';
import { parseUpnpDeviceDescription } from '../../../packages/client/src/lib/parse-upnp-device-description';
import { reconnectPlan } from '../../../packages/client/src/lib/reconnect-plan';
import { refreshMatch } from '../../../packages/client/src/lib/refresh-match';
import { relayWindowSegments } from '../../../packages/client/src/lib/relay-window-segments';
import { selectQualityVariant } from '../../../packages/client/src/lib/select-quality-variant';
import { timestampRecoveryArgs } from '../../../packages/client/src/lib/timestamp-recovery-args';

describe('cache + reconnect policy', () => {
  test('cache settings clamp and default', () => {
    expect(normalizeCacheSettings(null).networkMs).toBe(1000);
    expect(normalizeCacheSettings({ liveMs: -5, fileMs: 999_999 }).liveMs).toBe(0);
    expect(normalizeCacheSettings({ fileMs: 999_999 }).fileMs).toBe(60_000);
    expect(relayWindowSegments(1000)).toBe(4);
    expect(relayWindowSegments(60_000)).toBe(30);
  });
  test('reconnect plan backs off, resumes VOD, rejoins live edge, gives up', () => {
    const policy = normalizeReconnectPolicy({ maxRetries: 3, baseDelayMs: 500, capMs: 5000 });
    expect(reconnectPlan(0, policy, 42, false)).toMatchObject({
      shouldRetry: true,
      delayMs: 500,
      resumeAtSec: 42,
    });
    expect(reconnectPlan(2, policy, 42, true)).toMatchObject({
      delayMs: 2000,
      resumeAtSec: null,
      seekToLiveEdge: true,
    });
    expect(reconnectPlan(3, policy, 42, false).shouldRetry).toBe(false);
  });
});

describe('advanced open + digest', () => {
  test('headers allowlisted, proxy validated, credentials flagged not stored', () => {
    const advanced = normalizeAdvancedOpen({
      headers: { 'X-Evil': 'no', Cookie: 'a=b' },
      referrer: 'https://example.com/',
      proxyUrl: 'socks5://127.0.0.1:1080',
      username: ' cam ',
      password: 'secret',
    });
    expect(advanced.headers).toEqual({ cookie: 'a=b', referer: 'https://example.com/' });
    expect(advanced.proxyUrl).toContain('socks5://');
    expect(advanced.username).toBe('cam');
    expect(advanced.hasPassword).toBe(true);
    expect(normalizeAdvancedOpen({ proxyUrl: 'ftp://x' }).proxyUrl).toBeNull();
  });
  test('digest challenge parse + authorization format', () => {
    const challenge = parseDigestChallenge(
      'Digest realm="cam", nonce="abc123", qop="auth,auth-int", algorithm=MD5-sess, opaque="op"',
    );
    expect(challenge).toMatchObject({ realm: 'cam', qop: 'auth', algorithm: 'MD5-SESS' });
    expect(parseDigestChallenge('Basic realm="x"')).toBeNull();
    const header = formatDigestAuthorization({
      username: 'u',
      realm: 'cam',
      nonce: 'abc123',
      uri: '/stream',
      response: 'deadbeef',
      qop: 'auth',
      nc: '00000001',
      cnonce: 'xyz',
      opaque: 'op',
      algorithm: 'MD5-SESS',
    });
    expect(header).toContain('response="deadbeef"');
    expect(header).toContain('qop=auth');
    expect(header).toContain('algorithm=MD5-SESS');
  });
});

describe('manual quality override', () => {
  const variants = [
    { uri: '360.m3u8', bandwidth: 800_000, width: 640, height: 360 },
    { uri: '720.m3u8', bandwidth: 2_500_000, width: 1280, height: 720 },
    { uri: '1080.m3u8', bandwidth: 5_000_000, width: 1920, height: 1080 },
  ];
  test('auto imposes nothing; cap picks best within; exact pins', () => {
    expect(
      selectQualityVariant(variants, {
        mode: 'auto',
        maxHeight: null,
        maxBandwidth: null,
        exactUri: null,
      }).chosen,
    ).toBeNull();
    const capped = selectQualityVariant(variants, {
      mode: 'cap',
      maxHeight: 720,
      maxBandwidth: null,
      exactUri: null,
    });
    expect(capped.chosen?.uri).toBe('720.m3u8');
    expect(capped.restrictions.maxHeight).toBe(720);
    expect(
      selectQualityVariant(variants, {
        mode: 'exact',
        maxHeight: null,
        maxBandwidth: null,
        exactUri: '360.m3u8',
      }).chosen?.uri,
    ).toBe('360.m3u8');
  });
});

describe('SAP, page URLs, UPnP', () => {
  test('SAP SDP announcement parses to RTP session', () => {
    const sessions = parseSapAnnouncement(
      [
        'v=0',
        's=Studio feed',
        'c=IN IP4 239.1.1.1/127',
        'm=video 5004 RTP/AVP 96',
        'a=rtpmap:96 H264/90000',
      ].join('\n'),
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      name: 'Studio feed',
      url: 'rtp://239.1.1.1:5004',
      codec: 'H264',
      clockRate: 90000,
    });
  });
  test('page URL classification with ids', () => {
    expect(classifyPageUrl('https://www.youtube.com/watch?v=abc123_-X')?.videoId).toBe('abc123_-X');
    expect(classifyPageUrl('https://youtu.be/abc123')?.site).toBe('youtube');
    expect(classifyPageUrl('https://vimeo.com/123456')?.videoId).toBe('123456');
    expect(classifyPageUrl('https://example.com/movie.mp4')).toBeNull();
  });
  test('UPnP device description + DIDL-Lite + SSDP', () => {
    const device = parseUpnpDeviceDescription(
      `<root><device><friendlyName> NAS &amp; DLNA </friendlyName><manufacturer>Acme</manufacturer>
       <serviceList><service><serviceType>urn:schemas-upnp-org:service:ContentDirectory:1</serviceType>
       <controlURL>/ctl/ContentDir</controlURL></service></serviceList></device></root>`,
      'http://192.168.1.5:8200/rootDesc.xml',
    );
    expect(device.friendlyName).toBe('NAS & DLNA');
    expect(device.contentDirectoryControlUrl).toBe('http://192.168.1.5:8200/ctl/ContentDir');
    const items = parseDidlLite(
      `<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/">
       <container id="1" parentID="0" childCount="3"><dc:title>Movies</dc:title></container>
       <item id="2" parentID="1"><dc:title>Film &amp; Co</dc:title>
       <res protocolInfo="http-get:*:video/x-matroska:*" size="12345" duration="1:02:03">http://nas/film.mkv</res></item>
       </DIDL-Lite>`,
    );
    expect(items[0]).toMatchObject({ kind: 'container', childCount: 3 });
    expect(items[1]).toMatchObject({
      title: 'Film & Co',
      mimeType: 'video/x-matroska',
      durationSec: 3723,
      sizeBytes: 12345,
    });
    expect(
      parseSsdpResponse('HTTP/1.1 200 OK\r\nLOCATION: http://nas/desc.xml\r\nST: urn:x\r\n')
        .location,
    ).toBe('http://nas/desc.xml');
  });
});

describe('frame handling', () => {
  test('cadence analysis: interlace, VFR, telecine', () => {
    const interlaced = analyzeCadence({ fieldOrder: 'tt', avgFps: 25, rFps: 25, height: 576 });
    expect(interlaced).toMatchObject({ interlaced: true, fieldOrder: 'tff' });
    expect(deinterlaceDecision('auto', interlaced).mode).toBe('bwdif');
    expect(deinterlaceDecision('off', interlaced).mode).toBe('off');
    const vfr = analyzeCadence({ fieldOrder: 'progressive', avgFps: 23.5, rFps: 60, height: 1080 });
    expect(vfr.variableFrameRate).toBe(true);
    const telecine = analyzeCadence({ fieldOrder: 'tt', avgFps: 29.97, rFps: 29.97, height: 480 });
    expect(telecine.telecineHint).toBe(true);
    expect(deinterlaceDecision('auto', telecine).mode).toBe('detelecine');
  });
  test('filter chain: field override, double-rate bob, decimation', () => {
    expect(
      frameFilterChain({
        deinterlaceMode: 'bwdif',
        fieldOrderOverride: 'bff',
        doubleRate: true,
        decimate: false,
        detelecine: false,
      }),
    ).toEqual(['setfield=bff', 'bwdif=mode=send_field:parity=1:deint=all']);
    expect(
      frameFilterChain({
        deinterlaceMode: 'detelecine',
        fieldOrderOverride: 'auto',
        doubleRate: false,
        decimate: true,
        detelecine: true,
      }),
    ).toEqual(['detelecine', 'mpdecimate', 'setpts=N/FRAME_RATE/TB']);
  });
  test('drop/dup policy, A/V sync, refresh match, TS recovery', () => {
    expect(
      frameDropPolicy({ lateMs: 200, queueDepth: 2, audioDriftMs: 0, variableFrameRate: false })
        .action,
    ).toBe('drop');
    expect(
      frameDropPolicy({ lateMs: -100, queueDepth: 0, audioDriftMs: 0, variableFrameRate: true }),
    ).toMatchObject({ action: 'duplicate', vsync: 'vfr' });
    expect(avSyncCorrection(10).action).toBe('none');
    expect(avSyncCorrection(100).audioFilter).toContain('atempo=1.002');
    expect(avSyncCorrection(-900).action).toBe('resync');
    expect(refreshMatch(24, 120).judder).toBe(false);
    expect(refreshMatch(24, 60).judder).toBe(true);
    expect(timestampRecoveryArgs(2)).toContain('+genpts+igndts');
    expect(timestampRecoveryArgs(0.1)).toEqual([]);
  });
});
