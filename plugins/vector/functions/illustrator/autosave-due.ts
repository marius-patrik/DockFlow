import type { AutosaveSettings, DocumentSession } from './lifecycle';
import { clamp } from './lifecycle-clamp';

export function autosaveDue(
  settings: AutosaveSettings,
  session: DocumentSession,
  lastSavedAt: number,
  now = Date.now(),
): boolean {
  if (!settings.enabled || !session.dirty || session.readOnly) return false;
  return now - lastSavedAt >= clamp(settings.intervalSeconds, 10, 3600) * 1000;
}
