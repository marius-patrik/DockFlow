import { SAVE_FORMATS, type SaveFormat } from './lifecycle';

export function saveFilename(name: string, format: SaveFormat): string {
  const clean =
    (name || 'Untitled artwork').replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled artwork';
  const extension = SAVE_FORMATS.find((f) => f.id === format)?.extension ?? 'ai';
  return clean.toLowerCase().endsWith(`.${extension}`) ? clean : `${clean}.${extension}`;
}
