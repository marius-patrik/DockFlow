import { currentAccountEpoch, isCurrentAccount } from '@/lib/account-epoch';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { getSettingsValues, updateSettingsValues } from '@/lib/settings';

const pending = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Write one synced panel-state value: the account-scoped mirror
 * updates immediately (offline/first-paint copy); the account
 * settings record updates debounced, and the shell syncs that
 * record to Postgres per account. A write whose value already
 * matches the settings record is a no-op there, so mount-time
 * migration writes never churn history or the sync queue. The
 * account epoch is captured so a debounced write can never land in
 * the next account's record after a switch.
 */
export function writeSyncedSetting(settingsKey: string, mirrorKey: string, value: unknown): void {
  writeScopedMirror(mirrorKey, JSON.stringify(value));
  const existing = pending.get(settingsKey);
  if (existing) clearTimeout(existing);
  const epoch = currentAccountEpoch();
  pending.set(
    settingsKey,
    setTimeout(() => {
      pending.delete(settingsKey);
      if (!isCurrentAccount(epoch)) return;
      if (JSON.stringify(getSettingsValues()[settingsKey]) === JSON.stringify(value)) return;
      updateSettingsValues({ [settingsKey]: value });
    }, 600),
  );
}
