import type { HistoryState } from './selection-transform';

export const createHistory = (limit = 100): HistoryState => ({ past: [], future: [], limit });
