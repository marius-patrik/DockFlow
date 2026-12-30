import { cn } from 'cn';
import { Dices, Folder, Link2, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AppSearchInput } from '@/components/AppSearchInput';
import { isUnauthorized } from '@/components/is-unauthorized';
import { AutoLockCountdown } from '@/components/keychain/auto-lock-countdown';
import { countKeychainCategory } from '@/components/keychain/count-keychain-category';
import { draftFromItem } from '@/components/keychain/draft-from-item';
import {
  ITEM_TYPE_ICONS,
  ItemTypeIcon,
  Key,
  Plus,
  ShieldCheck,
  SquarePen,
  Upload,
} from '@/components/keychain/icon';
import { ItemEditor } from '@/components/keychain/item-editor';
import { ItemView } from '@/components/keychain/item-view';
import { KeychainDialogs } from '@/components/keychain/keychain-dialogs';
import { KeychainSidebar } from '@/components/keychain/keychain-sidebar';
import { LockScreen } from '@/components/keychain/lock-screen';
import { WatchtowerSummary } from '@/components/keychain/watchtower-summary';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { SignInRequired } from '@/components/sign-in-required';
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
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { vaultHealth } from '@/lib/keychain-guidance/vault-health';
import type { LoginPayload, VaultItemRecord } from '@/lib/keychain-types';
import type { KeychainCategory } from '@/lib/keychain-vault';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';
import { ServiceKeysSection } from './KeychainPanel/service-keys-section';
import { useKeychainPanel } from './KeychainPanel/use-keychain-panel';

/**
 * Keychain panel: zero-knowledge password manager.
 *
 * Sidebar (categories/folders, shell-surface like Agent/Database) + item
 * list + detail editor. Tools live in the titlebar via toolbar
 * contributions; search state lives in `useKeychainSearch` so the omnibar
 * contribution can drive the same filter (see integration notes). The
 * vault key + decrypted payloads exist only in memory while unlocked.
 */
export function KeychainPanel() {
  const showSearchInput = useAppSearchInputVisible();
  const [showServiceKeys, setShowServiceKeys] = useState(false);
  const core = useKeychainPanel();
  const {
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
  } = core;
  // Selected-item tools live in the global toolbar focus layer
  // (PanelToolbar fallback when not placed), not a detail header row.
  useToolbarFocus(
    selected && selectedRecord && !draft
      ? {
          panelId: 'keychain',
          key: `keychain:${selectedRecord.id}`,
          type: 'vault item',
          label: selectedRecord.title,
          actions: [
            {
              id: 'keychain.favourite',
              label: selectedRecord.favourite
                ? t('keychain.unfavourite', { defaultValue: 'Remove favourite' })
                : t('keychain.favourite', { defaultValue: 'Favourite' }),
              icon: Star,
              checked: selectedRecord.favourite,
              onSelect: () => void toggleFavourite(selectedRecord),
            },
            ...(selectedRecord.type === 'login'
              ? [
                  {
                    id: 'keychain.check-breach',
                    label: t('keychain.hibp.check', { defaultValue: 'Check breach' }),
                    icon: ShieldCheck,
                    onSelect: () => void checkBreaches([selected]),
                  },
                ]
              : []),
            ...(selectedRecord.trashedAt
              ? [
                  {
                    id: 'keychain.restore',
                    label: t('keychain.restore', { defaultValue: 'Restore' }),
                    icon: RotateCcw,
                    onSelect: () => void trashOrRestore(selectedRecord),
                  },
                  {
                    id: 'keychain.delete-forever',
                    label: t('keychain.deleteForever', { defaultValue: 'Delete forever' }),
                    icon: Trash2,
                    destructive: true,
                    onSelect: () =>
                      confirmDestructiveEnabled()
                        ? setDeleteTarget(selectedRecord)
                        : fireAndForget(
                            'delete keychain item forever',
                            deleteForever(selectedRecord),
                          ),
                  },
                ]
              : [
                  {
                    id: 'keychain.share',
                    label: t('keychain.shareItem', { defaultValue: 'Share with expiry' }),
                    icon: Link2,
                    onSelect: () => void shareSelected(),
                  },
                  {
                    id: 'keychain.edit',
                    label: t('keychain.edit', { defaultValue: 'Edit' }),
                    icon: SquarePen,
                    onSelect: () => setDraft(draftFromItem(selected)),
                  },
                  {
                    id: 'keychain.trash',
                    label: t('keychain.moveToTrash', { defaultValue: 'Move to trash' }),
                    icon: Trash2,
                    destructive: true,
                    onSelect: () => void trashOrRestore(selectedRecord),
                  },
                ]),
          ],
        }
      : null,
  );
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
      undoImport={undoImport}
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
      <Button
        variant="row"
        size="sm"
        key={record.id}
        type="button"
        {...ctxAttrs('keychain-item', { id: record.id, label: record.title })}
        onClick={() => {
          setShowServiceKeys(false);
          setSelectedId(record.id);
          setDraft(null);
        }}
        className={cn(
          'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)',
          selectedId === record.id &&
            'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)',
        )}
      >
        <Icon className="size-4" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{record.title}</span>
          {subtitle ? (
            <span className="block truncate text-caption text-(--shell-foreground)/50">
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
      </Button>
    );
  };

  return (
    <div className="flex h-full bg-(--main-background)">
      {sidebarOpen ? (
        <KeychainSidebar
          records={records}
          search={search}
          newItem={newItem}
          lock={lock}
          serviceKeysActive={showServiceKeys}
          onServiceKeys={() => setShowServiceKeys(true)}
          onNavigate={() => setShowServiceKeys(false)}
        />
      ) : null}

      <section className="flex w-72 shrink-0 flex-col border-e border-border">
        <div className="shrink-0 p-2 pb-1">
          {showSearchInput || search.query ? (
            <AppSearchInput
              value={search.query}
              onValueChange={search.setQuery}
              placeholder={t('keychain.searchPlaceholder', { defaultValue: 'Search vault…' })}
            />
          ) : null}
          <AutoLockCountdown deadlineMs={autoLockDeadline} />
          <WatchtowerSummary
            health={vaultHealth(
              items
                .filter((item) => item.record.type === 'login')
                .map((item) => {
                  const payload = item.payload as LoginPayload;
                  return {
                    id: item.record.id,
                    password: payload.password,
                    hasTotp: payload.totp !== null,
                    trashed: item.record.trashedAt !== null,
                  };
                }),
              breachCounts,
            )}
          />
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
                fireAndForget(
                  'empty keychain trash',
                  client.keychain.items.emptyTrash.mutate().then(() => refresh()),
                );
              }}
            >
              <Trash2 className="size-3.5" />
              {t('keychain.emptyTrash', { defaultValue: 'Empty trash' })}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        {showServiceKeys ? (
          <ServiceKeysSection />
        ) : draft ? (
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
              onCheckBreach={checkPasswordBreach}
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
                (breachCounts[selectedRecord.id] ?? 0) > 0 ? (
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
            </div>
            <ItemView
              item={selected}
              clipboardClearSeconds={clipboardClearSeconds}
              onAdvanceHotp={advanceHotp}
            />
            {shares.filter((share) => share.itemId === selectedRecord.id).length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">
                  {t('keychain.sharesTitle', { defaultValue: 'Share links' })}
                </h3>
                {shares
                  .filter((share) => share.itemId === selectedRecord.id)
                  .map((share) => (
                    <div key={share.id} className="flex items-center gap-2 text-sm">
                      <Badge variant={share.status === 'active' ? 'secondary' : 'outline'}>
                        {share.status}
                      </Badge>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {t('keychain.shareExpires', {
                          defaultValue: 'Expires {{expiry}} · {{views}} views',
                          expiry: formatAbsoluteDateTime(
                            share.expiresAt,
                            getAccountLocale().locale,
                            getAccountLocale().timeZone,
                          ),
                          views: share.viewCount,
                        })}
                      </span>
                      {share.status === 'active' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void revokeShare(share.id)}
                        >
                          {t('keychain.shareRevoke', { defaultValue: 'Revoke' })}
                        </Button>
                      ) : null}
                    </div>
                  ))}
              </div>
            ) : null}
            <p className="text-caption text-muted-foreground">
              {t('keychain.updatedAt', {
                defaultValue: 'Updated {{date}}',
                date: formatAbsoluteDateTime(
                  selectedRecord.updatedAt,
                  getAccountLocale().locale,
                  getAccountLocale().timeZone,
                ),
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
