import { resolveUpdateChannel } from '@dockflow/lib/workbench-options/resolve-settings-batch4';
import { captureMigrationSnapshot } from '@dockflow/plugin-remote/functions/native-update/capture-migration-snapshot';
import { checkNativeUpdate } from '@dockflow/plugin-remote/functions/native-update/check-native-update';
import { clearUpdateRollback } from '@dockflow/plugin-remote/functions/native-update/clear-update-rollback';
import { formatNativeUpdateNotes } from '@dockflow/plugin-remote/functions/native-update/format-native-update-notes';
import { installSeed } from '@dockflow/plugin-remote/functions/native-update/install-seed';
import { markRollbackOffered } from '@dockflow/plugin-remote/functions/native-update/mark-rollback-offered';
import { nativeUpdateErrorText } from '@dockflow/plugin-remote/functions/native-update/native-update-error-text';
import { parseRolloutDirectives } from '@dockflow/plugin-remote/functions/native-update/parse-rollout-directives';
import { readUpdateRollback } from '@dockflow/plugin-remote/functions/native-update/read-update-rollback';
import { recordUpdateRollback } from '@dockflow/plugin-remote/functions/native-update/record-update-rollback';
import { restoreMigrationSnapshot } from '@dockflow/plugin-remote/functions/native-update/restore-migration-snapshot';
import { rollbackOffer } from '@dockflow/plugin-remote/functions/native-update/rollback-offer';
import { rolloutVerdict } from '@dockflow/plugin-remote/functions/native-update/rollout-verdict';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';

import { APP_VERSION } from '@/lib/help/app-version';
import { useSetting } from '@/lib/settings';
/**
 * Signed auto-update offer (TODO 111): native shell checks the
 * updater manifest once per launch; an available update is a toast
 * with an Install action, then a Restart action once installed.
 * Web shell renders nothing and never checks — the server already
 * serves the current client. `update.channel` gates the check:
 * `none` never checks, stable/insider check once per channel value
 * (switching from none to a channel in-session checks then). A failed
 * check or install surfaces the updater's exact error text in a toast
 * — never swallowed, never generic-only (#1770/#1905: a silent 404 /
 * version mismatch shipped unnoticed); next launch retries.
 * Installing records the version being left; launches after the
 * restart offer a bounded rollback route to that exact previous
 * signed release (row 69).
 */
export function NativeUpdateCheck() {
  const { t } = useTranslation();
  const channel = resolveUpdateChannel(useSetting('update.channel'));
  const checkedChannel = useRef<string | null>(null);
  const rollbackOffered = useRef(false);

  // Rollback offer (row 69): once per launch, only when a recorded
  // update really landed and the bounded window is still open.
  useEffect(() => {
    if (rollbackOffered.current) return;
    rollbackOffered.current = true;
    const record = readUpdateRollback();
    const offer = rollbackOffer(record, APP_VERSION);
    if (!record || !offer) return;
    markRollbackOffered(record);
    toast.add({
      title: t('nativeUpdate.rollbackTitle', { version: offer.toVersion }),
      description: t('nativeUpdate.rollbackBody', { previous: offer.fromVersion }),
      actionProps: {
        children: t('nativeUpdate.rollbackAction', { previous: offer.fromVersion }),
        onClick: () => {
          clearUpdateRollback();
          window.open(offer.releaseUrl, '_blank', 'noopener');
        },
      },
    });
  }, [t]);

  useEffect(() => {
    if (checkedChannel.current === channel) return;
    checkedChannel.current = channel;
    void (async () => {
      const update = await checkNativeUpdate(undefined, undefined, channel).catch((error) => {
        toast.add({
          title: t('nativeUpdate.checkFailed'),
          description: nativeUpdateErrorText(error),
          type: 'error',
        });
        return null;
      });
      if (!update) return;
      const { rolloutPercent, migrations, displayNotes } = parseRolloutDirectives(update.notes);
      const deferred = rolloutVerdict(installSeed(), update.version, rolloutPercent) === 'deferred';
      const install = () => {
        void (async () => {
          // Migration notices present: snapshot settings first so the
          // installed toast can offer a one-click Undo (row 69).
          const snapshot = migrations.length > 0 ? captureMigrationSnapshot() : null;
          // Record the version being left before installing, so the
          // post-restart launches can offer the rollback (row 69).
          recordUpdateRollback(update.currentVersion || APP_VERSION, update.version);
          try {
            await update.downloadAndInstall();
            toast.add({
              title: t('nativeUpdate.installed'),
              description: t('nativeUpdate.restartPreservesWork'),
              type: 'success',
              actionProps: snapshot
                ? {
                    children: t('nativeUpdate.undoMigration'),
                    onClick: () => {
                      restoreMigrationSnapshot(snapshot);
                      toast.add({ title: t('nativeUpdate.migrationUndone'), type: 'success' });
                    },
                  }
                : {
                    children: t('nativeUpdate.restart'),
                    onClick: () => {
                      fireAndForget(
                        'restart app after native update',
                        import('@tauri-apps/api/core').then(({ invoke }) => invoke('restart_app')),
                      );
                    },
                  },
            });
          } catch (error) {
            clearUpdateRollback();
            toast.add({
              title: t('nativeUpdate.failed'),
              description: nativeUpdateErrorText(error),
              type: 'error',
            });
          }
        })();
      };
      if (deferred) {
        // Staged rollout: explain the wait, never block the user.
        toast.add({
          title: t('nativeUpdate.stagedTitle', { version: update.version }),
          description: t('nativeUpdate.stagedBody', { percent: rolloutPercent }),
          actionProps: { children: t('nativeUpdate.installAnyway'), onClick: install },
        });
        return;
      }
      const migrationLines = migrations.map((notice) =>
        t('nativeUpdate.migrationNotice', { notice }),
      );
      toast.add({
        title: update.currentVersion
          ? t('nativeUpdate.availableFrom', {
              current: update.currentVersion,
              version: update.version,
            })
          : t('nativeUpdate.available', { version: update.version }),
        description: [
          t(
            update.channel === 'insider'
              ? 'nativeUpdate.channelInsider'
              : 'nativeUpdate.channelStable',
          ),
          formatNativeUpdateNotes(displayNotes, t('nativeUpdate.availableHint')),
          ...migrationLines,
        ].join('\n'),
        actionProps: { children: t('nativeUpdate.install'), onClick: install },
      });
    })();
  }, [channel, t]);

  return null;
}
