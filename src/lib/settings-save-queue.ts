import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';

/**
 * The one queue every server settings write sequences through
 * (Settings panel persist + shell account sync), plus the last known
 * server `updatedAt` used as the optimistic-concurrency precondition
 * (`baseUpdatedAt`). See docs/plans/async-ownership.md.
 */
export const settingsSaveQueue = createRevisionedSaveQueue();

let serverUpdatedAt: string | null = null;

export function noteSettingsServerUpdatedAt(updatedAt: string | null): void {
  if (updatedAt) serverUpdatedAt = updatedAt;
}

export function settingsServerUpdatedAt(): string | null {
  return serverUpdatedAt;
}
