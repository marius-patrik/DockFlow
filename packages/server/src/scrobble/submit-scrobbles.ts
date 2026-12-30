import { buildAudioscrobblerParams } from '@dockflow/plugin-keychain/functions/service-keys/build-audioscrobbler-params';
import { buildListenBrainzPayload } from '@dockflow/plugin-keychain/functions/service-keys/build-listenbrainz-payload';
import { decodeScrobbleCredential } from '@dockflow/plugin-keychain/functions/service-keys/decode-scrobble-credential';
import {
  resolveScrobbleConfig,
  type ScrobbleConfig,
} from '@dockflow/plugin-keychain/functions/service-keys/resolve-scrobble-config';
import type { ScrobbleListen } from '@dockflow/plugin-keychain/functions/service-keys/scrobble-listen';
import {
  SCROBBLE_SERVICE_INFO,
  SCROBBLE_SERVICES,
  type ScrobbleService,
} from '@dockflow/plugin-keychain/functions/service-keys/scrobble-service';
import { fetchUpstream } from '../fetch-upstream';
import { getServiceKey } from '../keychain/get-service-key';
import { signAudioscrobblerParams } from './sign-audioscrobbler-params';

/**
 * Scrobble submission (music requirements): each recorded play goes
 * to every connected, enabled scrobble service with the account's
 * own Keychain credential — Last.fm/Libre.fm signed
 * track.scrobble, ListenBrainz submit-listens. A service that is not
 * connected, disabled, or missing its session key reports skipped
 * with the reason; a failed submission reports failed with the
 * service's message. Nothing here throws: history recording stands
 * regardless, and the result rides the recordPlay response.
 */
export interface ScrobbleResult {
  service: ScrobbleService;
  status: 'submitted' | 'skipped' | 'failed';
  message: string | null;
}

type FetchFn = typeof fetchUpstream;

async function submitOne(
  userId: string,
  service: ScrobbleService,
  listen: ScrobbleListen,
  fetchFn: FetchFn,
): Promise<ScrobbleResult> {
  const stored = await getServiceKey(userId, service);
  if (!stored) return { service, status: 'skipped', message: 'not connected' };
  let config: ScrobbleConfig;
  try {
    config = resolveScrobbleConfig(service, stored.config);
  } catch (error) {
    return {
      service,
      status: 'failed',
      message: error instanceof Error ? error.message : 'invalid scrobble config',
    };
  }
  if (!config.enabled) return { service, status: 'skipped', message: 'disabled' };
  const credential = decodeScrobbleCredential(stored.value);
  const info = SCROBBLE_SERVICE_INFO[service];
  const baseUrl = config.baseUrl || info.apiBaseUrl;
  try {
    if (info.kind === 'listenbrainz') {
      if (!credential.token) {
        return { service, status: 'skipped', message: 'no ListenBrainz token saved' };
      }
      const response = await fetchFn(`${baseUrl.replace(/\/+$/, '')}/1/submit-listens`, {
        method: 'POST',
        headers: [
          ['content-type', 'application/json'],
          ['authorization', `Token ${credential.token}`],
        ] as [string, string][],
        body: new TextEncoder().encode(JSON.stringify(buildListenBrainzPayload(listen))),
        maxBytes: 256 * 1024,
        timeoutMs: 10_000,
      });
      if (response.status >= 200 && response.status < 300) {
        return { service, status: 'submitted', message: null };
      }
      return {
        service,
        status: 'failed',
        message: `ListenBrainz answered ${response.status}: ${new TextDecoder().decode(response.body).slice(0, 200)}`,
      };
    }
    if (!credential.sharedSecret || !credential.sessionKey) {
      return {
        service,
        status: 'skipped',
        message: 'not authorised yet — connect it in Keychain → Service keys',
      };
    }
    const params = buildAudioscrobblerParams(listen, config.apiKey, credential.sessionKey);
    const signed = {
      ...params,
      api_sig: signAudioscrobblerParams(params, credential.sharedSecret),
      format: 'json',
    };
    const response = await fetchFn(baseUrl, {
      method: 'POST',
      headers: [['content-type', 'application/x-www-form-urlencoded']] as [string, string][],
      body: new TextEncoder().encode(new URLSearchParams(signed).toString()),
      maxBytes: 256 * 1024,
      timeoutMs: 10_000,
    });
    const text = new TextDecoder().decode(response.body);
    let parsed: { error?: number; message?: string } = {};
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch {
      // Non-JSON answer: fall through to the status check.
    }
    if (response.status >= 200 && response.status < 300 && !parsed.error) {
      return { service, status: 'submitted', message: null };
    }
    return {
      service,
      status: 'failed',
      message: parsed.message ?? `${service} answered ${response.status}: ${text.slice(0, 200)}`,
    };
  } catch (error) {
    return {
      service,
      status: 'failed',
      message: error instanceof Error ? error.message : 'scrobble request failed',
    };
  }
}

export async function submitScrobbles(
  userId: string,
  listen: ScrobbleListen,
  fetchFn: FetchFn = fetchUpstream,
): Promise<ScrobbleResult[]> {
  if (!listen.title.trim() || !listen.artist.trim()) {
    return SCROBBLE_SERVICES.map((service) => ({
      service,
      status: 'skipped' as const,
      message: 'track has no artist/title to scrobble',
    }));
  }
  return Promise.all(
    SCROBBLE_SERVICES.map((service) => submitOne(userId, service, listen, fetchFn)),
  );
}
