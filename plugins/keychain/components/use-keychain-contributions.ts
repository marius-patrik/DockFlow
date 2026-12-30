import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@dockflow/lib/clipboard';
import { useContextActions } from '@dockflow/lib/context-target';
import { useKeyCommand } from '@dockflow/lib/keybindings';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { confirmDestructiveEnabled } from '@dockflow/lib/settings';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import {
  type DecryptedItem,
  KEYCHAIN_ITEM_TYPES,
  type KeychainItemType,
  type VaultItemRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import type { useKeychainSearch } from '@dockflow/plugin-keychain/functions/keychain-vault';
import { Dices, RotateCcw, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Download,
  ITEM_TYPE_ICONS,
  Key,
  Lock,
  LockKeyhole,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  SquarePen,
  Upload,
} from './icon';
import type { ItemDraft } from './item-editor';
import { TYPE_LABELS } from './type-labels';

export interface KeychainContributionsProps {
  unlocked: boolean;
  records: VaultItemRecord[];
  items: DecryptedItem[];
  search: ReturnType<typeof useKeychainSearch>;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  newItem: (type: KeychainItemType) => void;
  lock: () => void;
  checkBreaches: (targets: DecryptedItem[]) => Promise<void>;
  handleRotateRecovery: () => Promise<void>;
  toggleFavourite: (record: VaultItemRecord) => Promise<void>;
  trashOrRestore: (record: VaultItemRecord) => Promise<void>;
  deleteForever: (record: VaultItemRecord) => Promise<void>;
  setSelectedId: (id: string | null) => void;
  setDraft: (draft: ItemDraft | null) => void;
  setDeleteTarget: (record: VaultItemRecord | null) => void;
  setGeneratorOpen: (open: boolean) => void;
  setImportExportOpen: (open: boolean) => void;
  setChangePasswordOpen: (open: boolean) => void;
  deleteVault: () => Promise<void>;
}

/** Toolbar, context-menu, keybinding and omnibar contributions for the
 * Keychain panel (ADR-0026 hook systems; no in-panel toolbar). */
export function useKeychainContributions(props: KeychainContributionsProps) {
  const { t } = useTranslation();
  const {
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
  } = props;

  const newItemSubmenu = KEYCHAIN_ITEM_TYPES.map((type) => ({
    id: `keychain.new.${type}`,
    label: t(TYPE_LABELS[type].key, { defaultValue: TYPE_LABELS[type].fallback }),
    icon: ITEM_TYPE_ICONS[type],
    disabled: !unlocked || type === 'passkey',
    onSelect: () => newItem(type),
  }));

  useContextActions(['keychain-item'], (target) => {
    const record = records.find((entry) => entry.id === target.payload.id);
    if (!record) return null;
    return [
      {
        id: 'keychain.open',
        label: t('keychain.open', { defaultValue: 'Open' }),
        onSelect: () => {
          setSelectedId(record.id);
          setDraft(null);
        },
      },
      {
        id: 'keychain.favourite',
        label: record.favourite
          ? t('keychain.unfavourite', { defaultValue: 'Remove favourite' })
          : t('keychain.favourite', { defaultValue: 'Favourite' }),
        onSelect: () => void toggleFavourite(record),
      },
      ...(record.username
        ? [
            {
              id: 'keychain.copy-username',
              label: 'Copy username',
              onSelect: () =>
                void writeClipboardText(record.username, { source: 'Keychain username' }),
            },
          ]
        : []),
      ...(record.trashedAt
        ? [
            {
              id: 'keychain.restore',
              label: t('keychain.restore', { defaultValue: 'Restore' }),
              icon: RotateCcw,
              separatorBefore: true,
              onSelect: () => void trashOrRestore(record),
            },
            {
              id: 'keychain.delete-forever',
              label: t('keychain.deleteForever', { defaultValue: 'Delete forever' }),
              icon: Trash2,
              destructive: true,
              onSelect: () =>
                confirmDestructiveEnabled()
                  ? setDeleteTarget(record)
                  : fireAndForget('delete keychain record forever', deleteForever(record)),
            },
          ]
        : [
            {
              id: 'keychain.trash',
              label: t('keychain.moveToTrash', { defaultValue: 'Move to trash' }),
              icon: Trash2,
              destructive: true,
              separatorBefore: true,
              onSelect: () => void trashOrRestore(record),
            },
          ]),
    ];
  });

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
          {
            id: 'keychain.delete-vault',
            label: t('dataLoss.deleteVaultAction'),
            icon: Trash2,
            destructive: true,
            disabled: !unlocked,
            separatorBefore: true,
            onSelect: () => void deleteVault(),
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

  const keychainActive = () => getShellHost().activePanelId() === 'keychain';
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
}
