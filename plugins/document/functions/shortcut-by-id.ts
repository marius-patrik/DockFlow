import { BY_ID, type DocumentShortcut } from './keyboard-shortcuts';

export function shortcutById(id: string): DocumentShortcut | null {
  return BY_ID.get(id) ?? null;
}
