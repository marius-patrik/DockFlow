import type { TailscaleStatus } from '../tailscale-types';

/**
 * Remote live login/serve verification (PLAN row 28).
 *
 * Pure verdict over the live Tailscale status the server already
 * reports: it never claims a login happened, it only says whether
 * the status in hand proves one. `verified` requires every step to
 * pass in that status — strict backend `Running` (the status parser
 * also counts `Starting` as logged in, which is not yet a usable
 * login), a serve mapping for `/` targeting the Dockflow client,
 * a share URL whose host is this node, no funnel exposure, and no
 * health warnings or expired node key. Anything the maintainer
 * still has to do (sign in, turn serve on) is `pending`; a status
 * that contradicts a working tailnet-only serve (wrong target,
 * funnel on, mismatched share URL, health warnings) is `fail`, so
 * the panel can never show a false green.
 */

/** Port the Dockflow client serves on in dev and production preview. */
export const REMOTE_SERVE_TARGET_PORT = 5173;

type RemoteVerificationState = 'pass' | 'pending' | 'fail';

export type RemoteVerificationStepId =
  | 'installed'
  | 'daemon'
  | 'loggedIn'
  | 'serve'
  | 'shareUrl'
  | 'tailnetOnly'
  | 'health';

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

function shareUrlState(status: TailscaleStatus): RemoteVerificationState {
  if (!status.shareUrl) return 'pending';
  try {
    const url = new URL(status.shareUrl);
    if (url.protocol !== 'https:') return 'fail';
    if (status.self?.dnsName && url.hostname !== status.self.dnsName) return 'fail';
    return 'pass';
  } catch {
    return 'fail';
  }
}

export function remoteLoginServeVerification(
  status: TailscaleStatus,
): RemoteLoginServeVerification {
  const clientMapping = status.serveMappings.find(
    (mapping) => mapping.path === '/' && CLIENT_TARGET.test(mapping.target),
  );
  const funnelExposed =
    status.funnelEnabled || status.serveMappings.some((mapping) => mapping.funnel);
  const loggedIn =
    status.loggedIn && !status.needsLogin && status.backendState === 'Running';

  const steps: RemoteVerificationStep[] = [
    { id: 'installed', state: status.available ? 'pass' : 'pending' },
    { id: 'daemon', state: status.daemonRunning ? 'pass' : 'pending' },
    { id: 'loggedIn', state: loggedIn ? 'pass' : 'pending' },
    {
      id: 'serve',
      state: clientMapping && !clientMapping.funnel
        ? 'pass'
        : status.serveEnabled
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
