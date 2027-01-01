import { noteSettingsServerVersion } from '@dockflow/lib/settings-save-queue';
/**
 * sync-status shell element (.agents/requirements/setup-state.md): saved /
 * syncing / offline / conflict for account sync (layout + settings).
 * A pending settings conflict turns the element into a button opening
 * the diff/choice dialog: every disagreeing key with its local and
 * server values, Keep mine / Use server. The local copy stays in
 * effect until the user chooses; neither side is overwritten first.
 */
import { Cloud, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { applySettings } from '@/lib/apply-settings';
import { loadLayout } from '@/lib/layout';
import { reportSyncSuccess } from '@/lib/report-sync-success';
import { saveLocalSettings } from '@/lib/settings';
import { noteSettingsServerUpdatedAt } from '@/lib/settings-save-queue';
import { clearPendingSyncConflict } from '@/lib/sync-conflict/clear-pending-sync-conflict';
import { summariseSettingValue } from '@/lib/sync-conflict/summarise-setting-value';
import { usePendingSyncConflict } from '@/lib/sync-conflict/use-pending-sync-conflict';
import type { SyncState } from '@/lib/sync-status';
import { useTRPCClient } from '@/lib/trpc';
import { useSyncState } from '@/lib/use-sync-state';
import { type LayoutBlob, useAppStore } from '@/store/app-store';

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
      if (conflict.kind === 'layout') {
        const result = await client.layouts.save.mutate({
          data: conflict.local,
          baseUpdatedAt: conflict.serverUpdatedAt,
          baseVersion: conflict.serverVersion ?? undefined,
        });
        // A newer server copy landed meanwhile: the merge-conflict
        // payload is not a save, so keep the choice pending (the
        // next layout save records the fresh diff) instead of
        // reporting success over an unsaved local copy.
        if (result.conflict) throw new Error('Layout changed again during conflict choice');
      } else {
        const result = await client.settings.save.mutate({
          data: conflict.local,
          baseUpdatedAt: conflict.serverUpdatedAt,
          baseVersion: conflict.serverVersion ?? undefined,
        });
        // Same as layout above: a conflict-as-data answer is not a
        // save, so keep the choice pending instead of reporting
        // success over an unsaved local copy.
        if (result.conflict) throw new Error('Settings changed again during conflict choice');
        noteSettingsServerUpdatedAt(result.updatedAt);
        noteSettingsServerVersion(result.version);
      }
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
    if (conflict.kind === 'layout') {
      if (loadLayout(conflict.server)) {
        useAppStore
          .getState()
          .setLayoutBlob(conflict.server as unknown as LayoutBlob, conflict.serverUpdatedAt);
      }
    } else {
      applySettings(conflict.server);
      saveLocalSettings(conflict.server, conflict.serverUpdatedAt);
      noteSettingsServerUpdatedAt(conflict.serverUpdatedAt);
      noteSettingsServerVersion(conflict.serverVersion);
    }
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
            <DialogTitle>
              {t(
                conflict?.kind === 'layout'
                  ? 'dataLoss.layoutConflictTitle'
                  : 'dataLoss.syncConflictTitle',
              )}
            </DialogTitle>
            <DialogDescription>
              {t(
                conflict?.kind === 'layout'
                  ? 'dataLoss.layoutConflictBody'
                  : 'dataLoss.syncConflictBody',
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-muted-foreground">
                  <th className="py-1 pe-2 font-medium">{t('dataLoss.syncConflictSetting')}</th>
                  <th className="py-1 pe-2 font-medium">{t('dataLoss.syncConflictMine')}</th>
                  <th className="py-1 font-medium">{t('dataLoss.syncConflictServer')}</th>
                </tr>
              </thead>
              <tbody>
                {(conflict?.entries ?? []).map((entry) => (
                  <tr key={entry.key} className="border-t">
                    <td className="py-1 pe-2 font-mono text-xs">{entry.key}</td>
                    <td className="py-1 pe-2">{summariseSettingValue(entry.local)}</td>
                    <td className="py-1">{summariseSettingValue(entry.server)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={chooseServer}>
              {t('dataLoss.syncConflictUseServer')}
            </Button>
            <Button disabled={busy} onClick={() => void keepMine()}>
              {t('dataLoss.syncConflictKeepMine')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
