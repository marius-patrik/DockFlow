import { clampStartSec } from '@dockflow/lib/clamp-start-sec';

/** Format seconds as m:ss (or h:mm:ss past an hour). */
export function formatTimestamp(totalSec: number): string {
  const sec = clampStartSec(totalSec);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes);
  return `${hours > 0 ? `${hours}:` : ''}${mm}:${String(seconds).padStart(2, '0')}`;
}
