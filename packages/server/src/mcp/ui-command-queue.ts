export type UiCommandKind = 'open-panel' | 'run-command' | 'run-toolbar-action';

export interface UiCommand {
  id: string;
  kind: UiCommandKind;
  target: string;
  createdAt: number;
  ackedAt: number | null;
  result: string | null;
}

export const MAX_PER_USER = 50;

export const TTL_MS = 10 * 60 * 1000;

export const queues = new Map<string, UiCommand[]>();
