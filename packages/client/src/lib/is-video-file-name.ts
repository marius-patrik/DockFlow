import { VIDEO_FILE_EXTENSIONS } from './video-open';

export function isVideoFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return VIDEO_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
