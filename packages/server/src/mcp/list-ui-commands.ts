import type { UiCommand } from './ui-command-queue';
import { liveQueue } from './ui-command-queue-live-queue';

export function listUiCommands(userId: string): UiCommand[] {
  return [...liveQueue(userId)];
}
