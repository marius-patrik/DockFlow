import net from 'node:net';
import { TRPCError } from '@trpc/server';
import { assertUpstreamUrlAllowed } from './assert-upstream-url-allowed';
import { isAlwaysBlockedIp } from './is-always-blocked-ip';
import { isLoopbackIp } from './is-loopback-ip';

/**
 * Guard one stream URL. http(s) goes through the shared SSRF guard
 * (LAN + loopback allowed for host-gated users, metadata never);
 * other schemes get the same metadata/link-local literal check —
 * ffmpeg resolves names itself, and host access already implies host
 * control, so private camera addresses are the point.
 */
export async function assertStreamUrlAllowed(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a valid URL' });
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'metadata.google.internal' || host === 'metadata') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Blocked metadata endpoint' });
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    await assertUpstreamUrlAllowed(url, { allowPrivateNetwork: true, allowLoopback: true });
  } else if (net.isIP(host) && isAlwaysBlockedIp(host) && !isLoopbackIp(host)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Blocked link-local/metadata destination',
    });
  }
  return url;
}
