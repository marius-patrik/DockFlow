/**
 * sync-status shell element (docs/plans/setup-state.md): saved /
 * syncing / offline / conflict for account sync (layout + settings).
 * A pending settings conflict turns the element into a button opening
 * the diff/choice dialog: every disagreeing key with its local and
 * server values, Keep mine / Use server. The local copy stays in
 * effect until the user chooses; neither side is overwritten first.
 */
import { Cloud, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConflictChooser } from '@/components/panel-states/ConflictChooser';
import { Tip } from '@/components/Tip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { applySettings, saveLocalSettings } from '@/lib/settings';
import { noteSettingsServerUpdatedAt } from '@/lib/settings-save-queue';
import {
  clearPendingSyncConflict,
  usePendingSyncConflict,
} from '@/lib/sync-conflict/pending-sync-conflict';
import { summariseSettingValue } from '@/lib/sync-conflict/summarise-setting-value';
import { reportSyncSuccess, type SyncState, useSyncState } from '@/lib/sync-status';
import { useTRPCClient } from '@/lib/trpc';

const PRESENTATION: Record<SyncState, { labelKey: string; icon: typeof Cloud }> = {
  saved: { labelKey: 'dataLoss.syncSaved', icon: Cloud },
  syncing: { labelKey: 'dataLoss.syncSyncing', icon: CloudUpload },
  offline: { labelKey: 'dataLoss.syncOffline', icon: CloudOff },
  conflict: { labelKey: 'dataLoss.syncConflict', icon: TriangleAlert },
};

export function SyncStatusElement() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const syncState = useSyncState();
  const conflict = usePendingSyncConflict();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { labelKey, icon: Icon } = PRESENTATION[syncState];
  const label = conflict ? t('dataLoss.syncConflictChoose') : t(labelKey);

  const keepMine = async () => {
    if (!conflict || busy) return;
    setBusy(true);
    try {
      const result = await client.settings.save.mutate({
        data: conflict.local,
        baseUpdatedAt: conflict.serverUpdatedAt,
      });
      noteSettingsServerUpdatedAt(result.updatedAt);
      clearPendingSyncConflict();
      reportSyncSuccess();
    } catch {
      // A newer server copy landed meanwhile: the next save records a
      // fresh conflict with the new diff; close rather than retry blind.
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  const chooseServer = () => {
    if (!conflict || busy) return;
    applySettings(conflict.server);
    saveLocalSettings(conflict.server, conflict.serverUpdatedAt);
    noteSettingsServerUpdatedAt(conflict.serverUpdatedAt);
    clearPendingSyncConflict();
    reportSyncSuccess();
    setOpen(false);
  };

  const indicator = (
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
      <span className="sr-only">{label}</span>
    </span>
  );

  return (
    <>
      <Tip content={label}>
        {conflict ? (
          <Button
            variant="ghost"
            size="default"
            type="button"
            aria-label={label}
            onClick={() => setOpen(true)}
          >
            {indicator}
          </Button>
        ) : (
          indicator
        )}
      </Tip>
      <Dialog open={open && conflict !== null} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('dataLoss.syncConflictTitle')}</DialogTitle>
            <DialogDescription>{t('dataLoss.syncConflictBody')}</DialogDescription>
          </DialogHeader>
          <ConflictChooser
            title={t('dataLoss.syncConflictBody')}
            mineHeading={t('dataLoss.syncConflictMine')}
            theirsHeading={t('dataLoss.syncConflictServer')}
            mineSummary={(conflict?.entries ?? [])
              .map((entry) => `${entry.key}: ${summariseSettingValue(entry.local)}`)
              .join('\n')}
            theirsSummary={(conflict?.entries ?? [])
              .map((entry) => `${entry.key}: ${summariseSettingValue(entry.server)}`)
              .join('\n')}
            theirsAt={conflict?.serverUpdatedAt}
            allowKeepBoth={false}
            disabled={busy}
            onChoose={(choice) => {
              if (choice === 'mine') void keepMine();
              else chooseServer();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
