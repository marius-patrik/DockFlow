import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

export const CONTENT_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/mp4',
};

export interface MediaRegistrationResult {
  scanned: number;
  registered: number;
  missing: number;
  byKind: Record<'music' | 'video', { scanned: number; registered: number; missing: number }>;
}
