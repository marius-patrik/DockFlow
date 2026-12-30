import { describe, expect, test } from 'bun:test';
import { buildBrowseSoapResponse } from '../../../packages/client/src/lib/build-browse-soap-response';
import { buildContentDirectoryDidl } from '../../../packages/client/src/lib/build-content-directory-didl';
import { buildDeviceDescription } from '../../../packages/client/src/lib/build-device-description';
import { buildRendererMetadata } from '../../../packages/client/src/lib/build-renderer-metadata';
import { buildRendererTranscodeArgs } from '../../../packages/client/src/lib/build-renderer-transcode-args';
import { buildSoapEnvelope } from '../../../packages/client/src/lib/build-soap-envelope';
import { buildSsdpSearch } from '../../../packages/client/src/lib/build-ssdp-search';
import { classifySsdpDevice } from '../../../packages/client/src/lib/classify-ssdp-device';
import { decideRendererPlayback } from '../../../packages/client/src/lib/decide-renderer-playback';
import { dedupeSsdpResponses } from '../../../packages/client/src/lib/dedupe-ssdp-responses';
import { formatRelTime } from '../../../packages/client/src/lib/format-rel-time';
import { mimeForExtension } from '../../../packages/client/src/lib/mime-for-extension';
import { parseDidlLite } from '../../../packages/client/src/lib/parse-didl-lite';
import { parsePositionInfo } from '../../../packages/client/src/lib/parse-position-info';
import { parseRelTime } from '../../../packages/client/src/lib/parse-rel-time';
import { parseSinkProtocolInfo } from '../../../packages/client/src/lib/parse-sink-protocol-info';
import { parseSoapFault } from '../../../packages/client/src/lib/parse-soap-fault';
import { parseSoapValue } from '../../../packages/client/src/lib/parse-soap-value';
import { parseSsdpResponse } from '../../../packages/client/src/lib/parse-ssdp-response';
import { parseTransportInfo } from '../../../packages/client/src/lib/parse-transport-info';
import { parseUpnpDeviceDescription } from '../../../packages/client/src/lib/parse-upnp-device-description';
import { rendererProfileById } from '../../../packages/client/src/lib/renderer-profile-by-id';
import { rendererSoapCall } from '../../../packages/client/src/lib/renderer-soap-call';

describe('SSDP discovery engine', () => {
  test('M-SEARCH datagram carries host, man, mx and target', () => {
    const datagram = buildSsdpSearch('urn:schemas-upnp-org:device:MediaRenderer:1', 9);
    expect(datagram).toContain('M-SEARCH * HTTP/1.1');
    expect(datagram).toContain('HOST: 239.255.255.250:1900');
    expect(datagram).toContain('MAN: "ssdp:discover"');
    expect(datagram).toContain('MX: 5');
    expect(datagram).toContain('ST: urn:schemas-upnp-org:device:MediaRenderer:1');
  });

  test('classification and dedupe by uuid then location', () => {
    expect(classifySsdpDevice('urn:schemas-upnp-org:device:MediaRenderer:1', null)).toBe(
      'media-renderer',
    );
    expect(
      classifySsdpDevice(null, 'uuid:abc::urn:schemas-upnp-org:service:ContentDirectory:1'),
    ).toBe('content-directory');
    const a = parseSsdpResponse(
      'HTTP/1.1 200 OK\r\nLOCATION: http://192.168.1.9:8200/rootDesc.xml\r\nST: urn:schemas-upnp-org:device:MediaServer:1\r\nUSN: uuid:11111111-2222-3333-4444-555555555555::urn:schemas-upnp-org:device:MediaServer:1\r\nSERVER: Linux UPnP/1.0\r\n\r\n',
    );
    const dupe = { ...a, location: 'http://192.168.1.9:8200/other.xml' };
    const noLocation = { ...a, location: null, usn: 'uuid:99999999-8888-7777-6666-555555555555' };
    expect(dedupeSsdpResponses([a, dupe, noLocation])).toEqual([a]);
  });
});

describe('SOAP renderer control', () => {
  test('envelope escapes args and fault parsing is plain', () => {
    const envelope = buildSoapEnvelope('urn:schemas-upnp-org:service:AVTransport:1', 'Seek', {
      InstanceID: 0,
      Unit: 'REL_TIME',
      Target: '0:01:02',
    });
    expect(envelope).toContain('<u:Seek');
    expect(envelope).toContain('<Target>0:01:02</Target>');
    const fault =
      '<s:Envelope><s:Body><s:Fault><faultstring>UPnPError</faultstring><detail><UPnPError><errorCode>701</errorCode><errorDescription>Transition not available</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>';
    expect(parseSoapFault(fault)).toBe('Transition not available (UPnP error 701)');
    expect(parseSoapFault('<ok/>')).toBeNull();
  });

  test('action calls and status parsers', () => {
    expect(rendererSoapCall('seek', { seekSec: 3725 }).args.Target).toBe('1:02:05');
    expect(rendererSoapCall('volume', { volume: 140 }).args.DesiredVolume).toBe(100);
    expect(formatRelTime(65)).toBe('0:01:05');
    expect(parseRelTime('2:03:04')).toBe(7384);
    expect(parseRelTime('junk')).toBeNull();
    const transport = parseTransportInfo(
      '<GetTransportInfoResponse><CurrentTransportState>PLAYING</CurrentTransportState><CurrentTransportStatus>OK</CurrentTransportStatus><CurrentSpeed>1</CurrentSpeed></GetTransportInfoResponse>',
    );
    expect(transport.state).toBe('PLAYING');
    const position = parsePositionInfo(
      '<GetPositionInfoResponse><TrackURI>http://x/y.mp4</TrackURI><TrackDuration>0:10:00</TrackDuration><RelTime>0:01:30</RelTime></GetPositionInfoResponse>',
    );
    expect(position).toEqual({ trackUri: 'http://x/y.mp4', durationSec: 600, positionSec: 90 });
    expect(parseSoapValue('<a><CurrentVolume>42</CurrentVolume></a>', 'CurrentVolume')).toBe('42');
  });

  test('metadata DIDL escapes title and carries res attributes', () => {
    const didl = buildRendererMetadata('http://host/item/1?a=1&b=2', {
      title: 'Film <One> & "Two"',
      mimeType: 'video/mp4',
      durationSec: 600,
      sizeBytes: 1234,
      width: 1920,
      height: 1080,
    });
    expect(didl).toContain('Film &lt;One&gt; &amp; &quot;Two&quot;');
    expect(didl).toContain('protocolInfo="http-get:*:video/mp4:*"');
    expect(didl).toContain('duration="0:10:00"');
    expect(didl).toContain('resolution="1920x1080"');
  });
});

describe('renderer profiles and decision', () => {
  const sinkXml =
    '<GetProtocolInfoResponse><Source></Source><Sink>http-get:*:video/mp4:DLNA.ORG_PN=AVC_MP4_MP_SD_AAC_MULT5,http-get:*:video/mpeg:DLNA.ORG_PN=MPEG_TS_HD_NA,http-get:*:audio/mpeg:*</Sink></GetProtocolInfoResponse>';

  test('sink protocolInfo parsing keeps mime and DLNA profile', () => {
    const sink = parseSinkProtocolInfo(sinkXml);
    expect(sink).toHaveLength(3);
    expect(sink[0]).toEqual({ mimeType: 'video/mp4', dlnaProfile: 'AVC_MP4_MP_SD_AAC_MULT5' });
    expect(parseSinkProtocolInfo('<x/>')).toEqual([]);
  });

  test('direct when sink accepts mime and codec is a TV codec', () => {
    const sink = parseSinkProtocolInfo(sinkXml);
    const direct = decideRendererPlayback(
      {
        container: 'mp4',
        videoCodec: 'h264',
        height: 1080,
        bitrateKbps: null,
        mimeType: 'video/mp4',
      },
      sink,
      'auto',
    );
    expect(direct.mode).toBe('direct');
    const mkv = decideRendererPlayback(
      {
        container: 'mkv',
        videoCodec: 'hevc',
        height: 2160,
        bitrateKbps: null,
        mimeType: 'video/x-matroska',
      },
      sink,
      'auto',
    );
    expect(mkv.mode).toBe('transcode');
    expect(mkv.profile.id).toBe('1080p');
    const oddCodec = decideRendererPlayback(
      {
        container: 'mp4',
        videoCodec: 'theora',
        height: 480,
        bitrateKbps: null,
        mimeType: 'video/mp4',
      },
      sink,
      'auto',
    );
    expect(oddCodec.mode).toBe('transcode');
    expect(oddCodec.profile.id).toBe('480p');
  });

  test('unknown sink falls back with honest reason; explicit profile wins', () => {
    const fallback = decideRendererPlayback(
      {
        container: 'mkv',
        videoCodec: 'h264',
        height: 720,
        bitrateKbps: null,
        mimeType: 'video/x-matroska',
      },
      [],
      'auto',
    );
    expect(fallback.mode).toBe('transcode');
    expect(fallback.reason).toContain('lowest common denominator');
    const explicit = decideRendererPlayback(
      {
        container: 'mkv',
        videoCodec: 'h264',
        height: 720,
        bitrateKbps: null,
        mimeType: 'video/x-matroska',
      },
      [],
      'original',
    );
    expect(explicit.mode).toBe('direct');
    expect(rendererProfileById('nope').id).toBe('720p');
  });

  test('transcode argv scales, caps bitrate and pipes MPEG-TS', () => {
    const args = buildRendererTranscodeArgs('/media/film.mkv', rendererProfileById('720p'));
    expect(args).toContain('scale=-2:min(720\\,ih)');
    expect(args).toContain('6000k');
    expect(args.slice(-2)).toEqual(['mpegts', 'pipe:1']);
    const audio = buildRendererTranscodeArgs('/media/film.mkv', rendererProfileById('audio'));
    expect(audio).toContain('-vn');
    expect(audio.slice(-2)).toEqual(['adts', 'pipe:1']);
  });
});

describe('DLNA media server documents', () => {
  test('device description parses back with control URLs', () => {
    const xml = buildDeviceDescription(
      'http://tailnet:3001/api/video/dlna/tok',
      'Dockflow <Library>',
      'abc-123',
    );
    const device = parseUpnpDeviceDescription(
      xml,
      'http://tailnet:3001/api/video/dlna/tok/device.xml',
    );
    expect(device.friendlyName).toBe('Dockflow <Library>');
    expect(device.contentDirectoryControlUrl).toBe(
      'http://tailnet:3001/api/video/dlna/tok/content-directory',
    );
    expect(device.connectionManagerControlUrl).toBe(
      'http://tailnet:3001/api/video/dlna/tok/connection-manager',
    );
  });

  test('browse DIDL round-trips through the slice-15 parser', () => {
    const didl = buildContentDirectoryDidl(
      [
        {
          id: 7,
          title: 'Film & More',
          kind: 'movie',
          durationSec: 5400,
          sizeBytes: 999,
          width: 1920,
          height: 1080,
          mimeType: 'video/mp4',
        },
      ],
      (item) => `http://host/api/video/dlna/tok/item/${item.id}`,
    );
    const response = buildBrowseSoapResponse(didl, 1, 1);
    const result = parseSoapValue(response, 'Result');
    expect(result).not.toBeNull();
    const items = parseDidlLite(result as string);
    expect(items).toHaveLength(1);
    expect(items[0]!.title).toBe('Film & More');
    expect(items[0]!.resourceUrl).toBe('http://host/api/video/dlna/tok/item/7');
    expect(items[0]!.durationSec).toBe(5400);
    expect(items[0]!.mimeType).toBe('video/mp4');
  });

  test('mime mapping', () => {
    expect(mimeForExtension('.mkv')).toBe('video/x-matroska');
    expect(mimeForExtension('mp3')).toBe('audio/mpeg');
    expect(mimeForExtension('.xyz')).toBe('application/octet-stream');
  });
});
