import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { checkNativeUpdate } from '@/lib/native-update/check-native-update';
import { formatNativeUpdateNotes } from '@/lib/native-update/format-native-update-notes';
import { useSetting } from '@/lib/settings';
import { resolveUpdateChannel } from '@/lib/workbench-options/resolve-settings-batch4';

/**
 * Signed auto-update offer (TODO 111): native shell checks the
 * updater manifest once per launch; an available update is a toast
 * with an Install action, then a Restart action once installed.
 * Web shell renders nothing and never checks — the server already
 * serves the current client. `update.channel` gates the check:
 * `none` never checks, stable/insider check once per channel value
 * (switching from none to a channel in-session checks then). A failed
 * check (offline, no manifest yet) stays silent; next launch retries.
 */
export function NativeUpdateCheck() {
  const { t } = useTranslation();
  const channel = resolveUpdateChannel(useSetting('update.channel'));
  const checkedChannel = useRef<string | null>(null);

  useEffect(() => {
    if (checkedChannel.current === channel) return;
    checkedChannel.current = channel;
    void (async () => {
      const update = await checkNativeUpdate(undefined, undefined, channel).catch(() => null);
      if (!update) return;
      toast.add({
        title: update.currentVersion
          ? t('nativeUpdate.availableFrom', {
              current: update.currentVersion,
              version: update.version,
            })
          : t('nativeUpdate.available', { version: update.version }),
        description: `${t(
          update.channel === 'insider'
            ? 'nativeUpdate.channelInsider'
            : 'nativeUpdate.channelStable',
        )}\n${formatNativeUpdateNotes(update.notes, t('nativeUpdate.availableHint'))}`,
        actionProps: {
          children: t('nativeUpdate.install'),
          onClick: () => {
            void (async () => {
              try {
                await update.downloadAndInstall();
                toast.add({
                  title: t('nativeUpdate.installed'),
                  description: t('nativeUpdate.restartPreservesWork'),
                  type: 'success',
                  actionProps: {
                    children: t('nativeUpdate.restart'),
                    onClick: () => {
                      void import('@tauri-apps/api/core').then(({ invoke }) =>
                        invoke('restart_app'),
                      );
                    },
                  },
                });
              } catch {
                toast.add({
                  title: t('nativeUpdate.failed'),
                  type: 'error',
                });
              }
            })();
          },
        },
      });
    })();
  }, [channel, t]);

  return null;
}
