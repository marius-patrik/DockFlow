import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';

/**
 * Challenge login, client half: after the SSH probe proved the
 * system username and the tunnel/handshake proved the server, a
 * `needs-auth` server is asked for a login challenge, the challenge
 * is signed locally (runner `signChallenge`, agent/keychain key on
 * this machine), and only the signature is posted back for
 * verification. No private key, passphrase or password is ever
 * collected, sent or stored — the signature is the only credential
 * material that travels, and it is bound to this one challenge.
 *
 * Server contract (packages/server/src/remote-login.ts; request
 * bodies are strict — exactly these keys, responses parsed
 * junk-tolerantly):
 * - `POST /api/remote-login/challenge` `{ username }` ->
 *   `{ challengeId, challenge, expiresAt }`
 * - `POST /api/remote-login/verify` `{ challengeId, signature }` ->
 *   `{ username }`, the verified system username only. Mapping it
 *   to a Dockflow account/session is a separate slice (#1630); no
 *   cookie is minted by verify today, so a verified identity can
 *   still land in `needs-auth` until that mapping exists.
 *
 * The plain web client has no local signer, so callers must not
 * invoke this without a runner; they surface that honestly instead.
 */
export interface RemoteLoginChallengeResult {
  /** Identity the server verified from the signature. */
  verifiedIdentity: string;
  /** Session user the verify response reported, when it did. */
  user: { userId: string; username: string | null } | null;
}

export interface CompleteRemoteLoginChallengeArgs {
  /** Effective entry (tunnel origin for ssh-forward servers). */
  entry: RemoteServerEntry;
  /** System username verified by the SSH probe (`id -un`). */
  username: string;
  /** Local signer; resolves with the armoured signature only. */
  sign: (challenge: string) => Promise<string>;
  fetchFn?: (
    url: string,
    init: {
      method: string;
      credentials: RequestCredentials;
      headers: Record<string, string>;
      body: string;
    },
  ) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
}

const MAX_CHALLENGE_LEN = 8192;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function firstString(source: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

async function postJson(
  args: CompleteRemoteLoginChallengeArgs,
  path: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const fetchFn = args.fetchFn ?? ((url, init) => fetch(url, init));
  const response = await fetchFn(resolveRemoteServerEndpoints(args.entry).apiUrl(path), {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const parsed: unknown = await response.json().catch((error: unknown) => {
    ignoreCaughtError(
      'parse remote-login response body',
      error,
      'responses are parsed junk-tolerantly; a non-JSON body reads as empty and the HTTP status drives the error',
    );
    return null;
  });
  return { ok: response.ok, status: response.status, body: record(parsed) };
}

function serverError(step: string, status: number, body: Record<string, unknown>): Error {
  const detail = firstString(body, ['error', 'message']);
  return new Error(detail ?? `${step} answered HTTP ${status}`);
}

export async function completeRemoteLoginChallenge(
  args: CompleteRemoteLoginChallengeArgs,
): Promise<RemoteLoginChallengeResult> {
  const issued = await postJson(args, '/api/remote-login/challenge', {
    username: args.username,
  });
  if (!issued.ok) throw serverError('Login challenge request', issued.status, issued.body);
  const challenge = firstString(issued.body, ['challenge', 'nonce', 'payload']);
  if (!challenge || challenge.length > MAX_CHALLENGE_LEN) {
    throw new Error('Server issued no usable login challenge');
  }
  const challengeId = firstString(issued.body, ['challengeId', 'id']);
  if (!challengeId) throw new Error('Server issued no usable login challenge');

  // Signed on this machine; only the signature leaves it.
  const signature = await args.sign(challenge);

  const verified = await postJson(args, '/api/remote-login/verify', {
    challengeId,
    signature,
  });
  if (!verified.ok || verified.body.ok === false || verified.body.verified === false) {
    throw serverError('Login challenge verification', verified.status, verified.body);
  }
  const userRecord = record(verified.body.user);
  const userId = firstString(userRecord, ['id', 'userId']);
  const verifiedIdentity =
    firstString(verified.body, ['verifiedUsername', 'verifiedIdentity', 'username', 'identity']) ??
    firstString(userRecord, ['username', 'name']) ??
    args.username;
  return {
    verifiedIdentity,
    user: userId ? { userId, username: firstString(userRecord, ['name', 'username']) } : null,
  };
}
