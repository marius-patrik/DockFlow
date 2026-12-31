import { listeners } from './toolbar-focus';

export function subscribeToolbarFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
