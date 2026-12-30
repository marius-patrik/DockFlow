import { resolveScrobbleConfig } from '@dockflow/client/lib/service-keys/resolve-scrobble-config';
import {
  SCROBBLE_SERVICE_INFO,
  type ScrobbleService,
} from '@dockflow/client/lib/service-keys/scrobble-service';
import { TRPCError } from '@trpc/server';
import { getServiceKey } from '../keychain/get-service-key';
import { signedCall } from './audioscrobbler-auth-signed-call';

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
