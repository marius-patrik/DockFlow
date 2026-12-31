import { saveLayout } from './save-layout';
import { applying } from './set-applying';
import { persistTimer, setPersistTimer } from './set-persist-timer';
import { syncStore } from './sync-store';

export function schedulePersist() {
  if (applying) return;
  if (persistTimer) clearTimeout(persistTimer);
  setPersistTimer(
    setTimeout(() => {
      syncStore();
      saveLayout();
    }, 500),
  );
}
