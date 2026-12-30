import type { UpstreamFetchResult } from '../fetch-upstream';
import { OpenSubtitlesProviderError } from './provider-request';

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
