/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (settings-search/query-tokens, which owns the EXTRA_FOLDS table).
 * Import from '@dockflow/lib/settings-search/query-tokens' in new code. */
export { normalizeSettingSearchText } from '@dockflow/lib/settings-search/query-tokens';
