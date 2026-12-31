import path from 'node:path';
import { AUDIO_FILE_EXTENSIONS } from '@dockflow/client/lib/music-formats';

export const OBJECTS_DIR = path.join(process.cwd(), 'data', 'music', 'objects');
export const STAGING_DIR = path.join(process.cwd(), 'data', 'music', 'staging');
export const ARTWORK_DIR = path.join(process.cwd(), 'data', 'music', 'artwork');
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
// Derived from the audio format catalogue (#1730), dotted for extname().
export const AUDIO_EXTENSIONS = new Set(AUDIO_FILE_EXTENSIONS.map((ext) => `.${ext}`));
