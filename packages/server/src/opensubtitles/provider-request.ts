import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { fetchUpstream, type UpstreamFetchResult } from '../fetch-upstream';

/**
 * The OpenSubtitles provider boundary for the Video subtitle path.
 * Every provider call goes through the shared `fetchUpstream`
 * (per-hop SSRF guard, streaming body cap, credential headers
 * stripped when a redirect leaves the origin), authenticated with
 * the account's own Keychain service key — decrypted server-side
 * only, never returned to the client, and with no `.env` fallback.
 * Tests inject a mocked fetch at this boundary; no real key is
 * needed to prove the wiring.
 */

export type OpenSubtitlesFetch = typeof fetchUpstream;

/** No API key saved for the account: fail closed, name the fix. */
export class OpenSubtitlesNotConfiguredError extends Error {
  constructor() {
    super(
      'Subtitle provider is not configured: add your own OpenSubtitles API key in Keychain → Service keys or Video → Subtitles (free key from opensubtitles.com). Local/auto-load subtitles work without it.',
    );
    this.name = 'OpenSubtitlesNotConfiguredError';
  }
}

/** API key saved, but download also needs the account login. */
export class OpenSubtitlesAccountRequiredError extends Error {
  constructor() {
    super(
      'Subtitle download needs your OpenSubtitles account: add username + password in Keychain → Service keys or Video → Subtitles.',
    );
    this.name = 'OpenSubtitlesAccountRequiredError';
  }
}

/** The provider answered, but not with a usable success. */
export class OpenSubtitlesProviderError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'OpenSubtitlesProviderError';
    this.status = status;
  }
}

const PROVIDER_BASE = 'https://api.opensubtitles.com/api/v1';
/** Search/login/download JSON answers are small; cap well above them. */
const MAX_PROVIDER_JSON_BYTES = 4 * 1024 * 1024;

export interface OpenSubtitlesRequestInit {
  method?: string;
  headers?: [string, string][];
  body?: string;
  maxBytes?: number;
}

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

/**
 * Parse a provider JSON answer, failing closed with the provider
 * status named when the answer is not a success or not JSON.
 * `action` names the step for the honest error message.
 */
export function openSubtitlesJson<T>(result: UpstreamFetchResult, action: string): T {
  if (result.status < 200 || result.status >= 300)
    throw new OpenSubtitlesProviderError(
      result.status === 429
        ? `Subtitle provider ${action} was rate-limited (429): the saved key is neither proven nor rejected — try again shortly.`
        : result.status === 401 || result.status === 403
          ? `Subtitle provider ${action} was rejected (${result.status}): check the saved API key and account in Keychain → Service keys.`
          : result.status === 406
            ? `Subtitle provider ${action} was refused (406): the account's daily download quota may be exhausted.`
            : `Subtitle provider ${action} failed (${result.status}).`,
      result.status,
    );
  try {
    return JSON.parse(new TextDecoder().decode(result.body)) as T;
  } catch {
    throw new OpenSubtitlesProviderError(
      `Subtitle provider ${action} returned an unreadable answer.`,
      result.status,
    );
  }
}
