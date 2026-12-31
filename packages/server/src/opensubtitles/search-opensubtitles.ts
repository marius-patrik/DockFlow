import {
  normalizeLanguage,
  type ProviderCredentials,
  type ProviderSubtitleResult,
  rankProviderResults,
} from '@dockflow/client/lib/video-subtitles';
import { openSubtitlesJson } from './open-subtitles-json';
import { openSubtitlesRequest } from './open-subtitles-request';
import type { OpenSubtitlesFetch } from './provider-request';

export interface OpenSubtitlesSearchInput {
  query: string;
  /** OpenSubtitles movie hash of the media file, when known. */
  hash: string | null;
  languages: string[];
  preferSdh: boolean;
}

interface SearchAnswer {
  data?: Array<{
    attributes?: {
      language?: string;
      release?: string;
      download_count?: number;
      ratings?: number;
      hearing_impaired?: boolean;
      foreign_parts_only?: boolean;
      moviehash_match?: boolean;
      files?: Array<{ file_id?: number }>;
    };
  }>;
}

/**
 * Provider search by title and/or movie hash with the account's own
 * Keychain key, ranked by language preference, hash match, SDH
 * preference, rating and downloads. Fails closed with
 * `OpenSubtitlesNotConfiguredError` when no key is saved.
 */
export async function searchOpenSubtitles(
  credentials: ProviderCredentials,
  input: OpenSubtitlesSearchInput,
  fetchFn?: OpenSubtitlesFetch,
): Promise<ProviderSubtitleResult[]> {
  const params = new URLSearchParams({ order_by: 'download_count', order_direction: 'desc' });
  if (input.query.trim()) params.set('query', input.query.trim());
  if (input.hash) params.set('moviehash', input.hash);
  const languages = input.languages
    .map((language) => normalizeLanguage(language))
    .filter((language): language is string => Boolean(language));
  if (languages.length) params.set('languages', languages.join(','));
  const answer = openSubtitlesJson<SearchAnswer>(
    await openSubtitlesRequest(credentials, `/subtitles?${params.toString()}`, {}, fetchFn),
    'search',
  );
  const results: ProviderSubtitleResult[] = (answer.data ?? [])
    .map((entry) => {
      const attrs = entry.attributes ?? {};
      return {
        fileId: attrs.files?.[0]?.file_id ?? 0,
        language: attrs.language ?? null,
        release: attrs.release ?? '',
        downloads: attrs.download_count ?? 0,
        rating: attrs.ratings ?? 0,
        hearingImpaired: attrs.hearing_impaired === true,
        foreignPartsOnly: attrs.foreign_parts_only === true,
        hashMatch: attrs.moviehash_match === true,
      };
    })
    .filter((result) => result.fileId > 0);
  return rankProviderResults(results, languages, input.preferSdh).slice(0, 50);
}
