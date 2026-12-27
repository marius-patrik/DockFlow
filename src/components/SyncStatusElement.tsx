/**
 * sync-status shell element (docs/plans/setup-state.md): saved /
 * syncing / offline / conflict for account sync (layout + settings).
 */
import { Cloud, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { type SyncState, useSyncState } from '@/lib/sync-status';

const PRESENTATION: Record<SyncState, { label: string; icon: typeof Cloud }> = {
  saved: { label: 'All changes saved to your account', icon: Cloud },
  syncing: { label: 'Syncing to your account…', icon: CloudUpload },
  offline: { label: 'Offline — changes are saved locally and retry on reconnect', icon: CloudOff },
  conflict: {
    label: 'Sync conflict — a newer copy exists on the server; local copy kept',
    icon: TriangleAlert,
  },
};

export function SyncStatusElement() {
  const syncState = useSyncState();
  const { label, icon: Icon } = PRESENTATION[syncState];
  return (
    <Tip content={label}>
      <span
        className={`flex h-7 items-center px-1.5 ${
          syncState === 'conflict'
            ? 'text-amber-500'
            : syncState === 'offline'
              ? 'text-muted-foreground'
              : ''
        }`}
        role="status"
        aria-label={label}
      >
        <Icon className={`size-4 ${syncState === 'syncing' ? 'animate-pulse' : ''}`} />
      </span>
    </Tip>
  );
}
