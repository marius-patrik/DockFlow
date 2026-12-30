import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { fetchUpstream, type UpstreamFetchResult } from '../fetch-upstream';
import {
  MAX_PROVIDER_JSON_BYTES,
  type OpenSubtitlesFetch,
  OpenSubtitlesNotConfiguredError,
  type OpenSubtitlesRequestInit,
  PROVIDER_BASE,
} from './provider-request';

/**
 * One authenticated provider request. Throws
 * `OpenSubtitlesNotConfiguredError` before any network call when
 * the account has no saved key.
 */
export async function openSubtitlesRequest(
  credentials: ProviderCredentials,
  pathname: string,
  init: OpenSubtitlesRequestInit = {},
  fetchFn: OpenSubtitlesFetch = fetchUpstream,
): Promise<UpstreamFetchResult> {
  const apiKey = credentials.apiKey?.trim();
  if (!apiKey) throw new OpenSubtitlesNotConfiguredError();
  return fetchFn(`${PROVIDER_BASE}${pathname}`, {
    method: init.method ?? 'GET',
    headers: [
      ['Api-Key', apiKey],
      ['Content-Type', 'application/json'],
      ['User-Agent', 'Dockflow v1.0'],
      ...(init.headers ?? []),
    ],
    body: init.body === undefined ? null : new TextEncoder().encode(init.body),
    maxBytes: init.maxBytes ?? MAX_PROVIDER_JSON_BYTES,
    timeoutMs: 20_000,
  });
}
