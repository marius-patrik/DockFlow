import { clampTtl } from './clamp-ttl';
import { isMulticastHost } from './is-multicast-host';
import type { SdpInput } from './video-sout';

export function buildSdp(input: SdpInput): string {
  const name = input.name.replace(/[\r\n]/g, ' ').trim() || 'Dockflow stream';
  const ttl = clampTtl(input.ttl);
  const connection =
    isMulticastHost(input.host) && ttl !== null
      ? `c=IN IP4 ${input.host}/${ttl}`
      : `c=IN IP4 ${input.host}`;
  return [
    'v=0',
    `o=- ${input.sessionId ?? 1} ${input.version ?? 1} IN IP4 ${input.originIp}`,
    `s=${name}`,
    'i=Dockflow stream output (MPEG-TS)',
    connection,
    't=0 0',
    'a=tool:dockflow',
    'a=recvonly',
    `m=video ${input.port} RTP/AVP 33`,
    'a=rtpmap:33 MP2T/90000',
    '',
  ].join('\r\n');
}
