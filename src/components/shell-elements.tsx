import { useQuery } from '@tanstack/react-query';
import {
  ClipboardList,
  Columns2,
  Command,
  FilePlus2,
  Info,
  Minus,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  Rows2,
  Save,
  Square,
} from 'lucide-react';
import { type ComponentType, useEffect, useState } from 'react';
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
  Minimize,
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
import { GlobalToolbar } from '@/components/GlobalToolbar';
import { HostSwitcher } from '@/components/HostSwitcher';
import { ShellLanguageMenu } from '@/components/LanguageMenu';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { ActivityBarOmnibar, CommandCentre, ShellOmnibar } from '@/components/Omnibar';
import { usePinnedDragReorder, usePinnedPlacement } from '@/components/PinnedApps';
import { PANEL_ICONS } from '@/components/panel-icons';
import { RepoSelector } from '@/components/RepoSelector';
import { ShellSettingsButton } from '@/components/SettingsButton';
import { SetupStatusElement } from '@/components/SetupStatusElement';
import { SidebarSection } from '@/components/SidebarSection';
import { SyncStatusElement } from '@/components/SyncStatusElement';
import { Tip } from '@/components/Tip';
import { ToolbarMenubarItems } from '@/components/toolbar-items';
import { Badge } from '@/components/ui/badge';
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
import {
  SidebarGroup,
  SidebarGroupContent,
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
import { ctxAttrs } from '@/lib/context-target';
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
  toggleSecondarySidebar,
} from '@/lib/layout';
import { useSetting } from '@/lib/settings';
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
  const secondarySidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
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

/** The global toolbar element: one toolbar for every tab, driven by the
 * focused target + active panel (docs/plans/global-toolbar.md). */
function ToolbarActionsElement({ region }: ShellElementProps) {
  return <GlobalToolbar region={region} />;
}

function PinnedListElement({ region }: ShellElementProps) {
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
  const placement = usePinnedPlacement();
  const editMode = useAppStore((state) => state.shellEditMode);
  const drag = usePinnedDragReorder(pinnedPanels);
  // Context actions are registered once by the always-mounted pinned
  // surface in App (PinnedApps.tsx), whichever placement is active.
  // A non-sidebar placement owns the pinned apps; this element only
  // shows a placeholder in shell-layout edit mode so it stays findable.
  if (placement !== 'sidebar') {
    return editMode ? (
      <p className="px-(--tab-spacing) py-1 text-xs text-muted-foreground">
        Pinned apps: {placement} (Settings → Pinned apps placement)
      </p>
    ) : null;
  }

  if (region !== 'sidebar') {
    return (
      <div className="flex items-center gap-(--shell-spacing)">
        {pinned.map((id) => {
          const Icon = PANEL_ICONS[id];
          return (
            <Tip key={id} content={panelTitle(id)}>
              <Button
                {...ctxAttrs('pinned-app', { 'panel-id': id, label: panelTitle(id) })}
                {...drag.propsFor(id)}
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
      <SidebarGroupContent>
        {/* Omnibar in the activity bar: with the sidebar placement the
            pinned surface is this list, so the field sits above it. */}
        <ActivityBarOmnibar inSidebar />
        <SidebarMenu>
          {pinned.map((id) => {
            const Icon = PANEL_ICONS[id];
            return (
              <SidebarMenuItem key={id}>
                <SidebarMenuButton
                  {...ctxAttrs('pinned-app', {
                    'panel-id': id,
                    label: panelTitle(id),
                  })}
                  {...drag.propsFor(id)}
                  className="h-7"
                  tooltip={panelTitle(id)}
                  isActive={activePanelId === id}
                  onClick={() => openPanel(id)}
                >
                  <Icon size={16} animateOnHover />
                  <span className="min-w-0 truncate">{panelTitle(id)}</span>
                </SidebarMenuButton>
                {id === 'git' && changedCount > 0 ? (
                  <SidebarMenuBadge>{changedCount}</SidebarMenuBadge>
                ) : panelIds.includes(id) ? (
                  <SidebarMenuBadge>•</SidebarMenuBadge>
                ) : null}
              </SidebarMenuItem>
            );
          })}
          {pinned.length === 0 ? (
            <p className="px-(--tab-spacing) py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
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
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap hover:text-foreground max-[720px]:[&>span]:hidden ${
        region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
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
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap hover:text-foreground ${
        region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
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
        region === 'sidebar'
          ? 'flex-col gap-(--shell-spacing) px-(--tab-spacing) py-(--shell-spacing)'
          : 'items-center'
      }`}
    >
      {contributions.status.map((item) => (
        <span key={item.id} className="flex items-center gap-(--tab-spacing)">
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
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap ${
        region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''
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
        className="h-7 gap-(--tab-spacing) px-(--tab-spacing) text-xs whitespace-nowrap"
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
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums ${
        region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''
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
        data-highlight-active={state !== 'collapsed' || undefined}
        className={`size-7 text-(--titlebar-foreground) hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
          state !== 'collapsed' ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''
        }`}
        aria-label={label}
        aria-pressed={state !== 'collapsed'}
        onClick={toggleSidebar}
      >
        <Icon className="size-4" />
        <span className="sr-only">Toggle Sidebar</span>
      </Button>
    </Tip>
  );
}

/**
 * Secondary panel / secondary sidebar toggles: icon follows the area's
 * location/side setting (PanelBottom/Right/Left/Top; lucide-animated
 * has no PanelBottom/Top, so the plain lucide set keeps all glyphs
 * consistent — same style as the main sidebar toggle). Placeable in
 * any region via shell layout edit mode; default status bar right.
 */
const SECONDARY_PANEL_ICONS = {
  bottom: PanelBottom,
  right: PanelRight,
  left: PanelLeft,
  top: PanelTop,
} as const;

function EdgeAreaToggleElement({
  region,
  name,
  location,
  open,
  commandId,
  onToggle,
}: {
  region: ShellRegionId;
  /** e.g. 'secondary panel' / 'secondary sidebar' (lowercase, for labels). */
  name: string;
  location: keyof typeof SECONDARY_PANEL_ICONS;
  open: boolean;
  commandId: string;
  onToggle: () => void;
}) {
  useKeybindingsVersion();
  const shortcut = bindingLabel(commandId);
  const Icon = SECONDARY_PANEL_ICONS[location];
  const label = `${open ? 'Hide' : 'Show'} ${name} (${location})`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            isActive={open}
            aria-pressed={open}
            onClick={onToggle}
          >
            <Icon className="size-4" />
            <span>{name[0].toUpperCase() + name.slice(1)}</span>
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
        onClick={onToggle}
      >
        <Icon className="size-4" />
      </Button>
    </Tip>
  );
}

function SecondaryPanelToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondaryPanelEnabled');
  const location = useAppStore((state) => state.secondaryLocation);
  const open = useAppStore((state) => state.secondaryOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary panel"
      location={location}
      open={open}
      commandId="view.toggle-secondary-panel"
      onToggle={toggleSecondaryPanel}
    />
  );
}

function SecondarySidebarToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondarySidebarEnabled');
  const side = useAppStore((state) => state.secondarySidebarSide);
  const open = useAppStore((state) => state.secondarySidebarOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary sidebar"
      location={side}
      open={open}
      commandId="view.toggle-secondary-sidebar"
      onToggle={toggleSecondarySidebar}
    />
  );
}

/**
 * Window controls (appearance.windowControls: macos traffic lights /
 * windows buttons / none). Functional layout controls, not decoration:
 * close closes the active panel, minimise toggles the sidebar,
 * maximise maximises/restores the active panel group. Colours, glyph
 * colour, hover surface and dot size are theme vars
 * (--window-control-*, registered in lib/theme.ts) whose defaults chain
 * into the theme palette (destructive/warning/success), so every
 * profile/theme recolours them through the customisation system.
 * Close/maximise with no panel open are visibly inert (muted, tooltip
 * says why) instead of silently doing nothing.
 */
function WindowControlsElement() {
  const style = useSetting<string>('appearance.windowControls');
  const { toggleSidebar, state: sidebarState } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const [maximized, setMaximized] = useState(false);
  useKeybindingsVersion();
  if (style !== 'macos' && style !== 'windows') return null;
  const hasPanel = activePanelId !== null;
  const sidebarLabel = sidebarState === 'collapsed' ? 'Show sidebar' : 'Hide sidebar';
  const controls = [
    {
      id: 'close',
      label: hasPanel ? 'Close panel' : 'Close panel (no panel open)',
      shortcut: bindingLabel('window.close-panel'),
      disabled: !hasPanel,
      pressed: undefined as boolean | undefined,
      onClick: () => {
        if (hasPanel) closeActivePanel();
      },
      glyph: X,
      dotClass: 'bg-(--window-control-close)',
    },
    {
      id: 'minimize',
      label: sidebarLabel,
      shortcut: bindingLabel('view.toggle-sidebar'),
      disabled: false,
      pressed: sidebarState === 'collapsed',
      onClick: toggleSidebar,
      glyph: Minus,
      dotClass: 'bg-(--window-control-minimize)',
    },
    {
      id: 'maximize',
      label: hasPanel
        ? maximized
          ? 'Restore panel'
          : 'Maximize panel'
        : 'Maximize panel (no panel open)',
      shortcut: bindingLabel('window.maximize'),
      disabled: !hasPanel,
      pressed: maximized,
      onClick: () => {
        if (!hasPanel) return;
        maximizeActivePanel();
        setMaximized((value) => !value);
      },
      glyph: maximized ? Minimize : Maximize2,
      dotClass: 'bg-(--window-control-maximize)',
    },
  ];
  if (style === 'macos') {
    return (
      <span className="group/window-controls flex items-center self-center">
        {controls.map(
          ({ id, label, shortcut, disabled, pressed, onClick, glyph: Glyph, dotClass }) => (
            <Tip key={id} content={label} shortcut={shortcut || undefined}>
              <button
                type="button"
                aria-label={label}
                aria-disabled={disabled || undefined}
                aria-pressed={pressed}
                onClick={onClick}
                // 24px hit area (target-size floor) with the painted dot
                // centred inside; negative margins make the dot pitch
                // exactly size+gap instead of hit-area+gap.
                className="flex size-(--chrome-element-height) shrink-0 items-center justify-center rounded-full mx-[calc((var(--window-control-size)+var(--window-control-gap)-var(--chrome-element-height))/2)] first:ml-0 last:mr-0"
              >
                <span
                  className={`flex size-(--window-control-size) items-center justify-center rounded-full text-(--window-control-foreground) transition-[filter,opacity] duration-(--motion-duration-fast) ${
                    disabled
                      ? 'bg-(--window-control-disabled) opacity-60'
                      : `${dotClass} group-hover/window-controls:brightness-110`
                  }`}
                >
                  <Glyph
                    className="size-[65%] opacity-0 transition-opacity duration-(--motion-duration-fast) group-hover/window-controls:opacity-100 group-focus-within/window-controls:opacity-100"
                    strokeWidth={2.5}
                  />
                </span>
              </button>
            </Tip>
          ),
        )}
      </span>
    );
  }
  // Windows order: minimise, maximise, close.
  const ordered = [controls[1], controls[2], controls[0]];
  return (
    <span className="flex items-stretch self-stretch">
      {ordered.map(({ id, label, shortcut, disabled, pressed, onClick, glyph: Glyph }) => (
        <Tip key={id} content={label} shortcut={shortcut || undefined}>
          <button
            type="button"
            aria-label={label}
            aria-disabled={disabled || undefined}
            aria-pressed={pressed}
            onClick={onClick}
            className={`flex h-full w-11 items-center justify-center self-stretch text-(--titlebar-foreground) transition-colors duration-(--motion-duration-fast) ${
              disabled
                ? 'cursor-not-allowed opacity-40'
                : id === 'close'
                  ? 'hover:bg-(--window-control-close) hover:text-(--window-control-foreground)'
                  : 'hover:bg-(--window-control-hover-background)'
            }`}
          >
            {id === 'maximize' && !maximized ? (
              <Square className="size-3.5" />
            ) : (
              <Glyph className="size-4" />
            )}
          </button>
        </Tip>
      ))}
    </span>
  );
}

export const SHELL_ELEMENT_RENDERERS: Record<string, ComponentType<ShellElementProps>> = {
  'sidebar-toggle': SidebarToggleElement,
  'secondary-panel-toggle': SecondaryPanelToggleElement,
  'secondary-sidebar-toggle': SecondarySidebarToggleElement,
  'window-controls': () => <WindowControlsElement />,
  menubar: () => <MenubarElement />,
  'host-switcher': () => <HostSwitcher />,
  'repo-selector': ({ region }) => <RepoSelector region={region} />,
  'location-switcher': () => <LocationSwitcher />,
  omnibar: ({ region }) => <ShellOmnibar region={region} />,
  'command-centre': () => <CommandCentre />,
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
  'setup-status': () => <SetupStatusElement />,
  'sync-status': () => <SyncStatusElement />,
  'db-health': DbHealthElement,
  'panel-status': PanelStatusElement,
  'active-panel': ActivePanelElement,
  clock: ClockElement,
  // Separator owns no spacing: region flex gap (1x) is the only separation
  // on both sides; margins here stacked on it (my-1 + gap in the sidebar,
  // fixed h-4 off-centre in bars). Bar height matches omnibar chip/badge
  // (element - 2x), so its top/bottom margins are also exactly 1x.
  separator: ({ region }) =>
    region === 'sidebar' ? (
      <Separator orientation="horizontal" className="w-full" />
    ) : (
      <Separator
        orientation="vertical"
        className="h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] self-center"
      />
    ),
  spacer: () => <span aria-hidden="true" className="block min-h-1 min-w-1 flex-1 self-stretch" />,
  label: ({ instance, region }) => (
    <span
      className={`text-xs whitespace-nowrap ${region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''}`}
    >
      {instance.props?.text ?? 'Label'}
    </span>
  ),
};
