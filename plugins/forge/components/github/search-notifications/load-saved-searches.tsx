import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { parseSavedSearches } from '@/lib/parse-saved-searches';
import type { SavedGitHubSearch } from '../../../functions/github-search';
import { SAVED_SEARCHES_KEY } from './search-notifications-types';

export function loadSavedSearches(): SavedGitHubSearch[] {
  try {
    return parseSavedSearches(readScopedMirror(SAVED_SEARCHES_KEY));
  } catch (error) {
    ignoreCaughtError(
      'read saved GitHub searches',
      error,
      'an unreadable saved-search list reads as empty',
    );
    return [];
  }
}
