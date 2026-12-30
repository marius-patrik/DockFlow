import type { ListStyle } from './lists';

export function removeListStyle(styles: ListStyle[], id: string): ListStyle[] {
  return styles.filter((s) => s.id !== id || s.builtin);
}
