import path from 'node:path';
import { ARTWORK_DIR } from './music-store-constants';

export function artworkObjectPath(object: string): string | null {
  if (!/^[a-f0-9]{64}\.(jpg|png|webp|gif|avif)$/.test(object)) return null;
  return path.join(ARTWORK_DIR, object);
}
