import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  Columns2,
  Command,
  FilePlus2,
  Info,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  PinOff,
  Rows2,
  Save,
} from 'lucide-react';
import { type ComponentType, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Database,
  FolderOpen,
  FolderPlus,
  GitBranch,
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
import { AccountMenu } from '@/components/AuthControls';
import { ClipboardButton } from '@/components/ClipboardManager';
import { getFileTreeActions } from '@/components/FileTree';
import { ShellLanguageMenu } from '@/components/LanguageMenu';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { ShellOmnibar } from '@/components/Omnibar';
import { PANEL_ICONS } from '@/components/panel-icons';
import { ShellSettingsButton } from '@/components/SettingsButton';
import { SidebarSection } from '@/components/SidebarSection';
import { Tip } from '@/components/Tip';
import { ToolbarMenubarItems } from '@/components/toolbar-items';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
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
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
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
  type PanelId,
  panelTitle,
  resetLayout,
  saveLayout,
  splitPanel,
  toggleSecondaryPanel,
} from '@/lib/layout';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import type { ShellElementInstance, ShellRegionId } from '@/lib/shell-layout';
import { mergeMenuItems, type ToolbarAction, useActiveToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Renderers for shell-layout elements (see lib/shell-layout.ts registry).
 * Each receives the region it was placed in and adapts: bars are horizontal
 * and compact, the sidebar stacks vertically with labels.
 */

export interface ShellElementProps {
  region: ShellRegionId;
  instance: ShellElementInstance;
}

function openPalette() {
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}

function MenubarElement() {
  const { toggleSidebar } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const activePanelId = useAppStore((state) => state.activePanelId);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const secondaryLocation = useAppStore((state) => state.secondaryLocation);
  const secondaryOpen = useAppStore((state) => state.secondaryOpen);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  const contributions = useActiveToolbarContributions();
  useKeybindingsVersion();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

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

  return (
    <>
      <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <ToolbarMenubarItems items={fileItems} />
            <MenubarSeparator />
            <MenubarItem onClick={() => openPanel('settings')}>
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

function ToolbarActionsElement({ region }: ShellElementProps) {
  const contributions = useActiveToolbarContributions();
  if (contributions.actions.length === 0) return null;
  return (
    <div className={`flex items-center gap-0.5 ${region === 'sidebar' ? 'flex-wrap' : ''}`}>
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
    </div>
  );
}

function PinnedListElement({ region }: ShellElementProps) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const changedCount = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const pinned = pinnedPanels.filter((id): id is PanelId =>
    (PANEL_IDS as readonly string[]).includes(id),
  );
  const setPinned = (next: string[]) => updateSettingsValues({ 'general.pinnedPanels': next });

  if (region !== 'sidebar') {
    return (
      <div className="flex items-center gap-0.5">
        {pinned.map((id) => {
          const Icon = PANEL_ICONS[id];
          return (
            <Tip key={id} content={panelTitle(id)}>
              <Button
                variant="ghost"
                size="icon"
                data-highlight-active={activePanelId === id || undefined}
                className={`relative size-7 ${activePanelId === id ? 'bg-accent text-accent-foreground' : ''}`}
                aria-label={panelTitle(id)}
                onClick={() => openPanel(id)}
              >
                <Icon size={16} animateOnHover />
                {id === 'git' && changedCount > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 rounded-full bg-primary px-1 text-[9px] leading-3 text-primary-foreground">
                    {changedCount}
                  </span>
                ) : panelIds.includes(id) ? (
                  <span className="absolute right-0.5 bottom-0.5 size-1 rounded-full bg-primary" />
                ) : null}
              </Button>
            </Tip>
          );
        })}
      </div>
    );
  }

  return (
    <SidebarGroup className="w-full min-w-0 shrink-0 p-0">
      <SidebarGroupLabel className="h-6 px-1.5">{t('pinned')}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {pinned.map((id) => {
            const Icon = PANEL_ICONS[id];
            return (
              <SidebarMenuItem key={id}>
                <ContextMenu>
                  <ContextMenuTrigger
                    render={
                      <SidebarMenuButton
                        className="h-7"
                        tooltip={panelTitle(id)}
                        isActive={activePanelId === id}
                        onClick={() => openPanel(id)}
                      >
                        <Icon size={16} animateOnHover />
                        <span className="min-w-0 truncate">{panelTitle(id)}</span>
                      </SidebarMenuButton>
                    }
                  />
                  <ContextMenuContent>
                    <ContextMenuItem onClick={() => openPanel(id)}>Open</ContextMenuItem>
                    <ContextMenuItem
                      onClick={() => setPinned(pinnedPanels.filter((entry) => entry !== id))}
                    >
                      <PinOff /> Unpin from sidebar
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
                {id === 'git' && changedCount > 0 ? (
                  <SidebarMenuBadge>{changedCount}</SidebarMenuBadge>
                ) : panelIds.includes(id) ? (
                  <SidebarMenuBadge>•</SidebarMenuBadge>
                ) : null}
              </SidebarMenuItem>
            );
          })}
          {pinned.length === 0 ? (
            <p className="px-1.5 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              Nothing pinned — pin panels in Settings.
            </p>
          ) : null}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/**
 * Sidebar lower section (element id stays 'file-tree' so stored shell
 * layouts and the collapsed-rail hiding rules keep working): header is
 * a dropdown switching Files / Source Control / GitHub / Outline /
 * Search — see SidebarSection.
 */
function FileTreeElement() {
  return <SidebarSection />;
}

function GitStatusElement({ region }: ShellElementProps) {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const dirty = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  return (
    <button
      type="button"
      onClick={() => openPanel('git')}
      className={`flex items-center gap-1.5 text-xs whitespace-nowrap hover:text-foreground ${
        region === 'sidebar' ? 'w-full px-1.5 py-1' : ''
      }`}
    >
      <GitBranch className="size-3.5 shrink-0" />
      {gitStatus.data ? (
        <>
          <span className="font-medium text-foreground">{gitStatus.data.branch}</span>
          {gitStatus.data.ahead > 0 ? (
            <span className="flex items-center">
              <ArrowUp className="size-3" />
              {gitStatus.data.ahead}
            </span>
          ) : null}
          {gitStatus.data.behind > 0 ? (
            <span className="flex items-center">
              <ArrowDown className="size-3" />
              {gitStatus.data.behind}
            </span>
          ) : null}
          {dirty > 0 ? <Badge variant="secondary">{dirty} changed</Badge> : <span>clean</span>}
        </>
      ) : (
        <span>{session ? 'no repository' : 'sign in for git'}</span>
      )}
    </button>
  );
}

function DbHealthElement({ region }: ShellElementProps) {
  const trpc = useTRPC();
  const health = useQuery({
    ...trpc.health.queryOptions(),
    refetchInterval: 15_000,
  });
  return (
    <button
      type="button"
      onClick={() => openPanel('data')}
      className={`flex items-center gap-1.5 text-xs whitespace-nowrap hover:text-foreground ${
        region === 'sidebar' ? 'w-full px-1.5 py-1' : ''
      }`}
    >
      <Database className="size-3.5 shrink-0" />
      {health.isError
        ? 'API offline'
        : health.data
          ? `database: ${health.data.database}`
          : 'checking…'}
    </button>
  );
}

function PanelStatusElement({ region }: ShellElementProps) {
  const contributions = useActiveToolbarContributions();
  if (contributions.status.length === 0) return null;
  return (
    <div
      className={`flex gap-3 text-xs whitespace-nowrap ${
        region === 'sidebar' ? 'flex-col gap-1 px-1.5 py-1' : 'items-center'
      }`}
    >
      {contributions.status.map((item) => (
        <span key={item.id} className="flex items-center gap-1.5">
          {item.icon ? <item.icon className="size-3.5" /> : null}
          {item.label}
        </span>
      ))}
    </div>
  );
}

function ActivePanelElement({ region }: ShellElementProps) {
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  return (
    <span
      className={`flex items-center gap-1.5 text-xs whitespace-nowrap ${
        region === 'sidebar' ? 'px-1.5 py-1' : ''
      }`}
    >
      <LayoutGrid className="size-3.5 shrink-0" />
      {activePanelId ? panelTitle(activePanelId) : 'no panel'} · {panelIds.length} open
    </span>
  );
}

/** Standalone entry point into shell layout edit mode, placeable anywhere. */
function EditLayoutButtonElement({ region }: ShellElementProps) {
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.edit-shell-layout');
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`Edit shell layout${shortcut ? ` (${shortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid size={16} animateOnHover />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content="Edit shell layout" shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-1.5 text-xs whitespace-nowrap"
        aria-label="Edit shell layout"
        onClick={() => setShellEditMode(true)}
      >
        <LayoutGrid className="size-3.5" />
        Edit layout
      </Button>
    </Tip>
  );
}

function ClockElement({ region }: ShellElementProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span
      className={`flex items-center gap-1.5 text-xs whitespace-nowrap tabular-nums ${
        region === 'sidebar' ? 'px-1.5 py-1' : ''
      }`}
    >
      <Clock className="size-3.5 shrink-0" />
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  );
}

/** Sidebar toggle: PanelLeft when the sidebar sits left, PanelRight when
 *  it sits right (appearance.sidebarPosition, live) — same plain-lucide
 *  panel glyphs and same button geometry as the secondary panel toggle
 *  in each region (sidebar: h-7 menu row, icon-only + tooltip when
 *  collapsed; bar: size-7 icon button with Tip). */
function SidebarToggleElement({ region }: ShellElementProps) {
  const { toggleSidebar, state } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.toggle-sidebar');
  const Icon = sidebarPosition === 'right' ? PanelRight : PanelLeft;
  const label = `${state === 'collapsed' ? 'Show' : 'Hide'} sidebar`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            aria-label="Toggle sidebar"
            onClick={toggleSidebar}
          >
            <Icon className="size-4" />
            <span>Toggle sidebar</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        data-sidebar="trigger"
        data-slot="sidebar-trigger"
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label="Toggle sidebar"
        onClick={toggleSidebar}
      >
        <Icon className="size-4" />
        <span className="sr-only">Toggle Sidebar</span>
      </Button>
    </Tip>
  );
}

/**
 * Secondary panel toggle: icon follows `general.secondaryPanelLocation`
 * (PanelBottom/Right/Left/Top; lucide-animated has no PanelBottom/Top, so
 * the plain lucide set keeps all four glyphs consistent). Placeable in
 * any region via shell layout edit mode; default status bar right.
 */
const SECONDARY_PANEL_ICONS = {
  bottom: PanelBottom,
  right: PanelRight,
  left: PanelLeft,
  top: PanelTop,
} as const;

function SecondaryPanelToggleElement({ region }: ShellElementProps) {
  const location = useAppStore((state) => state.secondaryLocation);
  const open = useAppStore((state) => state.secondaryOpen);
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.toggle-secondary-panel');
  const Icon = SECONDARY_PANEL_ICONS[location];
  const label = `${open ? 'Hide' : 'Show'} secondary panel (${location})`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            isActive={open}
            aria-pressed={open}
            onClick={toggleSecondaryPanel}
          >
            <Icon className="size-4" />
            <span>Secondary panel</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="icon"
        data-highlight-active={open || undefined}
        className={`size-7 ${open ? 'bg-accent text-accent-foreground' : ''}`}
        aria-label={label}
        aria-pressed={open}
        onClick={toggleSecondaryPanel}
      >
        <Icon className="size-4" />
      </Button>
    </Tip>
  );
}

export const SHELL_ELEMENT_RENDERERS: Record<string, ComponentType<ShellElementProps>> = {
  'sidebar-toggle': SidebarToggleElement,
  'secondary-panel-toggle': SecondaryPanelToggleElement,
  menubar: () => <MenubarElement />,
  'location-switcher': () => <LocationSwitcher />,
  omnibar: ({ region }) => <ShellOmnibar region={region} />,
  'toolbar-actions': ToolbarActionsElement,
  'settings-button': ({ region }) => <ShellSettingsButton region={region} />,
  'language-menu': ({ region }) => <ShellLanguageMenu region={region} />,
  'account-menu': ({ region }) => (
    <AccountMenu variant={region === 'sidebar' ? 'sidebar' : 'bar'} />
  ),
  'clipboard-button': ({ region }) => <ClipboardButton compact={region !== 'sidebar'} />,
  'edit-layout-button': EditLayoutButtonElement,
  'pinned-list': PinnedListElement,
  'file-tree': () => <FileTreeElement />,
  'git-status': GitStatusElement,
  'db-health': DbHealthElement,
  'panel-status': PanelStatusElement,
  'active-panel': ActivePanelElement,
  clock: ClockElement,
  separator: ({ region }) =>
    region === 'sidebar' ? (
      <Separator orientation="horizontal" className="my-1 w-full" />
    ) : (
      <Separator orientation="vertical" className="h-4" />
    ),
  spacer: () => <span aria-hidden="true" className="block min-h-1 min-w-1 flex-1 self-stretch" />,
  label: ({ instance, region }) => (
    <span className={`text-xs whitespace-nowrap ${region === 'sidebar' ? 'px-1.5 py-1' : ''}`}>
      {instance.props?.text ?? 'Label'}
    </span>
  ),
};
