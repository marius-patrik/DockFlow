import { getFileTreeActions } from '@dockflow/plugin-explorer/components/FileTree';
import { resolveMenuBarVisibility } from '@dockflow/plugin-preferences/functions/resolve-menu-bar-visibility';
import {
  CircleHelp,
  ClipboardList,
  Columns2,
  Command,
  FilePlus2,
  Info,
  Menu,
  PanelLeft,
  PanelRight,
  PictureInPicture2,
  Rows2,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FolderOpen,
  FolderPlus,
  Keyboard,
  LayoutGrid,
  Maximize2,
  Redo,
  RotateCcw,
  Search,
  Settings,
  Undo,
  X,
} from '@/components/AnimatedIcon';
import { ToolbarMenubarItems } from '@/components/toolbar-menubar-items';
import { Menubar, MenubarContent, MenubarMenu, MenubarTrigger } from '@/components/ui/menubar';
import { useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { bindingLabel } from '@/lib/binding-label';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import {
  getLastEditable,
  insertIntoEditable,
  isReadOnlyEditable,
  openClipboardManager,
  readClipboardPayload,
  selectAllIn,
  selectionTextIn,
  writeClipboardText,
} from '@/lib/clipboard';
import { contextualHelpTopic } from '@/lib/help/contextual-help';
import { hasUnseenWhatsNew } from '@/lib/help/has-unseen-whats-new';
import { LATEST_WHATS_NEW_DATE } from '@/lib/help/latest-whats-new-date';
import { loadWhatsNewSeenDate } from '@/lib/help/load-whats-new-seen-date';
import { WHATS_NEW_SEEN_KEY } from '@/lib/help/unseen-whats-new';
import { whatsNewBadgeAfterHelpOpen } from '@/lib/help/whats-new-badge-after-help-open';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  openPanel,
  PANEL_IDS,
  panelTitle,
  resetLayout,
  saveLayout,
  splitPanel,
  stepLayoutArrangement,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { mergeMenuItems } from '@/lib/merge-menu-items';
import type { ToolbarAction } from '@/lib/toolbar';
import { useActiveToolbarContributions } from '@/lib/use-active-toolbar-contributions';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { openPalette } from './open-palette';
import { SECONDARY_PANEL_ICONS } from './part-02';

export function MenubarElement() {
  const { t } = useTranslation();
  const { toggleSidebar } = useSidebar();
  // window.menuBarVisibility: classic / compact / toggle (Alt) / hidden.
  const menuBarVisibility = resolveMenuBarVisibility(useSetting('window.menuBarVisibility'));
  const [toggleShown, setToggleShown] = useState(false);
  useEffect(() => {
    if (menuBarVisibility !== 'toggle') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt' && !event.repeat && !event.ctrlKey && !event.metaKey) {
        setToggleShown((shown) => !shown);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuBarVisibility]);
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const activePanelId = useAppStore((state) => state.activePanelId);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const secondaryLocation = useAppStore((state) => state.secondaryLocation);
  const secondaryOpen = useAppStore((state) => state.secondaryOpen);
  const secondarySidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  const contributions = useActiveToolbarContributions();
  useKeybindingsVersion();
  const openHelp = (section: string) =>
    window.dispatchEvent(new CustomEvent('dockflow:help', { detail: section }));
  // On-update badge (§16): unseen what's-new entries badge the Help
  // menu item. First run seeds the seen date so only later updates
  // badge; opening What's new marks seen (HelpCenterDialog).
  const [whatsNewUnseen, setWhatsNewUnseen] = useState(() => {
    const seen = loadWhatsNewSeenDate();
    if (!seen) {
      try {
        writeScopedMirror(WHATS_NEW_SEEN_KEY, LATEST_WHATS_NEW_DATE);
      } catch {
        // Storage unavailable: no badge, no nag.
      }
      return false;
    }
    return hasUnseenWhatsNew(LATEST_WHATS_NEW_DATE, seen);
  });
  // Opening What's new marks entries seen; clear the badge now,
  // not on next reload.
  useEffect(() => {
    const onHelp = (event: Event) => {
      const section = (event as CustomEvent<string>).detail;
      setWhatsNewUnseen((unseen) => whatsNewBadgeAfterHelpOpen(unseen, section));
    };
    window.addEventListener('dockflow:help', onHelp);
    return () => window.removeEventListener('dockflow:help', onHelp);
  }, []);

  const newInFiles = (kind: 'file' | 'folder') => {
    openPanel('files');
    setTimeout(() => {
      const actions = getFileTreeActions();
      if (kind === 'file') actions?.newFile();
      else actions?.newFolder();
    }, 60);
  };
  const split = (direction: 'right' | 'below') => {
    if (!splitPanel(direction)) {
      toast.add({ title: 'Nothing to split', description: 'Panel is alone in its group.' });
    }
  };

  const fileGlobals: ToolbarAction[] = [
    {
      id: 'file.new-file',
      label: 'New file…',
      icon: FilePlus2,
      onSelect: () => newInFiles('file'),
    },
    {
      id: 'file.new-folder',
      label: 'New folder…',
      icon: FolderPlus,
      onSelect: () => newInFiles('folder'),
    },
    {
      id: 'file.open',
      label: 'Open file…',
      icon: FolderOpen,
      shortcut: bindingLabel('palette.open'),
      onSelect: openPalette,
    },
    {
      id: 'file.save',
      label: 'Save',
      icon: Save,
      shortcut: bindingLabel('file.save'),
      disabled: true,
      disabledReason: t('menuDisabled.save', {
        defaultValue: 'Nothing to save in this panel',
      }),
      separatorBefore: true,
    },
  ];
  const editGlobals: ToolbarAction[] = [
    {
      id: 'edit.undo',
      label: 'Undo',
      icon: Undo,
      shortcut: bindingLabel('edit.undo'),
      onSelect: () => document.execCommand('undo'),
    },
    {
      id: 'edit.redo',
      label: 'Redo',
      icon: Redo,
      shortcut: bindingLabel('edit.redo'),
      onSelect: () => document.execCommand('redo'),
    },
    {
      id: 'edit.cut',
      label: 'Cut',
      shortcut: bindingLabel('edit.cut') || '⌘X',
      separatorBefore: true,
      onSelect: () => {
        const editable = getLastEditable();
        const text = selectionTextIn(editable);
        if (editable && text && !isReadOnlyEditable(editable)) {
          editable.focus();
          if (!document.execCommand('cut')) {
            fireAndForget(
              'cut selection to clipboard',
              writeClipboardText(text, { source: 'Cut' }).then(() =>
                insertIntoEditable(editable, { text: '' }),
              ),
            );
          }
        }
      },
    },
    {
      id: 'edit.copy',
      label: 'Copy',
      shortcut: bindingLabel('edit.copy') || '⌘C',
      onSelect: () => {
        const text = selectionTextIn(getLastEditable());
        if (text) void writeClipboardText(text, { source: 'Copy' });
      },
    },
    {
      id: 'edit.paste',
      label: 'Paste',
      shortcut: bindingLabel('edit.paste') || '⌘V',
      onSelect: () => {
        const editable = getLastEditable();
        if (!editable || isReadOnlyEditable(editable)) return;
        fireAndForget(
          'paste clipboard payload into editable',
          readClipboardPayload().then((payload) => {
            if (payload) insertIntoEditable(editable, payload);
          }),
        );
      },
    },
    {
      id: 'edit.select-all',
      label: 'Select all',
      shortcut: bindingLabel('edit.select-all') || '⌘A',
      onSelect: () => selectAllIn(getLastEditable()),
    },
    {
      id: 'edit.clipboard-history',
      label: 'Clipboard history…',
      icon: ClipboardList,
      shortcut: bindingLabel('edit.clipboard-history'),
      separatorBefore: true,
      onSelect: openClipboardManager,
    },
    {
      id: 'edit.find',
      label: 'Find in files…',
      icon: Search,
      shortcut: bindingLabel('palette.open'),
      separatorBefore: true,
      onSelect: openPalette,
    },
    {
      id: 'edit.palette',
      label: 'Command palette',
      icon: Command,
      shortcut: bindingLabel('palette.open'),
      onSelect: openPalette,
    },
  ];
  const viewGlobals: ToolbarAction[] = [
    {
      id: 'view.toggle-sidebar',
      label: 'Toggle sidebar',
      icon: sidebarPosition === 'right' ? PanelRight : PanelLeft,
      shortcut: bindingLabel('view.toggle-sidebar'),
      onSelect: toggleSidebar,
    },
    {
      id: 'view.toggle-secondary-panel',
      label: `${secondaryOpen ? 'Hide' : 'Show'} secondary panel`,
      icon: SECONDARY_PANEL_ICONS[secondaryLocation],
      shortcut: bindingLabel('view.toggle-secondary-panel'),
      checked: secondaryOpen,
      onSelect: toggleSecondaryPanel,
    },
    {
      id: 'view.toggle-secondary-sidebar',
      label: `${secondarySidebarOpen ? 'Hide' : 'Show'} secondary sidebar`,
      icon: SECONDARY_PANEL_ICONS[secondarySidebarSide],
      shortcut: bindingLabel('view.toggle-secondary-sidebar'),
      checked: secondarySidebarOpen,
      onSelect: toggleSecondarySidebar,
    },
    {
      id: 'view.panels',
      label: 'Panels',
      icon: LayoutGrid,
      submenu: PANEL_IDS.map((id) => ({
        id: `view.panel.${id}`,
        label: panelTitle(id),
        checked: activePanelId === id,
        onSelect: () => openPanel(id),
      })),
    },
    {
      id: 'view.edit-shell-layout',
      label: 'Edit shell layout',
      icon: LayoutGrid,
      shortcut: bindingLabel('view.edit-shell-layout'),
      separatorBefore: true,
      checked: shellEditMode,
      onSelect: () => setShellEditMode(!shellEditMode),
    },
    {
      id: 'view.split-right',
      label: 'Split right',
      icon: Columns2,
      separatorBefore: true,
      onSelect: () => split('right'),
    },
    { id: 'view.split-below', label: 'Split below', icon: Rows2, onSelect: () => split('below') },
    { id: 'view.float', label: 'Float panel', icon: PictureInPicture2, onSelect: floatActivePanel },
    {
      id: 'view.maximize',
      label: 'Maximize / restore',
      icon: Maximize2,
      onSelect: maximizeActivePanel,
    },
    {
      id: 'view.save-layout',
      label: 'Save layout',
      icon: Save,
      separatorBefore: true,
      onSelect: () => {
        saveLayout();
        toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
      },
    },
    {
      id: 'view.previous-arrangement',
      label: 'Previous arrangement',
      icon: Undo,
      onSelect: () => {
        const position = stepLayoutArrangement(-1);
        toast.add({
          title: position
            ? `Arrangement ${position}`
            : 'Already at the oldest recorded arrangement',
        });
      },
    },
    {
      id: 'view.next-arrangement',
      label: 'Next arrangement',
      icon: Redo,
      onSelect: () => {
        const position = stepLayoutArrangement(1);
        toast.add({
          title: position
            ? `Arrangement ${position}`
            : 'Already at the newest recorded arrangement',
        });
      },
    },
    {
      id: 'view.reset-layout',
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      onSelect: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
  ];

  const fileItems: ToolbarAction[] = [
    ...mergeMenuItems(fileGlobals, contributions.menus.file),
    {
      id: 'file.settings',
      label: 'Preferences',
      icon: Settings,
      separatorBefore: true,
      onSelect: () => openPanel('settings'),
    },
  ];
  const editItems = mergeMenuItems(editGlobals, contributions.menus.edit);
  const viewItems = mergeMenuItems(viewGlobals, contributions.menus.view);
  const panelMenu = contributions.menus.panel;
  const windowItems: ToolbarAction[] = [
    { id: 'window.close-panel', label: 'Close active panel', icon: X, onSelect: closeActivePanel },
    {
      id: 'window.maximize-panel',
      label: 'Maximize / restore',
      icon: Maximize2,
      onSelect: maximizeActivePanel,
    },
  ];
  const helpItems: ToolbarAction[] = [
    {
      id: 'help.context',
      label: 'Help for this panel',
      icon: CircleHelp,
      disabled: !contextualHelpTopic(activePanelId),
      disabledReason: t('menuDisabled.helpPanel', {
        defaultValue: 'No help topic for this panel yet',
      }),
      onSelect: () => openHelp('context'),
    },
    {
      id: 'help.shortcuts',
      label: 'Keyboard shortcuts',
      icon: Keyboard,
      shortcut: bindingLabel('help.shortcuts') || undefined,
      onSelect: () => openHelp('shortcuts'),
    },
    { id: 'help.tour', label: 'Guided tour', icon: Info, onSelect: () => openHelp('tour') },
    {
      id: 'help.setup',
      label: 'Setup checklist',
      icon: ClipboardList,
      onSelect: () => openHelp('setup'),
    },
    {
      id: 'help.whats-new',
      label: whatsNewUnseen ? "What's new •" : "What's new",
      icon: Info,
      onSelect: () => openHelp('whats-new'),
    },
    {
      id: 'help.report',
      label: 'Report a problem',
      icon: Info,
      separatorBefore: true,
      onSelect: () => openHelp('report'),
    },
    { id: 'help.about', label: 'About Dockflow', icon: Info, onSelect: () => openHelp('about') },
  ];
  const menus: { id: string; label: string; items: ToolbarAction[] }[] = [
    { id: 'file', label: 'File', items: fileItems },
    { id: 'edit', label: 'Edit', items: editItems },
    { id: 'view', label: 'View', items: viewItems },
    ...(panelMenu ? [{ id: 'panel', label: panelMenu.label, items: panelMenu.items }] : []),
    { id: 'window', label: 'Window', items: windowItems },
    { id: 'help', label: 'Help', items: helpItems },
  ];

  // Hidden / toggle-off render nothing outside shell-layout edit mode,
  // where the classic row stays findable for configuring.
  if (
    !shellEditMode &&
    (menuBarVisibility === 'hidden' || (menuBarVisibility === 'toggle' && !toggleShown))
  ) {
    return null;
  }
  if (menuBarVisibility === 'compact' && !shellEditMode) {
    return (
      <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
        <MenubarMenu>
          <MenubarTrigger aria-label="Menu">
            <Menu />
          </MenubarTrigger>
          <MenubarContent>
            <ToolbarMenubarItems
              items={menus.map((menu) => ({
                id: `menubar.${menu.id}`,
                label: menu.label,
                submenu: menu.items,
              }))}
            />
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
    );
  }
  return (
    <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
      {menus.map((menu) => (
        <MenubarMenu key={menu.id}>
          <MenubarTrigger>{menu.label}</MenubarTrigger>
          <MenubarContent className="max-h-[80vh] overflow-y-auto">
            <ToolbarMenubarItems items={menu.items} />
          </MenubarContent>
        </MenubarMenu>
      ))}
    </Menubar>
  );
}
