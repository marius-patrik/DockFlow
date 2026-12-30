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

export async function signedCall(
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
