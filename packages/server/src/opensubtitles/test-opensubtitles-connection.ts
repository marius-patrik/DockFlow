import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';

export interface OpenSubtitlesTestResult {
  ok: boolean;
  /** Search works with the API key alone. */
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
 */
export async function testOpenSubtitlesConnection(
  credentials: ProviderCredentials,
  fetchFn: typeof fetch = fetch,
): Promise<OpenSubtitlesTestResult> {
  const { apiKey, username, password } = credentials;
  if (!apiKey) {
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: 'No OpenSubtitles API key saved for this account or on the server.',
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
        searchReady: login.status !== 401 && login.status !== 403,
        downloadReady: false,
        message: `OpenSubtitles login failed (${login.status}): check the API key, username and password.`,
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
          'OpenSubtitles API key accepted: search is ready. Add username and password for downloads.',
      };
    }
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: `OpenSubtitles rejected the API key check (${search.status}).`,
    };
  } catch {
    return {
      ok: false,
      searchReady: false,
      downloadReady: false,
      message: 'Could not reach OpenSubtitles to test the saved key.',
    };
  }
}
