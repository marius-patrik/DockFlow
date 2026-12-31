import type { TailscalePeer } from '../tailscale-types';

/** Share URL for a serve-exposed Dockflow from the self node's DNS name. */
export function tailscaleShareUrl(self: TailscalePeer | null, httpsPort = 443): string | null {
  if (!self?.dnsName) return null;
  return httpsPort === 443 ? `https://${self.dnsName}` : `https://${self.dnsName}:${httpsPort}`;
}
