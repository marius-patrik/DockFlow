import type { ProviderCredentials } from '@dockflow/client/lib/video-subtitles';
import { fetchUpstream } from '../fetch-upstream';
import { openSubtitlesJson } from './open-subtitles-json';
import { openSubtitlesRequest } from './open-subtitles-request';
import {
  OpenSubtitlesAccountRequiredError,
  type OpenSubtitlesFetch,
  OpenSubtitlesNotConfiguredError,
  OpenSubtitlesProviderError,
} from './provider-request';

/** Downloaded subtitle files are capped before buffering. */
const MAX_DOWNLOADED_SUBTITLE_BYTES = 8 * 1024 * 1024;

export interface DownloadedSubtitle {
  bytes: Uint8Array;
  fileName: string | null;
}

/**
 * Provider download with the account's own Keychain key + account
 * login: log in for a session token, ask for the file's download
 * link, then fetch the file itself through the shared upstream
 * fetch (SSRF-guarded per hop, capped). The signed file link is
 * fetched without the API key or session token — those credentials
 * belong to the provider API origin only. Every missing piece
 * fails closed with its own named error.
 */
export async function downloadOpenSubtitles(
  credentials: ProviderCredentials,
  fileId: number,
  fetchFn: OpenSubtitlesFetch = fetchUpstream,
): Promise<DownloadedSubtitle> {
  if (!credentials.apiKey?.trim()) throw new OpenSubtitlesNotConfiguredError();
  const { username, password } = credentials;
  if (!username || !password) throw new OpenSubtitlesAccountRequiredError();
  const login = openSubtitlesJson<{ token?: string }>(
    await openSubtitlesRequest(
      credentials,
      '/login',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      fetchFn,
    ),
    'login',
  );
  if (!login.token?.trim())
    throw new OpenSubtitlesProviderError(
      'Subtitle provider login returned no session token; download stopped.',
      200,
    );
  const download = openSubtitlesJson<{ link?: string; file_name?: string }>(
    await openSubtitlesRequest(
      credentials,
      '/download',
      {
        method: 'POST',
        headers: [['Authorization', `Bearer ${login.token}`]],
        body: JSON.stringify({ file_id: fileId }),
      },
      fetchFn,
    ),
    'download',
  );
  if (!download.link || !/^https:\/\//.test(download.link))
    throw new OpenSubtitlesProviderError('Provider returned no download link.', 200);
  const file = await fetchFn(download.link, {
    maxBytes: MAX_DOWNLOADED_SUBTITLE_BYTES,
    timeoutMs: 30_000,
  });
  if (file.status < 200 || file.status >= 300)
    throw new OpenSubtitlesProviderError(
      `Subtitle file fetch failed (${file.status}).`,
      file.status,
    );
  return { bytes: file.body, fileName: download.file_name ?? null };
}
