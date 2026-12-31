import { randomUUID } from 'node:crypto';
import { MAX_PER_USER, type UiCommand, type UiCommandKind } from './ui-command-queue';
import { liveQueue } from './ui-command-queue-live-queue';

export function enqueueUiCommand(userId: string, kind: UiCommandKind, target: string): UiCommand {
  const queue = liveQueue(userId);
  const command: UiCommand = {
    id: randomUUID(),
    kind,
    target,
    createdAt: Date.now(),
    ackedAt: null,
    result: null,
  };
  queue.push(command);
  while (queue.length > MAX_PER_USER) queue.shift();
  return command;
}
