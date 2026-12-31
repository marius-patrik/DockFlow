import type { LayoutBlob } from '@/store/app-store';

/** Set by the app shell: pushes the layout blob to the account (Postgres). */
export let syncHandler: ((blob: LayoutBlob) => void) | null = null;

export function setLayoutSyncHandler(handler: ((blob: LayoutBlob) => void) | null) {
  syncHandler = handler;
}
