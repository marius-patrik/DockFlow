import { SSDP_MULTICAST_HOST, SSDP_PORT } from './video-cast';

export function buildSsdpSearch(target: string, mxSec = 2): string {
  const mx = Math.min(5, Math.max(1, Math.round(mxSec)));
  return [
    'M-SEARCH * HTTP/1.1',
    `HOST: ${SSDP_MULTICAST_HOST}:${SSDP_PORT}`,
    'MAN: "ssdp:discover"',
    `MX: ${mx}`,
    `ST: ${target}`,
    'USER-AGENT: Dockflow/1.0 UPnP/1.0',
    '',
    '',
  ].join('\r\n');
}
