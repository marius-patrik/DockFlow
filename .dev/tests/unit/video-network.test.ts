import { describe, expect, test } from 'bun:test';
import { classifyStreamUrl } from '../../../packages/client/src/lib/classify-stream-url';
import { mapNetworkError } from '../../../packages/client/src/lib/map-network-error';
import { parseDashMpd } from '../../../packages/client/src/lib/parse-dash-mpd';
import { parseHlsPlaylist } from '../../../packages/client/src/lib/parse-hls-playlist';
import { parseIcecastDirectory } from '../../../packages/client/src/lib/parse-icecast-directory';
import { parseM3uPlaylist } from '../../../packages/client/src/lib/parse-m3u-playlist';
import { parsePlsPlaylist } from '../../../packages/client/src/lib/parse-pls-playlist';
import { parsePodcastFeed } from '../../../packages/client/src/lib/parse-podcast-feed';
import { reconnectDelayMs } from '../../../packages/client/src/lib/reconnect-delay-ms';

describe('classifyStreamUrl', () => {
  test('direct kinds', () => {
    expect(classifyStreamUrl('https://cdn.example.com/live/master.m3u8?token=x').kind).toBe('hls');
    expect(classifyStreamUrl('https://cdn.example.com/manifest.mpd').kind).toBe('dash');
    const progressive = classifyStreamUrl('https://example.com/movie.mp4');
    expect(progressive.kind).toBe('progressive');
    expect(progressive.directPlayable).toBe(true);
  });
  test('relay kinds', () => {
    for (const [url, kind] of [
      ['rtsp://cam.local:554/stream1', 'rtsp'],
      ['rtmp://ingest.example.com/live/key', 'rtmp'],
      ['srt://example.com:9000?mode=caller', 'srt'],
      ['udp://@239.1.1.1:1234', 'rtp-udp'],
      ['ftp://files.example.com/movie.mkv', 'ftp'],
    ] as const) {
      const c = classifyStreamUrl(url);
      expect(c.kind).toBe(kind);
      expect(c.needsRelay).toBe(true);
    }
  });
  test('feeds and honest unsupported', () => {
    expect(classifyStreamUrl('https://example.com/podcast/feed.xml').kind).toBe('podcast');
    expect(classifyStreamUrl('https://example.com/radio.pls').kind).toBe('radio');
    const mms = classifyStreamUrl('mms://example.com/stream');
    expect(mms.kind).toBe('unsupported');
    expect(mms.reason).toContain('legacy');
    expect(classifyStreamUrl('not a url').kind).toBe('unknown');
    expect(classifyStreamUrl('gopher://example.com/x').reason).toContain('gopher');
  });
});

describe('parseHlsPlaylist', () => {
  test('master variants sorted, media renditions, relative URIs resolved', () => {
    const master = parseHlsPlaylist(
      [
        '#EXTM3U',
        '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",DEFAULT=YES,URI="audio/en.m3u8"',
        '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.4d401f,mp4a.40.2",AUDIO="aud"',
        '360/index.m3u8',
        '#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080,FRAME-RATE=29.970,AUDIO="aud"',
        '1080/index.m3u8',
      ].join('\n'),
      'https://cdn.example.com/live/master.m3u8',
    );
    expect(master.isMaster).toBe(true);
    expect(master.isLive).toBe(true);
    expect(master.variants.map((v) => v.height)).toEqual([1080, 360]);
    expect(master.variants[0]?.uri).toBe('https://cdn.example.com/live/1080/index.m3u8');
    expect(master.media[0]).toMatchObject({ type: 'AUDIO', language: 'en', isDefault: true });
  });
  test('media playlist VOD', () => {
    const media = parseHlsPlaylist(
      '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\nseg0.ts\n#EXTINF:4.5,\nseg1.ts\n#EXT-X-ENDLIST\n',
      'https://example.com/vod/index.m3u8',
    );
    expect(media.isMaster).toBe(false);
    expect(media.isLive).toBe(false);
    expect(media.segmentCount).toBe(2);
    expect(media.targetDurationSec).toBe(6);
  });
});

describe('parseDashMpd', () => {
  test('representations and duration', () => {
    const mpd = parseDashMpd(
      `<MPD type="static" mediaPresentationDuration="PT1H2M3.5S">
        <Period><AdaptationSet mimeType="video/mp4" codecs="avc1.640028">
          <Representation id="v1" bandwidth="800000" width="640" height="360"/>
          <Representation id="v2" bandwidth="5000000" width="1920" height="1080"/>
        </AdaptationSet>
        <AdaptationSet mimeType="audio/mp4"><Representation id="a1" bandwidth="128000" codecs="mp4a.40.2"/></AdaptationSet>
        </Period></MPD>`,
    );
    expect(mpd.isLive).toBe(false);
    expect(mpd.durationSec).toBeCloseTo(3723.5);
    expect(mpd.representations.map((r) => r.id)).toEqual(['v2', 'v1', 'a1']);
    expect(mpd.representations[0]?.codecs).toBe('avc1.640028');
  });
});

describe('feeds and radio', () => {
  test('podcast RSS episodes', () => {
    const feed = parsePodcastFeed(
      `<rss><channel><title>Show &amp; Tell</title><description>About</description>
        <item><title>Ep 1</title><enclosure url="https://example.com/ep1.mp3" type="audio/mpeg"/>
        <itunes:duration>1:02:03</itunes:duration><pubDate>Mon, 01 Dec 2026</pubDate><guid>g1</guid></item>
        <item><title>No audio</title></item>
      </channel></rss>`,
    );
    expect(feed.title).toBe('Show & Tell');
    expect(feed.episodes).toHaveLength(1);
    expect(feed.episodes[0]).toMatchObject({ durationSec: 3723, guid: 'g1' });
  });
  test('icecast directory + pls/m3u', () => {
    const stations = parseIcecastDirectory(
      `<directory><entry><server_name>Jazz FM</server_name><listen_url>https://example.com/jazz</listen_url><genre>Jazz</genre><bitrate>128</bitrate><server_type>audio/mpeg</server_type></entry></directory>`,
    );
    expect(stations[0]).toMatchObject({ name: 'Jazz FM', bitrateKbps: 128 });
    expect(parsePlsPlaylist('[playlist]\nFile1=https://example.com/stream\n')).toBe(
      'https://example.com/stream',
    );
    expect(parseM3uPlaylist('#EXTM3U\n#EXTINF:-1,Radio\nhttps://example.com/r\n')).toBe(
      'https://example.com/r',
    );
  });
});

describe('errors and reconnect', () => {
  test('human mapping', () => {
    expect(mapNetworkError('HTTP 403 Forbidden').action).toBe('check-credentials');
    expect(mapNetworkError('connect ETIMEDOUT').retryable).toBe(true);
    expect(mapNetworkError('getaddrinfo ENOTFOUND x').action).toBe('edit-url');
  });
  test('backoff caps', () => {
    expect(reconnectDelayMs(1)).toBe(1000);
    expect(reconnectDelayMs(3)).toBe(4000);
    expect(reconnectDelayMs(99)).toBe(30_000);
  });
});
