import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { SavedGitHubSearch } from '@dockflow/lib/github-search';
import { parseSavedSearches } from '@dockflow/lib/github-search';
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
