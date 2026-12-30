import type { UiCommand } from './ui-command-queue';
import { liveQueue } from './ui-command-queue-live-queue';

export function pendingUiCommands(userId: string): UiCommand[] {
  return liveQueue(userId).filter((c) => c.ackedAt === null);
}
