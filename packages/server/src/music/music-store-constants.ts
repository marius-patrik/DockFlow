import path from 'node:path';

export const OBJECTS_DIR = path.join(process.cwd(), 'data', 'music', 'objects');
export const STAGING_DIR = path.join(process.cwd(), 'data', 'music', 'staging');
export const ARTWORK_DIR = path.join(process.cwd(), 'data', 'music', 'artwork');
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.ogg',
  '.opus',
  '.wav',
  '.webm',
  '.aiff',
  '.aif',
  '.wma',
  '.ape',
  '.wv',
  '.tta',
  '.dsf',
  '.dff',
  '.mpc',
  '.m4b',
  '.oga',
  '.mka',
]);
