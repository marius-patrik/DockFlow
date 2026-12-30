import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface OpenSubtitlesTestResult {
  ok: boolean;
  /** Search works with the API key alone; true only once proven live. */
  searchReady: boolean;
  /** Download additionally needs the account login. */
  downloadReady: boolean;
  message: string;
}

/**
 * Live-check the saved OpenSubtitles credentials without returning
 * any secret: account login when username + password are saved
 * (proves key and account), otherwise a search request (proves the
 * key). Only the outcome and HTTP status are reported.
 *
 * Readiness is fail-closed: `searchReady`/`downloadReady` are true
 * only after a successful live response. A rate-limit (429) or
 * provider error neither proves nor rejects the key, so it reports
 * not-ready with a retry message instead of claiming search works;
 * 401/403 is a named rejection of the saved values.
 */
export async function testOpenSubtitlesConnection(
  credentials: ProviderCredentials,
  fetchFn: typeof fetch = fetch,
): Promise<OpenSubtitlesTestResult> {
  const { apiKey, username, password } = credentials;
  if (!apiKey?.trim()) {
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: 'No OpenSubtitles API key saved for this account yet.',
    };
  }
  const headers = {
    'Api-Key': apiKey,
    'Content-Type': 'application/json',
    'User-Agent': 'Dockflow v1.0',
  };
  try {
    if (username && password) {
      const login = await fetchFn('https://api.opensubtitles.com/api/v1/login', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username, password }),
        signal: AbortSignal.timeout(20_000),
      });
      if (login.ok) {
        return {
          ok: true,
          searchReady: true,
          downloadReady: true,
          message: 'OpenSubtitles login succeeded: search and download are ready.',
        };
      }
      return {
        ok: false,
        searchReady: false,
        downloadReady: false,
        message:
          login.status === 429
            ? 'OpenSubtitles rate-limited the login check (429): the saved key is neither proven nor rejected — try again shortly.'
            : login.status === 401 || login.status === 403
              ? `OpenSubtitles login failed (${login.status}): check the API key, username and password.`
              : `OpenSubtitles login check failed with a provider error (${login.status}): the saved key is not proven yet — try again shortly.`,
      };
    }
    const search = await fetchFn('https://api.opensubtitles.com/api/v1/subtitles?query=dockflow', {
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (search.ok) {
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
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message:
        search.status === 429
          ? 'OpenSubtitles rate-limited the API key check (429): the saved key is neither proven nor rejected — try again shortly.'
          : search.status === 401 || search.status === 403
            ? `OpenSubtitles rejected the API key check (${search.status}): check the saved API key.`
            : `OpenSubtitles API key check failed with a provider error (${search.status}): the saved key is not proven yet — try again shortly.`,
    };
  } catch (error) {
    ignoreCaughtError(
      'test open subtitles connection in test opensubtitles connection',
      error,
      'connection failure is returned as the test result',
    );
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: 'Could not reach OpenSubtitles to test the saved key.',
    };
  }
}
