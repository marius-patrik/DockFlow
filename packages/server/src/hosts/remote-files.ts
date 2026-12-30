import type { SearchMatchResult } from '@dockflow/client/lib/workspace-search/search-options';

export const IGNORED = new Set(['node_modules', '.git', '.postgres-data', 'dist']);

export const MAX_READ = 1024 * 1024;

export type RemoteSearchResult = SearchMatchResult;
