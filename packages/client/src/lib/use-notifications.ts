import { useSyncExternalStore } from 'react';
import { getNotifications } from './get-notifications';
import { listeners, type NotificationRecord } from './notifications';

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNotifications(): NotificationRecord[] {
  return useSyncExternalStore(subscribe, getNotifications, getNotifications);
}
