import { randomUUID } from 'node:crypto';

/**
 * UI-intent commands queued for a user's open Dockflow client
 * (.agents/notes/plans/mcp-app-api.md). The client polls mcp.pendingUiCommands,
 * executes through the same registries a click uses, and acks.
 */

export type UiCommandKind = 'open-panel' | 'run-command' | 'run-toolbar-action';

export interface UiCommand {
  id: string;
  kind: UiCommandKind;
  target: string;
  createdAt: number;
  ackedAt: number | null;
  result: string | null;
}

const MAX_PER_USER = 50;
const TTL_MS = 10 * 60 * 1000;

const queues = new Map<string, UiCommand[]>();

function liveQueue(userId: string): UiCommand[] {
  const now = Date.now();
  const queue = (queues.get(userId) ?? []).filter((c) => now - c.createdAt < TTL_MS);
  queues.set(userId, queue);
  return queue;
}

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

export function pendingUiCommands(userId: string): UiCommand[] {
  return liveQueue(userId).filter((c) => c.ackedAt === null);
}

export function listUiCommands(userId: string): UiCommand[] {
  return [...liveQueue(userId)];
}

export function ackUiCommand(userId: string, id: string, result: string): boolean {
  const command = liveQueue(userId).find((c) => c.id === id);
  if (!command || command.ackedAt !== null) return false;
  command.ackedAt = Date.now();
  command.result = result.slice(0, 500);
  return true;
}
