import { notificationCategory } from '../notification-preferences/notification-category';
import type { SoundEvent } from './sound-preferences';

/** Toast type → sound event; `loading` is progress, never a cue. */
export function soundEventForType(type: string | undefined): SoundEvent | null {
  if (type === 'loading') return null;
  const category = notificationCategory(type);
  return category === 'info' ? 'message' : category;
}
