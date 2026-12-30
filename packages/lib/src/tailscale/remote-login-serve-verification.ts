import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { TailscaleStatus } from '../tailscale-types';

/**
 * Remote live login/serve verification (PLAN row 26).
 *
 * Pure verdict over the live Tailscale status the server already
 * reports: it never claims a login happened, it only says whether
 * the status in hand proves one. `verified` requires every step to
 * pass in that status — strict backend `Running` (the status parser
 * also counts `Starting` as logged in, which is not yet a usable
 * login), a serve mapping for `/` targeting the Dockflow client,
 * a share URL whose host and port are this node's serve mapping
 * (a mapping or URL for another host/port proves nothing about this
 * node), no funnel exposure, and no
 * health warnings or expired node key. A self-contradictory status
 * proves nothing either: a login claim without an installed client,
 * a running daemon, a real mode, an online self node, or with a
 * pending auth URL is not a live login, and a serve endpoint whose
 * `host:port` key disagrees with its HTTPS port, or that also maps
 * `/` somewhere else, is ambiguous. Anything the maintainer
 * still has to do (sign in, turn serve on) is `pending`; a status
 * that contradicts a working tailnet-only serve (wrong target,
 * funnel on, mismatched share URL, health warnings) is `fail`, so
 * the panel can never show a false green.
 */

/** Port the Dockflow client serves on in dev and production preview. */
export const REMOTE_SERVE_TARGET_PORT = 5173;

type RemoteVerificationState = 'pass' | 'pending' | 'fail';

export type RemoteVerificationStepId =
  'installed' | 'daemon' | 'loggedIn' | 'serve' | 'shareUrl' | 'tailnetOnly' | 'health';

interface RemoteVerificationStep {
  id: RemoteVerificationStepId;
  state: RemoteVerificationState;
}

export interface RemoteLoginServeVerification {
  overall: 'verified' | 'pending' | 'blocked';
  steps: RemoteVerificationStep[];
}

const CLIENT_TARGET = new RegExp(
  `^https?://(127\\.0\\.0\\.1|localhost):${REMOTE_SERVE_TARGET_PORT}/?$`,
);

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, '');
}

/** Host part of a serve mapping's `host:port` key, normalized. */
function mappingHost(hostPort: string): string {
  const bracketed = /^\[(.+)\]:\d+$/.exec(hostPort);
  if (bracketed) return normalizeHost(bracketed[1] ?? '');
  const cut = hostPort.lastIndexOf(':');
  const host = cut > 0 && /^\d+$/.test(hostPort.slice(cut + 1)) ? hostPort.slice(0, cut) : hostPort;
  return normalizeHost(host);
}

/** Port part of a serve mapping's `host:port` key, or null if absent. */
function mappingPort(hostPort: string): number | null {
  const match = /:(\d+)$/.exec(hostPort.trim());
  return match ? Number(match[1]) : null;
}

function parseShareUrl(status: TailscaleStatus): URL | null {
  if (!status.shareUrl) return null;
  try {
    return new URL(status.shareUrl);
  } catch (error) {
    ignoreCaughtError(
      'parse tailscale share url',
      error,
      'a malformed share url reads as not yet verified',
    );
    return null;
  }
}

function shareUrlState(status: TailscaleStatus): RemoteVerificationState {
  if (!status.shareUrl) return 'pending';
  const url = parseShareUrl(status);
  if (!url) return 'fail';
  if (url.protocol !== 'https:') return 'fail';
  if (url.username || url.password || url.search || url.hash) return 'fail';
  if (url.pathname !== '/') return 'fail';
  const selfDns = status.self?.dnsName ? normalizeHost(status.self.dnsName) : '';
  if (!selfDns || normalizeHost(url.hostname) !== selfDns) return 'fail';
  return 'pass';
}

export function remoteLoginServeVerification(
  status: TailscaleStatus,
): RemoteLoginServeVerification {
  const selfDns = status.self?.dnsName ? normalizeHost(status.self.dnsName) : '';
  const shareUrl = parseShareUrl(status);
  const sharePort = shareUrl ? Number(shareUrl.port || 443) : null;
  const clientCandidates = status.serveMappings.filter(
    (mapping) => mapping.path === '/' && CLIENT_TARGET.test(mapping.target),
  );
  // Only a mapping on this node, on the port the share URL points at,
  // proves this node's serve; a client mapping for another host/port
  // is a contradiction, not a pass. The mapping's `host:port` key and
  // its HTTPS port must also agree — a status that names two ports
  // for one endpoint does not prove which one serves the client.
  const clientMapping = clientCandidates.find(
    (mapping) =>
      selfDns !== '' &&
      mappingHost(mapping.hostPort) === selfDns &&
      mapping.httpsPort !== null &&
      mappingPort(mapping.hostPort) === mapping.httpsPort &&
      (sharePort === null || mapping.httpsPort === sharePort),
  );
  // The same endpoint also mapping `/` to a non-client target is
  // ambiguous about what the share URL actually serves.
  const conflictingRootMapping =
    clientMapping !== undefined &&
    status.serveMappings.some(
      (mapping) =>
        mapping !== clientMapping &&
        mapping.path === '/' &&
        mappingHost(mapping.hostPort) === selfDns &&
        mapping.httpsPort === clientMapping.httpsPort &&
        !CLIENT_TARGET.test(mapping.target),
    );
  const funnelExposed =
    status.funnelEnabled || status.serveMappings.some((mapping) => mapping.funnel);
  // A live login needs the whole chain in one status: installed
  // client, answering daemon, a real mode, strict Running, no
  // pending auth URL, and this node online. Any missing link reads
  // as maintainer-pending, never as verified.
  const loggedIn =
    status.available &&
    status.daemonRunning &&
    status.mode !== 'none' &&
    status.loggedIn &&
    !status.needsLogin &&
    !status.authUrl &&
    status.backendState === 'Running' &&
    selfDns !== '' &&
    status.self?.online === true;

  const steps: RemoteVerificationStep[] = [
    { id: 'installed', state: status.available ? 'pass' : 'pending' },
    { id: 'daemon', state: status.daemonRunning ? 'pass' : 'pending' },
    { id: 'loggedIn', state: loggedIn ? 'pass' : 'pending' },
    {
      id: 'serve',
      state:
        clientMapping && !conflictingRootMapping && !clientMapping.funnel && status.serveEnabled
          ? 'pass'
          : status.serveEnabled || clientCandidates.length > 0
            ? 'fail'
            : 'pending',
    },
    { id: 'shareUrl', state: shareUrlState(status) },
    {
      id: 'tailnetOnly',
      state: funnelExposed ? 'fail' : clientMapping ? 'pass' : 'pending',
    },
    {
      id: 'health',
      state:
        status.health.length > 0 || status.keyExpiryState === 'expired'
          ? 'fail'
          : loggedIn
            ? 'pass'
            : 'pending',
    },
  ];

  const overall = steps.every((step) => step.state === 'pass')
    ? 'verified'
    : steps.some((step) => step.state === 'fail')
      ? 'blocked'
      : 'pending';
  return { overall, steps };
}
