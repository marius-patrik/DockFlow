import { cn } from 'cn';
import { Dices, Folder, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countKeychainCategory } from '@/components/keychain/count-keychain-category';
import {
  ITEM_TYPE_ICONS,
  ItemTypeIcon,
  Key,
  Plus,
  Search,
  ShieldCheck,
  SquarePen,
  Upload,
} from '@/components/keychain/icon';
import {
  draftFromItem,
  type ItemDraft,
  ItemEditor,
  ItemView,
} from '@/components/keychain/item-editor';
import { KeychainDialogs } from '@/components/keychain/keychain-dialogs';
import { KeychainSidebar } from '@/components/keychain/keychain-sidebar';
import { LockScreen } from '@/components/keychain/lock-screen';
import { useKeychainContributions } from '@/components/keychain/use-keychain-contributions';
import { isUnauthorized, PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { clearClipboardHistory } from '@/lib/clipboard';
import { ctxAttrs } from '@/lib/context-target';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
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
import {
  type DecryptedItem,
  emptyPayload,
  type KeychainItemType,
  type LoginPayload,
  type OtpPayload,
  type VaultItemRecord,
} from '@/lib/keychain-types';
import {
  type ImportedItem,
  type KeychainCategory,
  useKeychainSearch,
  useVaultStore,
} from '@/lib/keychain-vault';
import { confirmDestructiveEnabled, getSettingsValues, useSetting } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Keychain panel: zero-knowledge password manager.
 *
 * Sidebar (categories/folders, shell-surface like Chat/Database) + item
 * list + detail editor. Tools live in the titlebar via toolbar
 * contributions; search state lives in `useKeychainSearch` so the omnibar
 * contribution can drive the same filter (see integration notes). The
 * vault key + decrypted payloads exist only in memory while unlocked.
 */

export function KeychainPanel() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = useSession();
  const client = useTRPCClient();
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
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('dockflow-keychain-sidebar') !== 'closed',
  );
  const search = useKeychainSearch(records);

  const unlocked = status === 'unlocked' && vaultKey !== null;
  const selected = items.find((item) => item.record.id === selectedId) ?? null;
  const selectedRecord = records.find((record) => record.id === selectedId) ?? null;

  const toggleSidebar = () =>
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-keychain-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  // --- loading ---------------------------------------------------------------

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [vaultRecord, itemRecords] = await Promise.all([
        client.keychain.vault.get.query(),
        client.keychain.items.list.query(),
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
    void refresh();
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
    return startAutoLock(autoLockMinutes, lock);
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
    const rotated = rotateRecoveryKey(vaultKey);
    const record = await client.keychain.vault.updateWrapped.mutate({
      recoverySalt: rotated.recoverySalt,
      recoveryWrappedKey: rotated.recoveryWrappedKey,
    });
    store.setVault(record);
    setRotatedRecoveryKey(rotated.recoveryKeyDisplay);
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
      void persistPayload(item, payload);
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
    async (imported: ImportedItem[]): Promise<number> => {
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
      return created;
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
  });

  // --- render ----------------------------------------------------------------------

  if (sessionPending || (loading && status === 'unknown')) {
    return <PanelLoading label={t('keychain.loading', { defaultValue: 'Loading keychain…' })} />;
  }
  if (!session || isUnauthorized(loadError)) return <SignInRequired />;
  if (loadError) {
    return (
      <PanelError
        title={t('keychain.loadFailed', { defaultValue: 'Could not load keychain' })}
        error={loadError}
        onRetry={() => void refresh()}
      />
    );
  }

  const dialogs = (
    <KeychainDialogs
      generatorOpen={generatorOpen}
      setGeneratorOpen={setGeneratorOpen}
      importExportOpen={importExportOpen}
      setImportExportOpen={setImportExportOpen}
      vaultKey={vaultKey}
      items={items}
      importItems={importItems}
      clipboardClearSeconds={clipboardClearSeconds}
      deleteTarget={deleteTarget}
      setDeleteTarget={setDeleteTarget}
      deleteForever={deleteForever}
      changePasswordOpen={changePasswordOpen}
      setChangePasswordOpen={setChangePasswordOpen}
      newPassword={newPassword}
      setNewPassword={setNewPassword}
      newPasswordConfirm={newPasswordConfirm}
      setNewPasswordConfirm={setNewPasswordConfirm}
      busy={busy}
      handleChangePassword={handleChangePassword}
      rotatedRecoveryKey={rotatedRecoveryKey}
      setRotatedRecoveryKey={setRotatedRecoveryKey}
    />
  );
  if (!unlocked || recoveryKeyToSave) {
    return (
      <div className="h-full bg-(--main-background)">
        <LockScreen
          hasVault={vault !== null}
          busy={busy}
          progress={progress}
          error={lockError}
          recoveryKeyToSave={recoveryKeyToSave}
          onCreate={(password) => void handleCreate(password)}
          onUnlock={(password) => void handleUnlock(password)}
          onRecoveryUnlock={handleRecoveryUnlock}
          onRecoverySaved={() => setRecoveryKeyToSave(null)}
        />
        {dialogs}
      </div>
    );
  }

  const counts = (category: KeychainCategory): number => countKeychainCategory(records, category);

  const itemRow = (record: VaultItemRecord) => {
    const Icon = ITEM_TYPE_ICONS[record.type];
    const subtitle = record.username || record.urls[0] || '';
    const breach = breachCounts[record.id];
    return (
      <button
        key={record.id}
        type="button"
        {...ctxAttrs('keychain-item', { id: record.id, label: record.title })}
        onClick={() => {
          setSelectedId(record.id);
          setDraft(null);
        }}
        className={cn(
          'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)',
          selectedId === record.id &&
            'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)',
        )}
      >
        <Icon className="size-4" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{record.title}</span>
          {subtitle ? (
            <span className="block truncate text-[11px] text-(--shell-foreground)/50">
              {subtitle}
            </span>
          ) : null}
        </span>
        {breach !== undefined && breach > 0 ? (
          <Badge variant="destructive" className="shrink-0">
            {t('keychain.hibp.badge', { defaultValue: 'Breached' })}
          </Badge>
        ) : null}
        {record.favourite ? <Star className="size-3.5 shrink-0 fill-current" /> : null}
      </button>
    );
  };

  return (
    <div className="flex h-full bg-(--main-background)">
      {sidebarOpen ? (
        <KeychainSidebar records={records} search={search} newItem={newItem} lock={lock} />
      ) : null}

      <section className="flex w-72 shrink-0 flex-col border-r border-border">
        <div className="shrink-0 p-2 pb-1">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground">
              <Search className="size-3.5" />
            </span>
            <Input
              value={search.query}
              onChange={(event) => search.setQuery(event.target.value)}
              placeholder={t('keychain.searchPlaceholder', { defaultValue: 'Search vault…' })}
              className="h-7 pl-7 text-xs"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
          {search.filtered.length === 0 ? (
            <p className="px-2.5 pt-2 text-xs text-muted-foreground">
              {search.query
                ? t('keychain.noMatches', { defaultValue: 'No matches' })
                : t('keychain.noItems', { defaultValue: 'No items yet' })}
            </p>
          ) : (
            search.filtered.map(itemRow)
          )}
        </div>
        {search.category === 'trash' && counts('trash') > 0 ? (
          <div className="shrink-0 border-t border-border p-2">
            <Button
              size="sm"
              variant="destructive"
              className="w-full"
              onClick={() => {
                void client.keychain.items.emptyTrash.mutate().then(() => refresh());
              }}
            >
              <Trash2 className="size-3.5" />
              {t('keychain.emptyTrash', { defaultValue: 'Empty trash' })}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        {draft ? (
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
            <div className="flex items-center gap-2">
              <ItemTypeIcon type={draft.type} className="size-5" />
              <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
                {draft.isNew
                  ? t('keychain.newItem', { defaultValue: 'New item' })
                  : draft.title || t('keychain.untitled', { defaultValue: 'Untitled' })}
              </h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft(null);
                  if (draft.isNew) setSelectedId(null);
                }}
              >
                {t('keychain.cancel', { defaultValue: 'Cancel' })}
              </Button>
              <Button size="sm" disabled={busy} onClick={() => void saveDraft()}>
                {t('keychain.save', { defaultValue: 'Save' })}
              </Button>
            </div>
            <ItemEditor
              draft={draft}
              onChange={setDraft}
              clipboardClearSeconds={clipboardClearSeconds}
            />
          </div>
        ) : selected && selectedRecord ? (
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
            <div className="flex items-center gap-2">
              <ItemTypeIcon type={selectedRecord.type} className="size-5" />
              <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
                {selectedRecord.title}
              </h2>
              {breachCounts[selectedRecord.id] !== undefined ? (
                breachCounts[selectedRecord.id] > 0 ? (
                  <Badge variant="destructive">
                    {t('keychain.hibp.breachedCount', {
                      defaultValue: 'Seen in breaches {{count}}×',
                      count: breachCounts[selectedRecord.id],
                    })}
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    {t('keychain.hibp.notBreached', { defaultValue: 'Not in breaches' })}
                  </Badge>
                )
              ) : null}
              <Tip
                content={
                  selectedRecord.favourite
                    ? t('keychain.unfavourite', { defaultValue: 'Remove favourite' })
                    : t('keychain.favourite', { defaultValue: 'Favourite' })
                }
              >
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="size-7"
                  onClick={() => void toggleFavourite(selectedRecord)}
                >
                  <Star className={cn('size-4', selectedRecord.favourite && 'fill-current')} />
                </Button>
              </Tip>
              {selectedRecord.type === 'login' ? (
                <Button size="sm" variant="outline" onClick={() => void checkBreaches([selected])}>
                  <ShieldCheck className="size-3.5" />
                  {t('keychain.hibp.check', { defaultValue: 'Check breach' })}
                </Button>
              ) : null}
              {selectedRecord.trashedAt ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void trashOrRestore(selectedRecord)}
                  >
                    <RotateCcw className="size-3.5" />
                    {t('keychain.restore', { defaultValue: 'Restore' })}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() =>
                      confirmDestructiveEnabled()
                        ? setDeleteTarget(selectedRecord)
                        : void deleteForever(selectedRecord)
                    }
                  >
                    <Trash2 className="size-3.5" />
                    {t('keychain.deleteForever', { defaultValue: 'Delete forever' })}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDraft(draftFromItem(selected))}
                  >
                    <SquarePen className="size-3.5" />
                    {t('keychain.edit', { defaultValue: 'Edit' })}
                  </Button>
                  <Tip content={t('keychain.moveToTrash', { defaultValue: 'Move to trash' })}>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="size-7"
                      onClick={() => void trashOrRestore(selectedRecord)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </Tip>
                </>
              )}
            </div>
            <ItemView
              item={selected}
              clipboardClearSeconds={clipboardClearSeconds}
              onAdvanceHotp={advanceHotp}
            />
            <p className="text-[11px] text-muted-foreground">
              {t('keychain.updatedAt', {
                defaultValue: 'Updated {{date}}',
                date: formatAbsoluteDateTime(selectedRecord.updatedAt, i18n.language),
              })}
              {selectedRecord.folder ? (
                <>
                  {' · '}
                  <Folder className="inline size-3" /> {selectedRecord.folder}
                </>
              ) : null}
            </p>
          </div>
        ) : (
          <Empty className="h-full">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Key className="size-6" />
              </EmptyMedia>
              <EmptyTitle>{t('keychain.title', { defaultValue: 'Keychain' })}</EmptyTitle>
              <EmptyDescription>
                {t('keychain.emptyDescription', {
                  defaultValue:
                    'Passwords, passkeys, one-time codes, cards and keys — encrypted on this device, synced as ciphertext.',
                })}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => newItem('login')}>
                  <Plus className="size-3.5" />
                  {t('keychain.newLogin', { defaultValue: 'New login' })}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setGeneratorOpen(true)}>
                  <Dices className="size-3.5" />
                  {t('keychain.generator.title', { defaultValue: 'Password generator' })}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setImportExportOpen(true)}>
                  <Upload className="size-3.5" />
                  {t('keychain.import.title', { defaultValue: 'Import' })}
                </Button>
              </div>
            </EmptyContent>
          </Empty>
        )}
      </section>
      {dialogs}
    </div>
  );
}
