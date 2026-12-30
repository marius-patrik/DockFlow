/**
 * Global search + notifications inbox (parity slice 9,
 * .agents/notes/requirements/github.md §11-12). Everything routes in-app; saved
 * searches and saved notifications persist in localStorage (GitHub's
 * API has no saved-search / saved-thread endpoint — thread done,
 * unsubscribe and repository watch levels are real API calls).
 */

/** Split into declaration parts under ./search-notifications/ so no single file is a god-file. */
export { GlobalSearch } from './search-notifications/global-search';
export { Notifications } from './search-notifications/notifications';
