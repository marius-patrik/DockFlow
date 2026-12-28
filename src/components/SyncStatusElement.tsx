/**
 * sync-status shell element (docs/plans/setup-state.md): saved /
 * syncing / offline / conflict for account sync (layout + settings).
 */
import { Cloud, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { type SyncState, useSyncState } from '@/lib/sync-status';

const PRESENTATION: Record<SyncState, { labelKey: string; icon: typeof Cloud }> = {
  saved: { labelKey: 'dataLoss.syncSaved', icon: Cloud },
  syncing: { labelKey: 'dataLoss.syncSyncing', icon: CloudUpload },
  offline: { labelKey: 'dataLoss.syncOffline', icon: CloudOff },
  conflict: { labelKey: 'dataLoss.syncConflict', icon: TriangleAlert },
};

export function SyncStatusElement() {
  const { t } = useTranslation();
  const syncState = useSyncState();
  const { labelKey, icon: Icon } = PRESENTATION[syncState];
  const label = t(labelKey);
  return (
    <Tip content={label}>
      <span
        className={`flex h-7 items-center px-1.5 ${
          syncState === 'conflict'
            ? 'text-warning'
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
