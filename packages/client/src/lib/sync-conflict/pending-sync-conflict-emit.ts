import { listeners } from './pending-sync-conflict';

export function emit(): void {
  for (const listener of listeners) listener();
}
