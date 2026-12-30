import { decodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-scrobble-credential';
import { resolveScrobbleConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-scrobble-config';
import {
  SCROBBLE_SERVICE_INFO,
  type ScrobbleService,
} from '@dockflow/plugin-keychain/functions/service-keys/scrobble-service';
import { TRPCError } from '@trpc/server';
import { fetchUpstream } from '../fetch-upstream';
import { getServiceKey } from '../keychain/get-service-key';
import { signAudioscrobblerParams } from './sign-audioscrobbler-params';

/**
 * Audioscrobbler web auth token flow (Last.fm/Libre.fm):
 * auth.getToken (signed) → the user authorises on the service's
 * page → auth.getSession exchanges the token for the session key
 * scrobbling signs with. The shared secret never leaves the server;
 * the browser only sees the authorisation URL and pastes the token
 * back (the service redirects to the API account's callback, whose
 * URL carries ?token=).
 */

async function signedCall(
  service: ScrobbleService,
  userId: string,
  method: string,
  extra: Record<string, string>,
): Promise<Record<string, unknown>> {
  const stored = await getServiceKey(userId, service);
  if (!stored) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Save the API key and shared secret first, then connect.',
    });
  }
  const config = resolveScrobbleConfig(service, stored.config);
  const credential = decodeScrobbleCredential(stored.value);
  if (!credential.sharedSecret) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Save the shared secret first, then connect.',
    });
  }
  const params = { method, api_key: config.apiKey, ...extra };
  const signed = {
    ...params,
    api_sig: signAudioscrobblerParams(params, credential.sharedSecret),
    format: 'json',
  };
  const baseUrl = config.baseUrl || SCROBBLE_SERVICE_INFO[service].apiBaseUrl;
  const response = await fetchUpstream(baseUrl, {
    method: 'POST',
    headers: [['content-type', 'application/x-www-form-urlencoded']] as [string, string][],
    body: new TextEncoder().encode(new URLSearchParams(signed).toString()),
    maxBytes: 256 * 1024,
    timeoutMs: 15_000,
  }).catch((error: unknown) => {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: error instanceof Error ? error.message : 'Scrobble service unreachable',
    });
  });
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(new TextDecoder().decode(response.body)) as Record<string, unknown>;
  } catch {
    // Handled by the error check below.
  }
  if (response.status < 200 || response.status >= 300 || typeof parsed.error === 'number') {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message:
        typeof parsed.message === 'string'
          ? parsed.message
          : `${service} answered ${response.status}`,
    });
  }
  return parsed;
}

/** Start: fetch a request token and build the authorisation URL. */
export async function audioscrobblerAuthStart(
  service: ScrobbleService,
  userId: string,
): Promise<{ authUrl: string; token: string }> {
  const stored = await getServiceKey(userId, service);
  if (!stored) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Save the API key and shared secret first, then connect.',
    });
  }
  const config = resolveScrobbleConfig(service, stored.config);
  const parsed = await signedCall(service, userId, 'auth.getToken', {});
  const token = typeof parsed.token === 'string' ? parsed.token : '';
  if (!token) {
    throw new TRPCError({ code: 'BAD_GATEWAY', message: `${service} returned no token` });
  }
  const authBase = SCROBBLE_SERVICE_INFO[service].authUrl ?? '';
  const authUrl = `${authBase}?api_key=${encodeURIComponent(config.apiKey)}&token=${encodeURIComponent(token)}`;
  return { authUrl, token };
}

/** Finish: exchange the authorised token for a session key + username. */
export async function audioscrobblerAuthFinish(
  service: ScrobbleService,
  userId: string,
  token: string,
): Promise<{ sessionKey: string; username: string }> {
  const parsed = await signedCall(service, userId, 'auth.getSession', { token });
  const session = (parsed.session ?? {}) as Record<string, unknown>;
  const sessionKey = typeof session.key === 'string' ? session.key : '';
  const username = typeof session.name === 'string' ? session.name : '';
  if (!sessionKey) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `${service} returned no session — authorise the token first, then finish.`,
    });
  }
  return { sessionKey, username };
}
