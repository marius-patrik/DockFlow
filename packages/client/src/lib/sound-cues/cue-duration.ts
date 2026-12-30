import { cueForCategory } from './cue-for-category';
import type { SoundEvent } from './sound-preferences';

/** Total cue length in seconds, for tests and the renderer. */
export function cueDuration(event: SoundEvent): number {
  return Math.max(...cueForCategory(event).map((note) => note.start + note.duration));
}
