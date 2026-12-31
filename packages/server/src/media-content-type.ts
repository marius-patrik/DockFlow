import path from 'node:path';
import { CONTENT_TYPES } from './blob-register-media';

/** Content type for a media path by extension; null when unknown. */
export function mediaContentType(filePath: string): string | null {
  return CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? null;
}
