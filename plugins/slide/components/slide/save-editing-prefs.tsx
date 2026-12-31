import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { PREFS_KEY, type SlideEditingPrefs } from './SlideEditingSection';

export function saveEditingPrefs(prefs: SlideEditingPrefs) {
  writeScopedMirror(PREFS_KEY, JSON.stringify(prefs));
}
