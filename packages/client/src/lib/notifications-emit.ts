import { listeners } from './notifications';

export function emit() {
  for (const listener of listeners) listener();
}
