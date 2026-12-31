import { SUBTITLE_EXTENSIONS } from './part-01';

export function isSubtitleFileName(name: string): boolean {
  return SUBTITLE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));
}
