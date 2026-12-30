import type { ScrobbleService } from '@dockflow/client/lib/service-keys/scrobble-service';
import { TRPCError } from '@trpc/server';
import { signedCall } from './audioscrobbler-auth-signed-call';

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
