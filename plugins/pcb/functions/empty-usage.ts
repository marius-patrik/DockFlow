import type { UsageState } from './library-manager';

export const emptyUsage = (): UsageState => ({ favourites: [], recent: [] });
