import { SCROBBLE_SERVICE_INFO, type ScrobbleService } from './scrobble-service';

/**
 * Non-secret scrobble config stored beside the encrypted credential:
 * the account username, the API key (audioscrobbler; public client
 * id, the shared secret stays in the encrypted value), an optional
 * instance base URL, and whether this service receives scrobbles.
 */
export interface ScrobbleConfig {
  username: string;
  apiKey: string;
  baseUrl: string;
  enabled: boolean;
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export function resolveScrobbleConfig(service: ScrobbleService, config: unknown): ScrobbleConfig {
  const record = (config ?? {}) as Record<string, unknown>;
  const username = typeof record.username === 'string' ? record.username.trim() : '';
  const apiKey = typeof record.apiKey === 'string' ? record.apiKey.trim() : '';
  if (SCROBBLE_SERVICE_INFO[service].kind === 'audioscrobbler' && !apiKey) {
    throw new Error(
      'This scrobble service needs its API key (from the service’s API account page).',
    );
  }
  if (apiKey && /\s/.test(apiKey)) throw new Error('API keys contain no spaces — check the paste.');
  const customUrl = typeof record.baseUrl === 'string' ? record.baseUrl.trim() : '';
  const rawUrl = customUrl || SCROBBLE_SERVICE_INFO[service].apiBaseUrl;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`Scrobble base URL is not a valid URL: ${rawUrl}`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopbackHost(url.hostname))) {
    throw new Error('Scrobble base URL must be https (http only for a local instance).');
  }
  if (url.username || url.password) {
    throw new Error('Scrobble base URL must not embed credentials.');
  }
  return {
    username: username.slice(0, 200),
    apiKey: apiKey.slice(0, 512),
    baseUrl: customUrl ? rawUrl : '',
    enabled: record.enabled !== false,
  };
}
