import {
  ClipboardList,
  Columns2,
  Command,
  FilePlus2,
  Info,
  Menu,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  Rows2,
  Save,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Database,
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
import { getFileTreeActions } from '@/components/FileTree';
import { ToolbarMenubarItems } from '@/components/toolbar-items';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Menubar, MenubarContent, MenubarMenu, MenubarTrigger } from '@/components/ui/menubar';
import { useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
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
import { bindingLabel, listCommands, useKeybindingsVersion } from '@/lib/keybindings';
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
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import {
  menubarIsVisible,
  parseMenubarConfig,
  parseMenubarVisibility,
  resolveMenubarMenus,
} from '@/lib/menubar-config';
import { useSetting } from '@/lib/settings';
import {
  mergeMenuItems,
  runActiveToolbarAction,
  type ToolbarAction,
  useActiveToolbarContributions,
} from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/**
 * The menubar shell element. Which menus render, in which order and
 * under which label is menubar layer data (general.menubar +
 * general.menubarVisibility, src/lib/menubar-config.ts); profiles
 * ship different data, never different menubar code.
 */

const SECONDARY_PANEL_ICONS = {
  bottom: PanelBottom,
  right: PanelRight,
  left: PanelLeft,
  top: PanelTop,
};

function openPalette() {
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}

export function MenubarElement() {
  const { toggleSidebar } = useSidebar();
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
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const menubarConfig = parseMenubarConfig(useSetting('general.menubar'));
  const menubarVisibility = parseMenubarVisibility(useSetting('general.menubarVisibility'));
  const [altRevealed, setAltRevealed] = useState(false);
  useEffect(() => {
    if (menubarVisibility !== 'toggle') {
      setAltRevealed(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt' && !event.repeat) setAltRevealed((revealed) => !revealed);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menubarVisibility]);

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
      shortcut: '⌘X',
      separatorBefore: true,
      onSelect: () => {
        const editable = getLastEditable();
        const text = selectionTextIn(editable);
        if (editable && text && !isReadOnlyEditable(editable)) {
          editable.focus();
          if (!document.execCommand('cut')) {
            void writeClipboardText(text, { source: 'Cut' }).then(() =>
              insertIntoEditable(editable, { text: '' }),
            );
          }
        }
      },
    },
    {
      id: 'edit.copy',
      label: 'Copy',
      shortcut: '⌘C',
      onSelect: () => {
        const text = selectionTextIn(getLastEditable());
        if (text) void writeClipboardText(text, { source: 'Copy' });
      },
    },
    {
      id: 'edit.paste',
      label: 'Paste',
      shortcut: '⌘V',
      onSelect: () => {
        const editable = getLastEditable();
        if (!editable || isReadOnlyEditable(editable)) return;
        void readClipboardPayload().then((payload) => {
          if (payload) insertIntoEditable(editable, payload);
        });
      },
    },
    {
      id: 'edit.select-all',
      label: 'Select all',
      shortcut: '⌘A',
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
      id: 'view.reset-layout',
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      onSelect: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
  ];

  const fileItems = mergeMenuItems(fileGlobals, contributions.menus.file);
  const editItems = mergeMenuItems(editGlobals, contributions.menus.edit);
  const viewItems = mergeMenuItems(viewGlobals, contributions.menus.view);
  const panelMenu = contributions.menus.panel;

  // Every menu the shell can offer; which of them render, in which
  // order and under which label is menubar layer data
  // (general.menubar, src/lib/menubar-config.ts) — profiles ship
  // different data, never different menubar code.
  const editItem = (id: string, as: string) => {
    const item = editItems.find((entry) => entry.id === id);
    return item ? [{ ...item, id: as, separatorBefore: false }] : [];
  };
  const panelsSubmenu: ToolbarAction = {
    id: 'go.panels',
    label: 'Panels',
    icon: LayoutGrid,
    submenu: PANEL_IDS.map((id) => ({
      id: `go.panel.${id}`,
      label: panelTitle(id),
      checked: activePanelId === id,
      onSelect: () => openPanel(id),
    })),
  };
  const availableMenus = [
    {
      id: 'file',
      label: 'File',
      items: [
        ...fileItems,
        {
          id: 'file.settings',
          label: 'Settings',
          icon: Settings,
          shortcut: bindingLabel('general.settings'),
          separatorBefore: true,
          onSelect: () => openPanel('settings'),
        },
      ],
    },
    { id: 'edit', label: 'Edit', items: editItems },
    {
      id: 'selection',
      label: 'Selection',
      items: [
        ...editItem('edit.select-all', 'selection.select-all'),
        ...editItem('edit.copy', 'selection.copy'),
        ...editItem('edit.cut', 'selection.cut'),
        ...editItem('edit.paste', 'selection.paste'),
      ],
    },
    { id: 'view', label: 'View', items: viewItems },
    {
      id: 'go',
      label: 'Go',
      items: [
        {
          id: 'go.file',
          label: 'Go to file…',
          icon: Search,
          shortcut: bindingLabel('palette.open'),
          onSelect: openPalette,
        },
        panelsSubmenu,
      ],
    },
    {
      id: 'run',
      label: 'Run',
      items: [
        {
          id: 'run.sql',
          label: 'Run SQL',
          icon: Database,
          shortcut: bindingLabel('db.run-sql'),
          onSelect: () => {
            if (!runActiveToolbarAction('db.run-sql')) {
              toast.add({ title: 'Nothing to run', description: 'Open a database SQL tab first.' });
            }
          },
        },
        {
          id: 'run.terminal',
          label: 'Run in terminal',
          separatorBefore: true,
          onSelect: () => openPanel('terminal'),
        },
      ],
    },
    {
      id: 'terminal',
      label: 'Terminal',
      items: [
        {
          id: 'terminal.new',
          label: 'New terminal',
          onSelect: () => openPanel('terminal'),
        },
        {
          id: 'terminal.split-right',
          label: 'Split right',
          icon: Columns2,
          separatorBefore: true,
          onSelect: () => split('right'),
        },
        {
          id: 'terminal.split-below',
          label: 'Split below',
          icon: Rows2,
          onSelect: () => split('below'),
        },
      ],
    },
    {
      id: 'panel',
      label: panelMenu?.label ?? 'Panel',
      items: panelMenu?.items ?? [],
    },
    {
      id: 'window',
      label: 'Window',
      items: [
        {
          id: 'window.close',
          label: 'Close active panel',
          icon: X,
          shortcut: bindingLabel('window.close-panel'),
          onSelect: closeActivePanel,
        },
        {
          id: 'window.maximize',
          label: 'Maximize / restore',
          icon: Maximize2,
          shortcut: bindingLabel('window.maximize'),
          onSelect: maximizeActivePanel,
        },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        {
          id: 'help.shortcuts',
          label: 'Keyboard shortcuts',
          icon: Keyboard,
          onSelect: () => setShortcutsOpen(true),
        },
        {
          id: 'help.about',
          label: 'About Dockflow',
          icon: Info,
          onSelect: () => setAboutOpen(true),
        },
      ],
    },
  ];
  const menus = resolveMenubarMenus(menubarConfig, availableMenus);
  const menubarShown = menubarIsVisible(menubarVisibility, altRevealed);

  return (
    <>
      {menubarShown ? (
        <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
          {menubarVisibility === 'compact' ? (
            <MenubarMenu>
              <MenubarTrigger aria-label="Menu">
                <Menu className="size-4" />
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
          ) : (
            menus.map((menu) => (
              <MenubarMenu key={menu.id}>
                <MenubarTrigger>{menu.label}</MenubarTrigger>
                <MenubarContent className="max-h-[80vh] overflow-y-auto">
                  <ToolbarMenubarItems items={menu.items} />
                </MenubarContent>
              </MenubarMenu>
            ))
          )}
        </Menubar>
      ) : null}

      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dockflow</DialogTitle>
            <DialogDescription>
              Version 0.1.0 — desktop-style workspace built with Rsbuild, React, TypeScript, Tauri
              and Bun. Dockview panels, Monaco editor, xterm terminal, tRPC + PostgreSQL/Drizzle,
              Better Auth, shadcn/ui on Base UI.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAboutOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Shortcuts available across Dockflow.</DialogDescription>
          </DialogHeader>
          <ul className="grid max-h-[60vh] gap-2 overflow-y-auto text-sm">
            {listCommands()
              .filter((command) => bindingLabel(command.id))
              .map((command) => (
                <li key={command.id} className="flex items-center justify-between gap-4">
                  <span>{command.label}</span>
                  <Kbd>{bindingLabel(command.id)}</Kbd>
                </li>
              ))}
          </ul>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShortcutsOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
