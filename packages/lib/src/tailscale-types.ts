/** Shared Remote/Tailscale contract (.agents/requirements/remote-tailscale.md). */

export interface TailscalePeer {
  id: string;
  hostname: string;
  dnsName: string;
  os: string;
  ips: string[];
  online: boolean;
  active: boolean;
  exitNode: boolean;
  exitNodeOption: boolean;
  relay: string;
  lastSeen: string | null;
  keyExpiry: string | null;
  tags: string[];
  rxBytes: number;
  txBytes: number;
  /** Slice 5: live connection detail from status --json. */
  curAddr: string;
  lastHandshake: string | null;
  allowedIps: string[];
  shareeNode: boolean;
  connection: 'direct' | 'relay' | 'idle' | 'offline';
}

export interface TailscaleServeMapping {
  /** host:port key from serve status, e.g. node.tailnet.ts.net:443 */
  hostPort: string;
  httpsPort: number | null;
  path: string;
  target: string;
  funnel: boolean;
}

export interface TailscaleStatus {
  /** Binary found (managed, system, or env override). */
  available: boolean;
  mode: 'managed' | 'system' | 'none';
  version: string | null;
  /** Daemon answering on the account socket / system socket. */
  daemonRunning: boolean;
  backendState: string;
  loggedIn: boolean;
  needsLogin: boolean;
  authUrl: string | null;
  tailnet: string | null;
  magicDnsSuffix: string | null;
  self: TailscalePeer | null;
  peers: TailscalePeer[];
  /** https://<node>.<tailnet>.ts.net when serve exposes Dockflow. */
  shareUrl: string | null;
  serveEnabled: boolean;
  funnelEnabled: boolean;
  exitNodeId: string | null;
  acceptRoutes: boolean;
  acceptDns: boolean;
  shieldsUp: boolean;
  advertisedRoutes: string[];
  keyExpiry: string | null;
  /** Plain-language limits/status for the UI, never a silent no-op. */
  note: string | null;
  /** Managed daemon supervision + SOCKS5 tailnet egress (slice 2). */
  daemonRestarts: number;
  daemonUptimeMs: number | null;
  socks5: string | null;
  keyExpiryState: 'none' | 'ok' | 'soon' | 'expired';
  keyExpiryDaysLeft: number | null;
  /** Slice 3: serve/funnel mappings detail + advertised exit node. */
  serveMappings: TailscaleServeMapping[];
  advertiseExitNode: boolean;
  sshServer: boolean;
  /** Slice 4: advertised routes by admin-console approval state. */
  approvedRoutes: string[];
  pendingRoutes: string[];
  /** Slice 5: daemon health warnings + HTTPS cert domains. */
  health: string[];
  certDomains: string[];
}

export const EMPTY_TAILSCALE_STATUS: TailscaleStatus = {
  available: false,
  mode: 'none',
  version: null,
  daemonRunning: false,
  backendState: 'NoState',
  loggedIn: false,
  needsLogin: false,
  authUrl: null,
  tailnet: null,
  magicDnsSuffix: null,
  self: null,
  peers: [],
  shareUrl: null,
  serveEnabled: false,
  funnelEnabled: false,
  exitNodeId: null,
  acceptRoutes: false,
  acceptDns: true,
  shieldsUp: false,
  advertisedRoutes: [],
  keyExpiry: null,
  note: null,
  daemonRestarts: 0,
  daemonUptimeMs: null,
  socks5: null,
  keyExpiryState: 'none',
  keyExpiryDaysLeft: null,
  serveMappings: [],
  advertiseExitNode: false,
  sshServer: false,
  approvedRoutes: [],
  pendingRoutes: [],
  health: [],
  certDomains: [],
};
