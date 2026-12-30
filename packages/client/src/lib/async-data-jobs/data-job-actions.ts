import type { DataJobMode } from './resolve-data-job-mode';

/** The two run-mode actions a data-job surface renders for a mode. */
export function dataJobActions(mode: DataJobMode): { immediate: boolean; background: boolean } {
  return {
    immediate: mode !== 'background',
    background: mode !== 'immediate',
  };
}
