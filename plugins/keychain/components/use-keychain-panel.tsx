/** Extracted from ../KeychainPanel.tsx (ratchet split): keychain state, vault actions and contributions hook. Behavior preserved verbatim. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { clearClipboardHistory } from '@dockflow/lib/clipboard';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { celebrateMilestone } from '@dockflow/lib/panel-states/celebrate-milestone';
import { getSettingsValues, useSetting } from '@dockflow/lib/settings';
import {
  createVault,
  decryptItemPayload,
  encryptItemPayload,
  hibpCountInRange,
  hibpRangeForPassword,
  rewrapVaultKey,
  rotateRecoveryKey,
  startAutoLock,
  unlockVault,
  unlockVaultWithRecoveryKey,
} from '@dockflow/plugin-keychain/functions/keychain-crypto';
import {
  buildKeychainShareLink,
  sealKeychainShare,
} from '@dockflow/plugin-keychain/functions/keychain-sharing/keychain-share';
import {
  type DecryptedItem,
  emptyPayload,
  type KeychainItemType,
  type LoginPayload,
  type OtpPayload,
  type VaultItemRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import {
  type ImportedItem,
  useKeychainSearch,
  useVaultStore,
} from '@dockflow/plugin-keychain/functions/keychain-vault';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemDraft } from '@/components/keychain/item-editor';
import { useKeychainContributions } from '@/components/keychain/use-keychain-contributions';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { clearClipboardHistory } from '@/lib/clipboard';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { getAccountLocale } from '@/lib/date-time/account-locale';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import {
  createVault,
  decryptItemPayload,
  encryptItemPayload,
  hibpCountInRange,
  hibpRangeForPassword,
  rewrapVaultKey,
  rotateRecoveryKey,
  startAutoLock,
  unlockVault,
  unlockVaultWithRecoveryKey,
} from '@/lib/keychain-crypto';
import { buildKeychainShareLink, sealKeychainShare } from '@/lib/keychain-sharing/keychain-share';
import {
  type DecryptedItem,
  emptyPayload,
  type KeychainItemType,
  type LoginPayload,
  type OtpPayload,
  type VaultItemRecord,
} from '@/lib/keychain-types';
import { type ImportedItem, useKeychainSearch, useVaultStore } from '@/lib/keychain-vault';
import { celebrateMilestone } from '@/lib/panel-states/celebrate-milestone';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';
import type { ItemDraft } from './item-editor';
import { getKeychainHost } from './keychain-host/get-keychain-host';
import { useKeychainContributions } from './use-keychain-contributions';

export function useKeychainPanel() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = getKeychainHost().useSession();
  const client = getKeychainHost().useKeychainClient();
  const store = useVaultStore();
  const { status, vault, vaultKey, records, items } = store;

  const autoLockSetting = useSetting<unknown>('keychain.autoLockMinutes');
  const clipboardSetting = useSetting<unknown>('keychain.clipboardClearSeconds');
  const autoLockMinutes = typeof autoLockSetting === 'number' ? autoLockSetting : 15;
  const clipboardClearSeconds = typeof clipboardSetting === 'number' ? clipboardSetting : 30;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [lockError, setLockError] = useState('');
  const [recoveryKeyToSave, setRecoveryKeyToSave] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VaultItemRecord | null>(null);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [rotatedRecoveryKey, setRotatedRecoveryKey] = useState<string | null>(null);
  const [breachCounts, setBreachCounts] = useState<Record<string, number>>({});
  const [shares, setShares] = useState<
    Awaited<ReturnType<typeof client.keychain.shares.list.query>>['items']
  >([]);
  const [autoLockDeadline, setAutoLockDeadline] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => readScopedMirror('dockflow-keychain-sidebar') !== 'closed',
  );
  const search = useKeychainSearch(records);

  const unlocked = status === 'unlocked' && vaultKey !== null;
  const selected = items.find((item) => item.record.id === selectedId) ?? null;
  const selectedRecord = records.find((record) => record.id === selectedId) ?? null;

  const toggleSidebar = () =>
    setSidebarOpen((open) => {
      writeScopedMirror('dockflow-keychain-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  // --- loading ---------------------------------------------------------------

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [vaultRecord, itemRecords] = await Promise.all([
        client.keychain.vault.get.query(),
        fetchAllKeysetPages((cursor) =>
          client.keychain.items.list.query(cursor ? { cursor } : undefined),
        ),
      ]);
      useVaultStore.getState().setVault(vaultRecord);
      useVaultStore.getState().setRecords(itemRecords);
      setLoadError(null);
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [client, session]);

  useEffect(() => {
    fireAndForget('refresh keychain items', refresh());
  }, [refresh]);

  const decryptAll = useCallback(
    (key: Uint8Array, itemRecords: VaultItemRecord[]) => {
      const decrypted: DecryptedItem[] = [];
      let failures = 0;
      for (const record of itemRecords) {
        try {
          decrypted.push({
            record,
            payload: decryptItemPayload(key, record.id, record.type, record.encryptedPayload),
          });
        } catch {
          failures++;
        }
      }
      if (failures > 0) {
        toast.add({
          title: t('keychain.decryptFailures', {
            defaultValue: '{{count}} items could not be decrypted',
            count: failures,
          }),
        });
      }
      return decrypted;
    },
    [t],
  );

  const finishUnlock = useCallback(
    (key: Uint8Array, epoch?: number) => {
      const state = useVaultStore.getState();
      if (state.unlock(key, decryptAll(key, state.records), epoch)) {
        setLockError('');
      }
    },
    [decryptAll],
  );

  const lock = useCallback(() => {
    if (getSettingsValues()['clipboard.clearOnKeychainLock'] === true) {
      clearClipboardHistory(true);
    }
    useVaultStore.getState().lock();
    setDraft(null);
    setBreachCounts({});
  }, []);

  // Auto-lock on idle while unlocked.
  useEffect(() => {
    if (!unlocked) return;
    return startAutoLock(autoLockMinutes, lock, setAutoLockDeadline);
  }, [unlocked, autoLockMinutes, lock]);

  // Lock when the account signs out / switches.
  const userId = session?.user?.id;
  const lastUserId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (lastUserId.current !== undefined && lastUserId.current !== userId) lock();
    lastUserId.current = userId;
  }, [userId, lock]);

  // --- vault lifecycle ---------------------------------------------------------

  const handleCreate = async (password: string) => {
    setBusy(true);
    setProgress(0);
    setLockError('');
    try {
      const created = await createVault(password, undefined, setProgress);
      const record = await client.keychain.vault.create.mutate({
        id: crypto.randomUUID(),
        ...created.record,
      });
      store.setVault(record);
      store.setRecords([]);
      finishUnlock(created.vaultKey);
      setRecoveryKeyToSave(created.recoveryKeyDisplay);
      celebrateMilestone({
        id: 'vault-created',
        title: t('panelStates.vaultCreatedTitle'),
        description: t('panelStates.vaultCreatedBody'),
      });
    } catch (error) {
      setLockError(error instanceof Error ? error.message : 'Could not create vault');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleUnlock = async (password: string) => {
    if (!vault) return;
    const epoch = useVaultStore.getState().epoch;
    setBusy(true);
    setProgress(0);
    setLockError('');
    try {
      const key = await unlockVault(vault, password, setProgress);
      finishUnlock(key, epoch);
    } catch {
      setLockError(t('keychain.unlock.wrongPassword', { defaultValue: 'Wrong vault password.' }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleRecoveryUnlock = (recoveryKey: string) => {
    if (!vault) return;
    setLockError('');
    try {
      finishUnlock(unlockVaultWithRecoveryKey(vault, recoveryKey));
      toast.add({
        title: t('keychain.recovery.unlocked', {
          defaultValue: 'Unlocked with recovery key — consider changing your vault password',
        }),
      });
    } catch {
      setLockError(
        t('keychain.recovery.wrongKey', { defaultValue: 'That recovery key does not match.' }),
      );
    }
  };

  const handleChangePassword = async () => {
    if (!vaultKey || newPassword.length < 10 || newPassword !== newPasswordConfirm) return;
    setBusy(true);
    try {
      const wrapped = await rewrapVaultKey(vaultKey, newPassword);
      const record = await client.keychain.vault.updateWrapped.mutate(wrapped);
      store.setVault(record);
      setChangePasswordOpen(false);
      setNewPassword('');
      setNewPasswordConfirm('');
      toast.add({
        title: t('keychain.passwordChanged', { defaultValue: 'Vault password changed' }),
      });
    } catch (error) {
      toast.add({
        title: t('keychain.changePasswordFailed', { defaultValue: 'Could not change password' }),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRotateRecovery = async () => {
    if (!vaultKey) return;
    // Consequence first (UX §17): rotation invalidates the current
    // key immediately, so confirm before anything changes.
    const confirmed = await requestConfirm({
      title: t('keychain.recovery.rotateConfirmTitle', {
        defaultValue: 'Replace your recovery key?',
      }),
      description: t('keychain.recovery.rotateConfirmBody', {
        defaultValue:
          'Your current recovery key stops working immediately. The new key is shown once — if you do not save it, it cannot be shown again.',
      }),
      actionLabel: t('keychain.recovery.rotateConfirmAction', {
        defaultValue: 'Replace recovery key',
      }),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      const rotated = rotateRecoveryKey(vaultKey);
      const record = await client.keychain.vault.updateWrapped.mutate({
        recoverySalt: rotated.recoverySalt,
        recoveryWrappedKey: rotated.recoveryWrappedKey,
      });
      store.setVault(record);
      setRotatedRecoveryKey(rotated.recoveryKeyDisplay);
    } catch (error) {
      toast.add({
        title: t('keychain.recovery.rotateFailed', {
          defaultValue: 'The recovery key was not replaced. Your current key still works.',
        }),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  // --- item CRUD ---------------------------------------------------------------

  const newItem = useCallback(
    (type: KeychainItemType) => {
      if (!unlocked) return;
      const id = crypto.randomUUID();
      setDraft({
        id,
        type,
        title: '',
        username: '',
        urls: [],
        folder: search.category.startsWith('folder:') ? search.category.slice(7) : '',
        tags: [],
        favourite: search.category === 'favourites',
        payload: emptyPayload(type),
        isNew: true,
      });
      setSelectedId(id);
    },
    [unlocked, search.category],
  );

  const saveDraft = async () => {
    if (!draft || !vaultKey) return;
    const epoch = useVaultStore.getState().epoch;
    const title = draft.title.trim() || t('keychain.untitled', { defaultValue: 'Untitled' });
    const encryptedPayload = encryptItemPayload(vaultKey, draft.id, draft.type, draft.payload);
    setBusy(true);
    try {
      const record = draft.isNew
        ? await client.keychain.items.create.mutate({
            id: draft.id,
            type: draft.type,
            title,
            username: draft.username,
            urls: draft.urls,
            folder: draft.folder,
            tags: draft.tags,
            favourite: draft.favourite,
            encryptedPayload,
          })
        : await client.keychain.items.update.mutate({
            id: draft.id,
            title,
            username: draft.username,
            urls: draft.urls,
            folder: draft.folder,
            tags: draft.tags,
            favourite: draft.favourite,
            encryptedPayload,
          });
      store.upsertItem({ record, payload: draft.payload }, epoch);
      setSelectedId(record.id);
      setDraft(null);
    } catch (error) {
      toast.add({
        title: t('keychain.saveFailed', { defaultValue: 'Could not save item' }),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const persistPayload = useCallback(
    async (item: DecryptedItem, payload: DecryptedItem['payload']) => {
      const { vaultKey: key, epoch } = useVaultStore.getState();
      if (!key) return;
      const record = await client.keychain.items.update.mutate({
        id: item.record.id,
        encryptedPayload: encryptItemPayload(key, item.record.id, item.record.type, payload),
      });
      useVaultStore.getState().upsertItem({ record, payload }, epoch);
    },
    [client],
  );

  const advanceHotp = useCallback(
    (item: DecryptedItem, nextCounter: number) => {
      const payload = structuredClone(item.payload) as LoginPayload & OtpPayload;
      if (item.record.type === 'login' && payload.totp) payload.totp.counter = nextCounter;
      if (item.record.type === 'otp') payload.otp.counter = nextCounter;
      fireAndForget('persist keychain payload', persistPayload(item, payload));
    },
    [persistPayload],
  );

  const toggleFavourite = async (record: VaultItemRecord) => {
    const epoch = useVaultStore.getState().epoch;
    const updated = await client.keychain.items.update.mutate({
      id: record.id,
      favourite: !record.favourite,
    });
    const item = items.find((entry) => entry.record.id === record.id);
    if (item) store.upsertItem({ record: updated, payload: item.payload }, epoch);
    else store.setRecords(records.map((entry) => (entry.id === record.id ? updated : entry)));
  };

  const trashOrRestore = async (record: VaultItemRecord) => {
    const epoch = useVaultStore.getState().epoch;
    const updated = record.trashedAt
      ? await client.keychain.items.restore.mutate({ id: record.id })
      : await client.keychain.items.trash.mutate({ id: record.id });
    const item = items.find((entry) => entry.record.id === record.id);
    if (item) store.upsertItem({ record: updated, payload: item.payload }, epoch);
    else store.setRecords(records.map((entry) => (entry.id === record.id ? updated : entry)));
    if (!record.trashedAt && selectedId === record.id) setSelectedId(null);
  };

  const deleteForever = async (record: VaultItemRecord) => {
    setDeleteTarget(null);
    const epoch = useVaultStore.getState().epoch;
    await client.keychain.items.deleteForever.mutate({ id: record.id });
    store.removeItem(record.id, epoch);
    if (selectedId === record.id) setSelectedId(null);
  };

  const importItems = useCallback(
    async (imported: ImportedItem[]): Promise<{ created: number; ids: string[] }> => {
      const { vaultKey: key, epoch } = useVaultStore.getState();
      if (!key) throw new Error('Vault is locked');
      const inputs = imported.map((item) => {
        const id = crypto.randomUUID();
        return {
          id,
          type: item.type,
          title: item.title || 'Untitled',
          username: item.username,
          urls: item.urls,
          folder: item.folder,
          tags: item.tags,
          favourite: item.favourite,
          encryptedPayload: encryptItemPayload(key, id, item.type, item.payload),
          payload: item.payload,
        };
      });
      const { created } = await client.keychain.items.bulkCreate.mutate({
        items: inputs.map(({ payload: _payload, ...input }) => input),
      });
      await refresh();
      const state = useVaultStore.getState();
      if (state.vaultKey) {
        state.unlock(state.vaultKey, decryptAll(state.vaultKey, state.records), epoch);
      }
      return { created, ids: inputs.map((input) => input.id) };
    },
    [client, refresh, decryptAll],
  );

  /** Undo an import: delete exactly the items it created (UX §1). */
  const undoImport = useCallback(
    async (ids: string[]): Promise<void> => {
      const { epoch } = useVaultStore.getState();
      for (const id of ids) {
        await client.keychain.items.deleteForever.mutate({ id });
      }
      await refresh();
      const state = useVaultStore.getState();
      if (state.vaultKey) {
        state.unlock(state.vaultKey, decryptAll(state.vaultKey, state.records), epoch);
      }
    },
    [client, refresh, decryptAll],
  );

  // --- HIBP breach check ---------------------------------------------------------

  const checkBreaches = useCallback(
    async (targets: DecryptedItem[]) => {
      const logins = targets.filter(
        (item) => item.record.type === 'login' && (item.payload as LoginPayload).password,
      );
      if (logins.length === 0) return;
      const rangeCache = new Map<string, string>();
      const counts: Record<string, number> = {};
      for (const item of logins) {
        const { prefix, suffix } = await hibpRangeForPassword(
          (item.payload as LoginPayload).password,
        );
        let body = rangeCache.get(prefix);
        if (body === undefined) {
          body = (await client.keychain.hibp.range.query({ prefix })).body;
          rangeCache.set(prefix, body);
        }
        counts[item.record.id] = hibpCountInRange(body, suffix);
      }
      setBreachCounts((current) => ({ ...current, ...counts }));
      const breached = Object.values(counts).filter((count) => count > 0).length;
      toast.add({
        title:
          breached > 0
            ? t('keychain.hibp.breached', {
                defaultValue: '{{count}} passwords found in breaches',
                count: breached,
              })
            : t('keychain.hibp.clean', { defaultValue: 'No breached passwords found' }),
      });
    },
    [client, t],
  );

  const checkPasswordBreach = useCallback(
    async (password: string): Promise<number> => {
      const { prefix, suffix } = await hibpRangeForPassword(password);
      const { body } = await client.keychain.hibp.range.query({ prefix });
      return hibpCountInRange(body, suffix);
    },
    [client],
  );

  // Irreversible vault deletion (§12): typed confirmation naming the
  // consequence; the server procedure existed with no UI caller, so
  // the only way to delete a vault was outside the app.
  const deleteVault = useCallback(async () => {
    const confirmed = await requestConfirm({
      title: t('dataLoss.deleteVaultTitle'),
      description: t('dataLoss.deleteVaultBody'),
      actionLabel: t('dataLoss.deleteVaultAction'),
      destructive: true,
      requireTypedText: t('dataLoss.deleteVaultAction'),
    });
    if (!confirmed) return;
    try {
      await client.keychain.vault.delete.mutate();
      lock();
      store.setVault(null);
      store.setRecords([]);
      setSelectedId(null);
      setDraft(null);
      toast.add({ type: 'success', title: t('dataLoss.vaultDeleted') });
    } catch (error) {
      toast.add({
        type: 'error',
        title: error instanceof Error ? error.message : t('dataLoss.deleteVaultTitle'),
      });
    }
  }, [client, lock, store, t]);

  useKeychainContributions({
    unlocked,
    records,
    items,
    search,
    sidebarOpen,
    toggleSidebar,
    newItem,
    lock,
    checkBreaches,
    handleRotateRecovery,
    toggleFavourite,
    trashOrRestore,
    deleteForever,
    setSelectedId,
    setDraft,
    setDeleteTarget,
    setGeneratorOpen,
    setImportExportOpen,
    setChangePasswordOpen,
    deleteVault,
  });

  // --- sharing with expiry (row 79) -------------------------------------------
  const refreshShares = useCallback(async () => {
    try {
      setShares(
        await fetchAllKeysetPages((cursor) =>
          client.keychain.shares.list.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
        ),
      );
    } catch {
      setShares([]);
    }
  }, [client]);
  useEffect(() => {
    if (unlocked) void refreshShares();
  }, [unlocked, refreshShares]);

  const shareSelected = useCallback(async () => {
    if (!selected) return;
    const settings = getSettingsValues();
    const defaultExpiryHours =
      typeof settings['keychain.shareDefaultExpiryHours'] === 'number'
        ? settings['keychain.shareDefaultExpiryHours']
        : 24;
    const defaultMaxViews =
      typeof settings['keychain.shareMaxViews'] === 'number'
        ? settings['keychain.shareMaxViews']
        : 0;
    try {
      // Seal record metadata with the payload: the recipient needs the
      // username/website to use the secret, and neither is in the payload.
      const sealed = sealKeychainShare(
        JSON.stringify({
          title: selected.record.title,
          username: selected.record.username,
          urls: selected.record.urls,
          type: selected.record.type,
          payload: selected.payload,
        }),
        selected.record.id,
      );
      const share = await client.keychain.shares.create.mutate({
        itemId: selected.record.id,
        token: sealed.token,
        encryptedPayload: sealed.encryptedPayload,
        defaultExpiryHours,
        defaultMaxViews,
      });
      const link = buildKeychainShareLink(window.location.origin, sealed);
      const copied = await navigator.clipboard
        .writeText(link)
        .then(() => true)
        .catch((error) => {
          ignoreCaughtError(
            'copy keychain share link',
            error,
            'a denied clipboard write is surfaced by the share toast',
          );
          return false;
        });
      if (copied) {
        toast.success(
          t('keychain.shareCreated', {
            defaultValue: 'Share link copied — expires {{expiry}}',
            expiry: new Date(share.expiresAt).toLocaleString(getAccountLocale().locale, {
              timeZone: getAccountLocale().timeZone,
            }),
          }),
        );
      } else {
        toast.error(
          t('keychain.shareCopyFailedLink', {
            defaultValue: 'Share link created but copying failed — revoke it below and share again',
          }),
        );
      }
      await refreshShares();
    } catch (error) {
      toast.error(
        t('keychain.shareFailed', {
          defaultValue: 'Could not create share link: {{reason}}',
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }, [client, refreshShares, selected, t]);

  const revokeShare = useCallback(
    async (id: string) => {
      try {
        await client.keychain.shares.revoke.mutate({ id });
        toast.success(t('keychain.shareRevoked', { defaultValue: 'Share link revoked' }));
        await refreshShares();
      } catch (error) {
        toast.error(
          t('keychain.shareRevokeFailed', {
            defaultValue: 'Could not revoke share link: {{reason}}',
            reason: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    },
    [client, refreshShares, t],
  );

  // --- render ----------------------------------------------------------------------
  return {
    t,
    session,
    sessionPending,
    client,
    status,
    vault,
    vaultKey,
    records,
    items,
    clipboardClearSeconds,
    autoLockDeadline,
    loading,
    loadError,
    busy,
    progress,
    lockError,
    recoveryKeyToSave,
    setRecoveryKeyToSave,
    selectedId,
    setSelectedId,
    draft,
    setDraft,
    generatorOpen,
    setGeneratorOpen,
    importExportOpen,
    setImportExportOpen,
    deleteTarget,
    setDeleteTarget,
    changePasswordOpen,
    setChangePasswordOpen,
    newPassword,
    setNewPassword,
    newPasswordConfirm,
    setNewPasswordConfirm,
    rotatedRecoveryKey,
    setRotatedRecoveryKey,
    breachCounts,
    sidebarOpen,
    search,
    unlocked,
    selected,
    selectedRecord,
    refresh,
    lock,
    handleCreate,
    handleUnlock,
    handleRecoveryUnlock,
    handleChangePassword,
    newItem,
    saveDraft,
    advanceHotp,
    toggleFavourite,
    trashOrRestore,
    deleteForever,
    importItems,
    undoImport,
    checkBreaches,
    checkPasswordBreach,
    shares,
    shareSelected,
    revokeShare,
  };
}
