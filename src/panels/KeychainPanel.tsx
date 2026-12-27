import { Dices, Folder, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Download,
  FolderOpen,
  Heart,
  ITEM_TYPE_ICONS,
  ItemTypeIcon,
  Key,
  LayoutGrid,
  Lock,
  LockKeyhole,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldCheck,
  SquarePen,
  Upload,
} from '@/components/keychain/icon';
import { ImportExportDialog } from '@/components/keychain/import-export';
import {
  draftFromItem,
  type ItemDraft,
  ItemEditor,
  ItemView,
} from '@/components/keychain/item-editor';
import { LockScreen } from '@/components/keychain/lock-screen';
import {
  PasskeyConfirmDialog,
  type PasskeyConfirmRequest,
} from '@/components/keychain/passkey-confirm';
import { PasswordGeneratorDialog } from '@/components/keychain/password-generator';
import { SaveLoginPrompt } from '@/components/keychain/save-login-prompt';
import { isUnauthorized, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { clearClipboardHistory } from '@/lib/clipboard';
import { useKeyCommand } from '@/lib/keybindings';
import {
  buildFillPayload,
  detectSaveCandidate,
  matchLoginsForHost,
  type SaveLoginCandidate,
} from '@/lib/keychain-autofill';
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
  createPasskeyCredential,
  getPasskeyAssertion,
  isKeychainBridgeMessage,
  KEYCHAIN_HOST_SOURCE,
  type PasskeyCreateRequest,
  type PasskeyGetRequest,
} from '@/lib/keychain-passkey';
import {
  type DecryptedItem,
  emptyPayload,
  KEYCHAIN_ITEM_TYPES,
  type KeychainItemType,
  type LoginPayload,
  type OtpPayload,
  type PasskeyPayload,
  type VaultItemRecord,
} from '@/lib/keychain-types';
import {
  type ImportedItem,
  type KeychainCategory,
  type KeychainClient,
  useKeychainSearch,
  useVaultStore,
} from '@/lib/keychain-vault';
import { useOmnibarContribution } from '@/lib/omnibar';
import { confirmDestructiveEnabled, getSettingsValues, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPCClient } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

/**
 * Keychain panel: zero-knowledge password manager.
 *
 * Sidebar (categories/folders, shell-surface like Chat/Database) + item
 * list + detail editor. Tools live in the titlebar via toolbar
 * contributions; search state lives in `useKeychainSearch` so the omnibar
 * contribution can drive the same filter (see integration notes). The
 * vault key + decrypted payloads exist only in memory while unlocked.
 */

const TYPE_LABELS: Record<KeychainItemType, { key: string; fallback: string }> = {
  login: { key: 'keychain.type.login', fallback: 'Logins' },
  passkey: { key: 'keychain.type.passkey', fallback: 'Passkeys' },
  otp: { key: 'keychain.type.otp', fallback: 'One-time codes' },
  card: { key: 'keychain.type.card', fallback: 'Cards' },
  identity: { key: 'keychain.type.identity', fallback: 'Identities' },
  note: { key: 'keychain.type.note', fallback: 'Secure notes' },
  key: { key: 'keychain.type.key', fallback: 'API / SSH keys' },
};

export function KeychainPanel() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = useSession();
  // Cast until `keychain: keychainRouter` is wired into server/trpc.ts;
  // KeychainClient mirrors the router shape exactly (integration notes).
  const client = useTRPCClient() as unknown as KeychainClient;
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
    (key: Uint8Array) => {
      const state = useVaultStore.getState();
      state.unlock(key, decryptAll(key, state.records));
      setLockError('');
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
    setBusy(true);
    setProgress(0);
    setLockError('');
    try {
      const key = await unlockVault(vault, password, setProgress);
      finishUnlock(key);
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
      store.upsertItem({ record, payload: draft.payload });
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
      const key = useVaultStore.getState().vaultKey;
      if (!key) return;
      const record = await client.keychain.items.update.mutate({
        id: item.record.id,
        encryptedPayload: encryptItemPayload(key, item.record.id, item.record.type, payload),
      });
      useVaultStore.getState().upsertItem({ record, payload });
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
    const updated = await client.keychain.items.update.mutate({
      id: record.id,
      favourite: !record.favourite,
    });
    const item = items.find((entry) => entry.record.id === record.id);
    if (item) store.upsertItem({ record: updated, payload: item.payload });
    else store.setRecords(records.map((entry) => (entry.id === record.id ? updated : entry)));
  };

  const trashOrRestore = async (record: VaultItemRecord) => {
    const updated = record.trashedAt
      ? await client.keychain.items.restore.mutate({ id: record.id })
      : await client.keychain.items.trash.mutate({ id: record.id });
    const item = items.find((entry) => entry.record.id === record.id);
    if (item) store.upsertItem({ record: updated, payload: item.payload });
    else store.setRecords(records.map((entry) => (entry.id === record.id ? updated : entry)));
    if (!record.trashedAt && selectedId === record.id) setSelectedId(null);
  };

  const deleteForever = async (record: VaultItemRecord) => {
    setDeleteTarget(null);
    await client.keychain.items.deleteForever.mutate({ id: record.id });
    store.removeItem(record.id);
    if (selectedId === record.id) setSelectedId(null);
  };

  const importItems = useCallback(
    async (imported: ImportedItem[]): Promise<number> => {
      const key = useVaultStore.getState().vaultKey;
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
        state.unlock(state.vaultKey, decryptAll(state.vaultKey, state.records));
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

  // --- browser bridge (passkey / autofill / save-login) -------------------------

  const [passkeyPending, setPasskeyPending] = useState<{
    confirm: PasskeyConfirmRequest;
    respond: (ok: boolean, result?: unknown, error?: string) => void;
  } | null>(null);
  const [saveCandidate, setSaveCandidate] = useState<{
    candidate: SaveLoginCandidate;
    respond: (ok: boolean, result?: unknown, error?: string) => void;
  } | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isKeychainBridgeMessage(event.data)) return;
      const { id, kind, request } = event.data;
      const respond = (ok: boolean, result?: unknown, error?: string) => {
        (event.source as Window | null)?.postMessage(
          { source: KEYCHAIN_HOST_SOURCE, id, ok, result, error },
          { targetOrigin: event.origin },
        );
      };
      const state = useVaultStore.getState();
      const isUnlocked = state.status === 'unlocked' && state.vaultKey !== null;

      if (kind === 'passkey-create') {
        const createRequest = request as PasskeyCreateRequest;
        setPasskeyPending({
          confirm: { kind: 'create', origin: event.origin, request: createRequest },
          respond,
        });
      } else if (kind === 'passkey-get') {
        const getRequest = request as PasskeyGetRequest;
        const match = state.items.find(
          (item) =>
            item.record.type === 'passkey' &&
            (item.payload as PasskeyPayload).rpId === getRequest.rpId &&
            (getRequest.allowCredentialIds.length === 0 ||
              getRequest.allowCredentialIds.includes(
                (item.payload as PasskeyPayload).credentialId,
              )),
        );
        if (!match && isUnlocked) {
          respond(false, undefined, 'No passkey for this site');
          return;
        }
        setPasskeyPending({
          confirm: {
            kind: 'get',
            origin: event.origin,
            request: getRequest,
            accountLabel: match
              ? (match.payload as PasskeyPayload).userName || match.record.title
              : getRequest.rpId,
          },
          respond,
        });
      } else if (kind === 'autofill-request') {
        const { host, itemId } = request as { host: string; itemId?: string };
        if (!isUnlocked) {
          respond(false, undefined, 'Vault is locked');
          return;
        }
        if (itemId) {
          const item = state.items.find((entry) => entry.record.id === itemId);
          if (!item) respond(false, undefined, 'Item not found');
          else respond(true, buildFillPayload(item));
        } else {
          respond(
            true,
            matchLoginsForHost(state.items, host).map((item) => ({
              id: item.record.id,
              title: item.record.title,
              username: item.record.username,
            })),
          );
        }
      } else if (kind === 'save-login') {
        const { host, username, password } = request as {
          host: string;
          username: string;
          password: string;
        };
        if (!isUnlocked) {
          respond(false, undefined, 'Vault is locked');
          return;
        }
        const candidate = detectSaveCandidate(state.items, host, username, password);
        if (!candidate) respond(true, { saved: false, reason: 'already-stored' });
        else setSaveCandidate({ candidate, respond });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const approvePasskey = async () => {
    if (!passkeyPending || !vaultKey) return;
    const { confirm, respond } = passkeyPending;
    setPasskeyPending(null);
    try {
      if (confirm.kind === 'create') {
        const result = await createPasskeyCredential(confirm.request);
        const itemId = crypto.randomUUID();
        const record = await client.keychain.items.create.mutate({
          id: itemId,
          type: 'passkey',
          title: confirm.request.rpName || confirm.request.rpId,
          username: confirm.request.userName,
          urls: [`https://${confirm.request.rpId}`],
          folder: '',
          tags: [],
          favourite: false,
          encryptedPayload: encryptItemPayload(vaultKey, itemId, 'passkey', result.payload),
        });
        store.upsertItem({ record, payload: result.payload });
        const { payload: _payload, ...publicResult } = result;
        respond(true, publicResult);
      } else {
        const match = items.find(
          (item) =>
            item.record.type === 'passkey' &&
            (item.payload as PasskeyPayload).rpId === confirm.request.rpId &&
            (confirm.request.allowCredentialIds.length === 0 ||
              confirm.request.allowCredentialIds.includes(
                (item.payload as PasskeyPayload).credentialId,
              )),
        );
        if (!match) throw new Error('No passkey for this site');
        const payload = match.payload as PasskeyPayload;
        const result = await getPasskeyAssertion(payload, confirm.request);
        await persistPayload(match, { ...payload, counter: result.counter });
        respond(true, result);
      }
    } catch (error) {
      respond(false, undefined, error instanceof Error ? error.message : 'Passkey failed');
    }
  };

  const saveFromPrompt = async (candidate: SaveLoginCandidate) => {
    const respond = saveCandidate?.respond;
    setSaveCandidate(null);
    if (!vaultKey) return;
    try {
      if (candidate.existingItemId) {
        const existing = items.find((item) => item.record.id === candidate.existingItemId);
        if (existing) {
          await persistPayload(existing, {
            ...(existing.payload as LoginPayload),
            password: candidate.password,
          });
        }
      } else {
        const id = crypto.randomUUID();
        const payload: LoginPayload = { password: candidate.password, notes: '', totp: null };
        const record = await client.keychain.items.create.mutate({
          id,
          type: 'login',
          title: candidate.host,
          username: candidate.username,
          urls: [`https://${candidate.host}`],
          folder: '',
          tags: [],
          favourite: false,
          encryptedPayload: encryptItemPayload(vaultKey, id, 'login', payload),
        });
        store.upsertItem({ record, payload });
      }
      respond?.(true, { saved: true });
    } catch (error) {
      respond?.(false, undefined, error instanceof Error ? error.message : 'Save failed');
    }
  };

  // --- toolbar + keybindings ------------------------------------------------------

  const newItemSubmenu = KEYCHAIN_ITEM_TYPES.map((type) => ({
    id: `keychain.new.${type}`,
    label: t(TYPE_LABELS[type].key, { defaultValue: TYPE_LABELS[type].fallback }),
    icon: ITEM_TYPE_ICONS[type],
    disabled: !unlocked || type === 'passkey',
    onSelect: () => newItem(type),
  }));

  useToolbarContributions('keychain', {
    menus: {
      panel: {
        label: t('keychain.title', { defaultValue: 'Keychain' }),
        items: [
          {
            id: 'keychain.new',
            label: t('keychain.newItem', { defaultValue: 'New item' }),
            icon: Plus,
            disabled: !unlocked,
            submenu: newItemSubmenu,
          },
          {
            id: 'keychain.generator',
            label: t('keychain.generator.title', { defaultValue: 'Password generator' }),
            icon: Dices,
            onSelect: () => setGeneratorOpen(true),
          },
          {
            id: 'keychain.check-breaches',
            label: t('keychain.hibp.checkAll', { defaultValue: 'Check passwords for breaches' }),
            icon: ShieldCheck,
            disabled: !unlocked,
            separatorBefore: true,
            onSelect: () => void checkBreaches(items),
          },
          {
            id: 'keychain.import',
            label: t('keychain.import.title', { defaultValue: 'Import' }),
            icon: Upload,
            disabled: !unlocked,
            onSelect: () => setImportExportOpen(true),
          },
          {
            id: 'keychain.export',
            label: t('keychain.export.title', { defaultValue: 'Export' }),
            icon: Download,
            disabled: !unlocked,
            onSelect: () => setImportExportOpen(true),
          },
          {
            id: 'keychain.change-password',
            label: t('keychain.changePassword', { defaultValue: 'Change vault password…' }),
            icon: Key,
            disabled: !unlocked,
            separatorBefore: true,
            onSelect: () => setChangePasswordOpen(true),
          },
          {
            id: 'keychain.rotate-recovery',
            label: t('keychain.recovery.rotate', { defaultValue: 'New recovery key…' }),
            icon: ShieldCheck,
            disabled: !unlocked,
            onSelect: () => void handleRotateRecovery(),
          },
          {
            id: 'keychain.lock',
            label: t('keychain.lockNow', { defaultValue: 'Lock vault' }),
            icon: Lock,
            disabled: !unlocked,
            separatorBefore: true,
            onSelect: lock,
          },
        ],
      },
    },
    actions: [
      {
        id: 'keychain.toggle-sidebar',
        label: sidebarOpen
          ? t('keychain.hideSidebar', { defaultValue: 'Hide categories sidebar' })
          : t('keychain.showSidebar', { defaultValue: 'Show categories sidebar' }),
        icon: sidebarOpen ? PanelLeftClose : PanelLeftOpen,
        onSelect: toggleSidebar,
      },
      {
        id: 'keychain.new',
        label: t('keychain.newItem', { defaultValue: 'New item' }),
        icon: SquarePen,
        disabled: !unlocked,
        onSelect: () => newItem('login'),
      },
      {
        id: 'keychain.lock',
        label: t('keychain.lockNow', { defaultValue: 'Lock vault' }),
        icon: Lock,
        disabled: !unlocked,
        onSelect: lock,
      },
    ],
    context: [
      {
        id: 'keychain.new',
        label: t('keychain.newItem', { defaultValue: 'New item' }),
        icon: Plus,
        disabled: !unlocked,
        submenu: newItemSubmenu,
      },
      {
        id: 'keychain.generator',
        label: t('keychain.generator.title', { defaultValue: 'Password generator' }),
        icon: Dices,
        onSelect: () => setGeneratorOpen(true),
      },
      {
        id: 'keychain.lock',
        label: t('keychain.lockNow', { defaultValue: 'Lock vault' }),
        icon: Lock,
        disabled: !unlocked,
        separatorBefore: true,
        onSelect: lock,
      },
    ],
    status: [
      {
        id: 'keychain.status',
        label: unlocked
          ? t('keychain.statusUnlocked', {
              defaultValue: 'Vault unlocked · {{count}} items',
              count: records.filter((record) => !record.trashedAt).length,
            })
          : t('keychain.statusLocked', { defaultValue: 'Vault locked' }),
        icon: unlocked ? LockKeyhole : Lock,
      },
    ],
  });

  const keychainActive = () => useAppStore.getState().activePanelId === 'keychain';
  useKeyCommand({
    id: 'keychain.lock',
    label: t('keychain.lockNow', { defaultValue: 'Lock vault' }),
    category: t('keychain.title', { defaultValue: 'Keychain' }),
    defaultBinding: 'mod+alt+l',
    handler: () => {
      if (keychainActive()) lock();
    },
  });
  useKeyCommand({
    id: 'keychain.new-item',
    label: t('keychain.newItem', { defaultValue: 'New item' }),
    category: t('keychain.title', { defaultValue: 'Keychain' }),
    defaultBinding: 'mod+alt+n',
    handler: () => {
      if (keychainActive()) newItem('login');
    },
  });
  useKeyCommand({
    id: 'keychain.generator',
    label: t('keychain.generator.title', { defaultValue: 'Password generator' }),
    category: t('keychain.title', { defaultValue: 'Keychain' }),
    defaultBinding: 'mod+alt+g',
    handler: () => {
      if (keychainActive()) setGeneratorOpen(true);
    },
  });

  // Omnibar: vault search while the keychain panel is active. Typing
  // drives the same list filter as the in-panel search box (mirror);
  // suggestions are matching items, selecting one opens it. Withdrawn
  // (null) while locked so item titles never surface in the shell.
  useOmnibarContribution(
    'keychain',
    unlocked
      ? {
          placeholder: t('omnibar.keychainPlaceholder', { defaultValue: 'Search vault…' }),
          modeLabel: t('keychain.title', { defaultValue: 'Keychain' }),
          icon: Key,
          value: search.query,
          onChange: search.setQuery,
          onSubmit: () => {
            const first = search.filtered[0];
            if (first) {
              setSelectedId(first.id);
              setDraft(null);
            }
          },
          suggestions: () =>
            search.filtered.slice(0, 12).map((record) => ({
              id: record.id,
              label: record.title,
              description: record.username || record.urls[0] || record.folder || undefined,
              icon: ITEM_TYPE_ICONS[record.type],
              onSelect: () => {
                setSelectedId(record.id);
                setDraft(null);
              },
            })),
          emptySuggestionsLabel: t('keychain.noMatches', { defaultValue: 'No matches' }),
        }
      : null,
  );

  // --- render ----------------------------------------------------------------------

  if (sessionPending || (loading && status === 'unknown')) {
    return <Skeleton className="m-4 h-40" />;
  }
  if (!session || isUnauthorized(loadError)) return <SignInRequired />;

  const dialogs = (
    <>
      <PasswordGeneratorDialog
        open={generatorOpen}
        onOpenChange={setGeneratorOpen}
        clipboardClearSeconds={clipboardClearSeconds}
      />
      <ImportExportDialog
        open={importExportOpen}
        onOpenChange={setImportExportOpen}
        vaultKey={vaultKey}
        items={items}
        onImport={importItems}
      />
      <PasskeyConfirmDialog
        pending={passkeyPending?.confirm ?? null}
        vaultUnlocked={unlocked}
        onApprove={() => void approvePasskey()}
        onDeny={() => {
          passkeyPending?.respond(false, undefined, 'User denied the request');
          setPasskeyPending(null);
        }}
      />
      <SaveLoginPrompt
        candidate={saveCandidate?.candidate ?? null}
        onSave={(candidate) => void saveFromPrompt(candidate)}
        onDismiss={() => {
          saveCandidate?.respond(true, { saved: false, reason: 'dismissed' });
          setSaveCandidate(null);
        }}
      />
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('keychain.deleteForeverTitle', { defaultValue: 'Delete forever?' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('keychain.deleteForeverDescription', {
                defaultValue: '“{{title}}” will be permanently deleted. This cannot be undone.',
                title: deleteTarget?.title ?? '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('keychain.cancel', { defaultValue: 'Cancel' })}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && void deleteForever(deleteTarget)}>
              {t('keychain.deleteForever', { defaultValue: 'Delete forever' })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('keychain.changePassword', { defaultValue: 'Change vault password' })}
            </DialogTitle>
            <DialogDescription>
              {t('keychain.changePasswordDescription', {
                defaultValue:
                  'Items stay encrypted under the same vault key; only its wrapping changes. Your recovery key keeps working.',
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">
                {t('keychain.newPassword', { defaultValue: 'New vault password' })}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">
                {t('keychain.create.confirm', { defaultValue: 'Confirm password' })}
              </Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={newPasswordConfirm}
                onChange={(event) => setNewPasswordConfirm(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePasswordOpen(false)}>
              {t('keychain.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              disabled={busy || newPassword.length < 10 || newPassword !== newPasswordConfirm}
              onClick={() => void handleChangePassword()}
            >
              {t('keychain.changePasswordSubmit', { defaultValue: 'Change password' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={rotatedRecoveryKey !== null}
        onOpenChange={(open) => !open && setRotatedRecoveryKey(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('keychain.recovery.saveTitle', { defaultValue: 'Save your recovery key' })}
            </DialogTitle>
            <DialogDescription>
              {t('keychain.recovery.rotatedDescription', {
                defaultValue:
                  'Your old recovery key no longer works. This new key is shown once — store it somewhere safe, offline.',
              })}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-center font-mono text-base tracking-wider break-all select-all">
            {rotatedRecoveryKey}
          </p>
          <DialogFooter>
            <Button onClick={() => setRotatedRecoveryKey(null)}>
              {t('keychain.close', { defaultValue: 'Close' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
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

  const counts = (category: KeychainCategory): number =>
    records.filter((record) => {
      if (category === 'trash') return record.trashedAt !== null;
      if (record.trashedAt !== null) return false;
      if (category === 'all') return true;
      if (category === 'favourites') return record.favourite;
      if (category.startsWith('folder:')) return record.folder === category.slice(7);
      return record.type === category;
    }).length;

  const categoryRow = (category: KeychainCategory, label: string, icon: React.ReactNode) => (
    <button
      key={category}
      type="button"
      onClick={() => search.setCategory(category)}
      className={cn(
        'flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)',
        search.category === category &&
          'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-[11px] text-(--shell-foreground)/50">{counts(category)}</span>
    </button>
  );

  const itemRow = (record: VaultItemRecord) => {
    const Icon = ITEM_TYPE_ICONS[record.type];
    const subtitle = record.username || record.urls[0] || '';
    const breach = breachCounts[record.id];
    return (
      <ContextMenu key={record.id}>
        <ContextMenuTrigger
          render={
            <button
              type="button"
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
          }
        />
        <ContextMenuContent>
          <ContextMenuItem
            onClick={() => {
              setSelectedId(record.id);
              setDraft(null);
            }}
          >
            {t('keychain.open', { defaultValue: 'Open' })}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void toggleFavourite(record)}>
            {record.favourite
              ? t('keychain.unfavourite', { defaultValue: 'Remove favourite' })
              : t('keychain.favourite', { defaultValue: 'Favourite' })}
          </ContextMenuItem>
          <ContextMenuSeparator />
          {record.trashedAt ? (
            <>
              <ContextMenuItem onClick={() => void trashOrRestore(record)}>
                <RotateCcw /> {t('keychain.restore', { defaultValue: 'Restore' })}
              </ContextMenuItem>
              <ContextMenuItem
                variant="destructive"
                onClick={() =>
                  confirmDestructiveEnabled() ? setDeleteTarget(record) : void deleteForever(record)
                }
              >
                <Trash2 /> {t('keychain.deleteForever', { defaultValue: 'Delete forever' })}
              </ContextMenuItem>
            </>
          ) : (
            <ContextMenuItem variant="destructive" onClick={() => void trashOrRestore(record)}>
              <Trash2 /> {t('keychain.moveToTrash', { defaultValue: 'Move to trash' })}
            </ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  return (
    <div className="flex h-full bg-(--main-background)">
      {sidebarOpen ? (
        <aside className="flex w-52 shrink-0 flex-col bg-(--shell-background) text-(--shell-foreground)">
          <div className="flex shrink-0 items-center gap-1 p-2 pb-1">
            <span className="min-w-0 flex-1 truncate px-0.5 text-xs font-medium text-(--shell-foreground)/70">
              {t('keychain.title', { defaultValue: 'Keychain' })}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-6"
                    aria-label={t('keychain.newItem', { defaultValue: 'New item' })}
                  />
                }
              >
                <Plus className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {KEYCHAIN_ITEM_TYPES.map((type) => (
                  <DropdownMenuItem
                    key={type}
                    disabled={type === 'passkey'}
                    onClick={() => newItem(type)}
                  >
                    <ItemTypeIcon type={type} />
                    {t(TYPE_LABELS[type].key, { defaultValue: TYPE_LABELS[type].fallback })}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Tip content={t('keychain.lockNow', { defaultValue: 'Lock vault' })}>
              <Button size="icon-sm" variant="ghost" className="size-6" onClick={lock}>
                <Lock className="size-3.5" />
              </Button>
            </Tip>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
            {categoryRow(
              'all',
              t('keychain.category.all', { defaultValue: 'All items' }),
              <LayoutGrid className="size-4" />,
            )}
            {categoryRow(
              'favourites',
              t('keychain.category.favourites', { defaultValue: 'Favourites' }),
              <Heart className="size-4" />,
            )}
            <p className="px-2.5 pt-3 pb-0.5 text-xs font-medium text-(--shell-foreground)/70">
              {t('keychain.category.types', { defaultValue: 'Types' })}
            </p>
            {KEYCHAIN_ITEM_TYPES.map((type) =>
              categoryRow(
                type,
                t(TYPE_LABELS[type].key, { defaultValue: TYPE_LABELS[type].fallback }),
                <ItemTypeIcon type={type} />,
              ),
            )}
            {search.folders.length > 0 ? (
              <>
                <p className="px-2.5 pt-3 pb-0.5 text-xs font-medium text-(--shell-foreground)/70">
                  {t('keychain.category.folders', { defaultValue: 'Folders' })}
                </p>
                {search.folders.map((folder) =>
                  categoryRow(`folder:${folder}`, folder, <FolderOpen className="size-4" />),
                )}
              </>
            ) : null}
            <p className="px-2.5 pt-3 pb-0.5 text-xs font-medium text-(--shell-foreground)/70">
              {t('keychain.category.other', { defaultValue: 'Other' })}
            </p>
            {categoryRow(
              'trash',
              t('keychain.category.trash', { defaultValue: 'Trash' }),
              <Trash2 className="size-4 shrink-0" />,
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 border-t border-border px-2.5 py-1.5 text-[11px] text-(--shell-foreground)/60">
            <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
            <span className="min-w-0 flex-1 truncate">
              {t('keychain.statusUnlocked', {
                defaultValue: 'Vault unlocked · {{count}} items',
                count: counts('all'),
              })}
            </span>
          </div>
        </aside>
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
                date: new Date(selectedRecord.updatedAt).toLocaleString(),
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
