import {
  KEYCHAIN_ITEM_TYPES,
  type KeychainItemType,
  type VaultItemRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import type {
  KeychainCategory,
  useKeychainSearch,
} from '@dockflow/plugin-keychain/functions/keychain-vault';
import { cn } from 'cn';
import { KeyRound, Trash2 } from 'lucide-react';
import type React from 'react';
import { useTranslation } from 'react-i18next';
import { countKeychainCategory } from '@/components/keychain/count-keychain-category';
import {
  FolderOpen,
  Heart,
  ItemTypeIcon,
  LayoutGrid,
  Lock,
  Plus,
} from '@/components/keychain/icon';
import { TYPE_LABELS } from '@/components/keychain/type-labels';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface KeychainSidebarProps {
  records: VaultItemRecord[];
  search: ReturnType<typeof useKeychainSearch>;
  newItem: (type: KeychainItemType) => void;
  lock: () => void;
  serviceKeysActive?: boolean;
  onServiceKeys?: () => void;
  onNavigate?: () => void;
}

export function KeychainSidebar({
  records,
  search,
  newItem,
  lock,
  serviceKeysActive,
  onServiceKeys,
  onNavigate,
}: KeychainSidebarProps) {
  const { t } = useTranslation();
  const categoryRow = (category: KeychainCategory, label: string, icon: React.ReactNode) => (
    <Button
      variant="row"
      size="sm"
      key={category}
      type="button"
      onClick={() => {
        onNavigate?.();
        search.setCategory(category);
      }}
      className={cn(
        'flex h-7 w-full items-center gap-2 rounded-md px-2 text-start text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)',
        search.category === category &&
          'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-caption text-(--shell-foreground)/50">
        {countKeychainCategory(records, category)}
      </span>
    </Button>
  );
  return (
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
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-6"
            onClick={lock}
            aria-label={t('keychain.lockNow', { defaultValue: 'Lock vault' })}
          >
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
        <Button
          variant="row"
          size="sm"
          type="button"
          onClick={() => onServiceKeys?.()}
          className={cn(
            'flex h-7 w-full items-center gap-2 rounded-md px-2 text-start text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground)',
            serviceKeysActive && 'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)',
          )}
        >
          <KeyRound className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            {t('keychain.serviceKeys.title', { defaultValue: 'Service keys' })}
          </span>
        </Button>
        {categoryRow(
          'trash',
          t('keychain.category.trash', { defaultValue: 'Trash' }),
          <Trash2 className="size-4 shrink-0" />,
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t border-border px-2.5 py-1.5 text-caption text-(--shell-foreground)/60">
        <span className="size-2 shrink-0 rounded-full bg-[var(--success)]" />
        <span className="min-w-0 flex-1 truncate">
          {t('keychain.statusUnlocked', {
            defaultValue: 'Vault unlocked · {{count}} items',
            count: countKeychainCategory(records, 'all'),
          })}
        </span>
      </div>
    </aside>
  );
}
