import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { fetchUpstream, type UpstreamFetchResult } from '../fetch-upstream';
import { openSubtitlesRequest } from './open-subtitles-request';
import type { OpenSubtitlesFetch } from './provider-request';

export interface OpenSubtitlesTestResult {
  ok: boolean;
  /** Search works with the API key alone; true only once proven live. */
  searchReady: boolean;
  /** Download additionally needs the account login. */
  downloadReady: boolean;
  message: string;
}

function notReady(message: string): OpenSubtitlesTestResult {
  return { ok: false, searchReady: false, downloadReady: false, message };
}

/** Parse a 2xx provider answer; anything unreadable proves nothing. */
function parseAnswer(result: UpstreamFetchResult): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(result.body));
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch (error) {
    ignoreCaughtError(
      'parse answer in test opensubtitles connection',
      error,
      'an unreadable provider answer is reported as not proven',
    );
    return null;
  }
}

/** Named failure for a non-2xx check; 429/5xx never reject the key. */
function failureMessage(kind: 'login' | 'apiKey', status: number): string {
  if (status === 429)
    return kind === 'login'
      ? 'OpenSubtitles rate-limited the login check (429): the saved key is neither proven nor rejected — try again shortly.'
      : 'OpenSubtitles rate-limited the API key check (429): the saved key is neither proven nor rejected — try again shortly.';
  if (status === 401 || status === 403)
    return kind === 'login'
      ? `OpenSubtitles login failed (${status}): check the API key, username and password.`
      : `OpenSubtitles rejected the API key check (${status}): check the saved API key.`;
  return kind === 'login'
    ? `OpenSubtitles login check failed with a provider error (${status}): the saved key is not proven yet — try again shortly.`
    : `OpenSubtitles API key check failed with a provider error (${status}): the saved key is not proven yet — try again shortly.`;
}

/**
 * Live-check the saved OpenSubtitles credentials without returning
 * any secret: account login when username + password are saved
 * (proves key and account), otherwise a search request (proves the
 * key). Only the outcome and HTTP status are reported.
 *
 * The check runs through the same provider boundary as search and
 * download (`openSubtitlesRequest` over the shared upstream fetch:
 * per-hop SSRF guard, body cap, `Api-Key` stripped when a redirect
 * leaves the provider origin) — never a raw fetch that would carry
 * the account's key wherever a redirect points.
 *
 * Readiness is fail-closed: `searchReady`/`downloadReady` are true
 * only after a successful live response carrying the usable payload
 * (a session token for login, a `data` array for search) — a bare
 * 200 with an empty or unreadable body proves nothing. A rate-limit
 * (429) or provider error neither proves nor rejects the key, so it
 * reports not-ready with a retry message instead of claiming search
 * works; 401/403 is a named rejection of the saved values. Tests
 * inject the upstream fetch; proving this against the live provider
 * still needs a real per-user key.
 */
export async function testOpenSubtitlesConnection(
  credentials: ProviderCredentials,
  fetchFn: OpenSubtitlesFetch = fetchUpstream,
): Promise<OpenSubtitlesTestResult> {
  const { password } = credentials;
  const username = credentials.username?.trim() ? credentials.username.trim() : null;
  if (!credentials.apiKey?.trim()) {
    return notReady('No OpenSubtitles API key saved for this account yet.');
  }
  try {
    if (username && password) {
      const login = await openSubtitlesRequest(
        credentials,
        '/login',
        { method: 'POST', body: JSON.stringify({ username, password }) },
        fetchFn,
      );
      if (login.status >= 200 && login.status < 300) {
        const token = parseAnswer(login)?.token;
        if (typeof token === 'string' && token.trim()) {
          return {
            ok: true,
            searchReady: true,
            downloadReady: true,
            message: 'OpenSubtitles login succeeded: search and download are ready.',
          };
        }
        return notReady(
          'OpenSubtitles login check returned no session token: search and download are not proven yet — try again shortly.',
        );
      }
      return notReady(failureMessage('login', login.status));
    }
    const search = await openSubtitlesRequest(
      credentials,
      '/subtitles?query=dockflow',
      {},
      fetchFn,
    );
    if (search.status >= 200 && search.status < 300) {
      if (!Array.isArray(parseAnswer(search)?.data)) {
        return notReady(
          'OpenSubtitles API key check returned no usable search answer: search is not proven yet — try again shortly.',
        );
      }
      return {
        ok: true,
        searchReady: true,
        downloadReady: false,
        message:
          username && !password
            ? 'OpenSubtitles API key accepted: search is ready. Add the account password for downloads.'
            : !username && password
              ? 'OpenSubtitles API key accepted: search is ready. Add the account username for downloads.'
              : 'OpenSubtitles API key accepted: search is ready. Add username and password for downloads.',
      };
    }
    return notReady(failureMessage('apiKey', search.status));
  } catch (error) {
    ignoreCaughtError(
      'test open subtitles connection in test opensubtitles connection',
      error,
      'connection failure is returned as the test result',
    );
    return notReady('Could not reach OpenSubtitles to test the saved key.');
  }
}
