import { liveQueue } from './ui-command-queue-live-queue';

export function ackUiCommand(userId: string, id: string, result: string): boolean {
  const command = liveQueue(userId).find((c) => c.id === id);
  if (!command || command.ackedAt !== null) return false;
  command.ackedAt = Date.now();
  command.result = result.slice(0, 500);
  return true;
}
