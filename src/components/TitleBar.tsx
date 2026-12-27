import {
  Columns2,
  Command,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Info,
  Keyboard,
  LayoutGrid,
  Maximize2,
  PanelLeft,
  PictureInPicture2,
  Redo2,
  RotateCcw,
  Rows2,
  Save,
  Search,
  Settings,
  SquareArrowOutUpRight,
  Undo2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { getFileTreeActions } from '@/components/FileTree';
import { TitlebarLanguageMenu } from '@/components/LanguageMenu';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { HeaderOmnibar } from '@/components/Omnibar';
import { HeaderSettingsButton } from '@/components/SettingsButton';
import { Tip } from '@/components/Tip';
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
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from '@/components/ui/menubar';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import { bindingLabel, listCommands, useKeybindingsVersion } from '@/lib/keybindings';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  openPanel,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  popoutActivePanel,
  resetLayout,
  saveLayout,
  splitPanel,
} from '@/lib/layout';
import { mergeMenuItems, type ToolbarAction, useActiveToolbarContributions } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

function openSettings() {
  // The settings panel is registered by parallel work; guard until it lands.
  if ((PANEL_IDS as readonly string[]).includes('settings')) {
    openPanel('settings' as PanelId);
  } else {
    toast.add({ title: 'Settings panel is on its way' });
  }
}

export function TitleBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { toggleSidebar } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const contributions = useActiveToolbarContributions();
  useKeybindingsVersion();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const newInFiles = (kind: 'file' | 'folder') => {
    openPanel('files');
    // Give the explorer a tick to mount, then open its create dialog.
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
  const popout = () => {
    void popoutActivePanel().then((opened) => {
      if (!opened) toast.add({ title: 'Pop-out was blocked by the browser' });
    });
  };

  // Shell-global menu items; active-panel contributions merge into these
  // (same id replaces, e.g. the editor's file.save / edit.undo).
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
      onSelect: onOpenPalette,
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
      icon: Undo2,
      shortcut: bindingLabel('edit.undo'),
      onSelect: () => document.execCommand('undo'),
    },
    {
      id: 'edit.redo',
      label: 'Redo',
      icon: Redo2,
      shortcut: bindingLabel('edit.redo'),
      onSelect: () => document.execCommand('redo'),
    },
    {
      id: 'edit.find',
      label: 'Find in files…',
      icon: Search,
      shortcut: bindingLabel('palette.open'),
      separatorBefore: true,
      onSelect: onOpenPalette,
    },
    {
      id: 'edit.palette',
      label: 'Command palette',
      icon: Command,
      shortcut: bindingLabel('palette.open'),
      onSelect: onOpenPalette,
    },
  ];
  const viewGlobals: ToolbarAction[] = [
    {
      id: 'view.toggle-sidebar',
      label: 'Toggle sidebar',
      icon: PanelLeft,
      shortcut: bindingLabel('view.toggle-sidebar'),
      onSelect: toggleSidebar,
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
      id: 'view.split-right',
      label: 'Split right',
      icon: Columns2,
      separatorBefore: true,
      onSelect: () => split('right'),
    },
    { id: 'view.split-below', label: 'Split below', icon: Rows2, onSelect: () => split('below') },
    { id: 'view.float', label: 'Float panel', icon: PictureInPicture2, onSelect: floatActivePanel },
    { id: 'view.popout', label: 'Pop out panel', icon: SquareArrowOutUpRight, onSelect: popout },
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

  return (
    <header className="relative z-20 flex h-(--titlebar-height) shrink-0 items-center gap-2 border-b border-border bg-(--titlebar-background) px-2 text-(--titlebar-foreground) select-none">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-4" />
      <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <ToolbarMenubarItems items={fileItems} />
            <MenubarSeparator />
            <MenubarItem onClick={openSettings}>
              <Settings /> Settings
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent>
            <ToolbarMenubarItems items={editItems} />
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <ToolbarMenubarItems items={viewItems} />
          </MenubarContent>
        </MenubarMenu>

        {panelMenu ? (
          <MenubarMenu>
            <MenubarTrigger>{panelMenu.label}</MenubarTrigger>
            <MenubarContent className="max-h-[80vh] overflow-y-auto">
              <ToolbarMenubarItems items={panelMenu.items} />
            </MenubarContent>
          </MenubarMenu>
        ) : null}

        <MenubarMenu>
          <MenubarTrigger>Window</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={closeActivePanel}>
              <X /> Close active panel
            </MenubarItem>
            <MenubarItem onClick={maximizeActivePanel}>
              <Maximize2 /> Maximize / restore
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>Help</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={() => setShortcutsOpen(true)}>
              <Keyboard /> Keyboard shortcuts
            </MenubarItem>
            <MenubarItem onClick={() => setAboutOpen(true)}>
              <Info /> About Dockflow
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>

      <Separator orientation="vertical" className="h-4" />
      <LocationSwitcher />
      <HeaderOmnibar />
      <div className="ml-auto flex items-center gap-0.5">
        {contributions.actions.map((action) => (
          <Tip key={action.id} content={action.label} shortcut={action.shortcut}>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              disabled={action.disabled}
              aria-label={action.label}
              onClick={() => action.onSelect?.()}
            >
              {action.icon ? <action.icon className="size-4" /> : null}
            </Button>
          </Tip>
        ))}
        <TitlebarLanguageMenu />
        <HeaderSettingsButton />
      </div>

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
          <ul className="grid gap-2 text-sm">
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
    </header>
  );
}
