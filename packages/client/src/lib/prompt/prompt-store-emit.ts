import { listeners } from './prompt-store';

export function emit(): void {
  for (const listener of listeners) listener();
}
