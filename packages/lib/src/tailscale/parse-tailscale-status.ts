import {
  EMPTY_TAILSCALE_STATUS,
  type TailscalePeer,
  type TailscaleStatus,
} from '../tailscale-types';
import { routeApproval } from './route-approval';

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}
function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
function bool(value: unknown): boolean {
  return value === true;
}
function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function peer(raw: unknown): TailscalePeer {
  const p = obj(raw);
  const dnsName = str(p.DNSName).replace(/\.$/, '');
  return {
    id: str(p.ID),
    hostname: str(p.HostName) || dnsName.split('.')[0] || str(p.ID),
    dnsName,
    os: str(p.OS),
    ips: strList(p.TailscaleIPs),
    online: bool(p.Online),
    active: bool(p.Active),
    exitNode: bool(p.ExitNode),
    exitNodeOption: bool(p.ExitNodeOption),
    relay: str(p.Relay),
    lastSeen: str(p.LastSeen) && !str(p.LastSeen).startsWith('0001-') ? str(p.LastSeen) : null,
    keyExpiry: str(p.KeyExpiry) && !str(p.KeyExpiry).startsWith('0001-') ? str(p.KeyExpiry) : null,
    tags: strList(p.Tags),
    rxBytes: num(p.RxBytes),
    txBytes: num(p.TxBytes),
    curAddr: str(p.CurAddr),
    lastHandshake:
      str(p.LastHandshake) && !str(p.LastHandshake).startsWith('0001-')
        ? str(p.LastHandshake)
        : null,
    allowedIps: strList(p.AllowedIPs),
    shareeNode: bool(p.ShareeNode),
    connection: !bool(p.Online)
      ? 'offline'
      : str(p.CurAddr)
        ? 'direct'
        : bool(p.Active)
          ? 'relay'
          : 'idle',
  };
}

/**
 * Parse `tailscale status --json` (ipnstate.Status) into the shared
 * contract. Junk-tolerant: unknown/missing fields degrade to empty
 * values, never throw — the daemon version on a user's machine is
 * not under Dockflow's control.
 */
export function parseTailscaleStatus(raw: unknown): TailscaleStatus {
  const s = obj(raw);
  const backendState = str(s.BackendState) || 'NoState';
  const selfRaw = s.Self ? peer(s.Self) : null;
  const peers = Object.values(obj(s.Peer))
    .map(peer)
    .sort((a, b) => Number(b.online) - Number(a.online) || a.hostname.localeCompare(b.hostname));
  const tailnet = obj(s.CurrentTailnet);
  const magicDnsSuffix = str(tailnet.MagicDNSSuffix).replace(/\.$/, '') || null;
  const prefs = obj(s.Prefs);
  const selfObj = obj(s.Self);
  const approval = routeApproval(
    strList(prefs.AdvertiseRoutes),
    strList(selfObj.AllowedIPs),
    strList(selfObj.PrimaryRoutes),
  );
  const exitNodeId = str(prefs.ExitNodeID) || null;
  const authUrl = str(s.AuthURL) || null;
  return {
    ...EMPTY_TAILSCALE_STATUS,
    available: true,
    daemonRunning: true,
    backendState,
    loggedIn: backendState === 'Running' || backendState === 'Starting',
    needsLogin: backendState === 'NeedsLogin' || backendState === 'NeedsMachineAuth',
    authUrl,
    tailnet: str(tailnet.Name) || null,
    magicDnsSuffix,
    self: selfRaw,
    peers,
    exitNodeId,
    acceptRoutes: bool(prefs.RouteAll),
    acceptDns: prefs.CorpDNS !== false,
    shieldsUp: bool(prefs.ShieldsUp),
    advertisedRoutes: strList(prefs.AdvertiseRoutes),
    advertiseExitNode:
      bool(prefs.AdvertiseExitNode) ||
      (strList(prefs.AdvertiseRoutes).includes('0.0.0.0/0') &&
        strList(prefs.AdvertiseRoutes).includes('::/0')),
    sshServer: bool(prefs.RunSSH),
    approvedRoutes: approval.approvedRoutes,
    pendingRoutes: approval.pendingRoutes,
    keyExpiry: selfRaw?.keyExpiry ?? null,
    health: strList(s.Health).filter(Boolean),
    certDomains: strList(s.CertDomains),
  };
}
