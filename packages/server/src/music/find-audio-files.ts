import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { AUDIO_EXTENSIONS } from './music-store-constants';

export async function findAudioFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'find audio files',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findAudioFiles(full)));
    else if (AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(full);
  }
  return found;
}
