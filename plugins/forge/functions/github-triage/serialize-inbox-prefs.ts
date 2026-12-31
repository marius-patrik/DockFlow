import type { InboxPrefs } from './triage-types';

/** Serialize notifications-inbox prefs for localStorage. */
export function serializeInboxPrefs(prefs: InboxPrefs): string {
  return JSON.stringify(prefs);
}
