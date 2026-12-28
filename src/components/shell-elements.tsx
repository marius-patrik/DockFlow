import { useQuery } from '@tanstack/react-query';
import {
  CircleHelp,
  ClipboardList,
  Columns2,
  Command,
  FilePlus2,
  Info,
  Menu,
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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Database,
  FolderOpen,
  FolderPlus,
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
import { LayoutControls } from '@/components/LayoutControls';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { MusicStatusElement } from '@/components/MusicStatusElement';
import { ActivityBarOmnibar, CommandCentre, ShellOmnibar } from '@/components/Omnibar';
import { usePinnedDragReorder, usePinnedPlacement } from '@/components/PinnedApps';
import { PANEL_ICONS } from '@/components/panel-icons';
import { RemoteServerSwitcher } from '@/components/RemoteServerSwitcher';
import { RepoSelector } from '@/components/RepoSelector';
import { ShellSettingsButton } from '@/components/SettingsButton';
import { SetupStatusElement } from '@/components/SetupStatusElement';
import { SidebarSection } from '@/components/SidebarSection';
import { SyncStatusElement } from '@/components/SyncStatusElement';
import {
  GitStatusElement,
  NotificationsStatusElement,
  PanelStatusElement,
  ProblemsStatusElement,
} from '@/components/status-elements';
import { Tip } from '@/components/Tip';
import { ToolbarMenubarItems } from '@/components/toolbar-items';
import { Button } from '@/components/ui/button';
import { Menubar, MenubarContent, MenubarMenu, MenubarTrigger } from '@/components/ui/menubar';
import { Separator } from '@/components/ui/separator';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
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
import { APP_VERSION } from '@/lib/help/app-version';
import { contextualHelpTopic } from '@/lib/help/contextual-help';
import { formatAppVersion } from '@/lib/help/format-app-version';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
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
import { resolveWindowTitleText } from '@/lib/window-title/resolve-window-title-text';
import { resolveMenuBarVisibility } from '@/lib/workbench-options/resolve-menu-bar-visibility';
import { activeFilePathFromPanelId, useAppStore } from '@/store/app-store';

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

  const fileItems: ToolbarAction[] = [
    ...mergeMenuItems(fileGlobals, contributions.menus.file),
    {
      id: 'file.settings',
      label: 'Settings',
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
      label: "What's new",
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
        <SidebarMenu data-panel-menu="" style={{ gap: 'var(--panel-menu-row-gap)' }}>
          {pinned.map((id) => {
            const Icon = PANEL_ICONS[id];
            const active = activePanelId === id;
            const open = panelIds.includes(id);
            return (
              <SidebarMenuItem key={id}>
                <SidebarMenuButton
                  {...ctxAttrs('pinned-app', {
                    'panel-id': id,
                    label: panelTitle(id),
                  })}
                  {...drag.propsFor(id)}
                  data-panel-menu-row={id}
                  data-highlight-active={active || undefined}
                  className="relative min-w-0 gap-2.5 overflow-hidden font-normal transition-colors group-data-[collapsible=icon]:justify-center"
                  style={{
                    height: 'var(--panel-menu-row-height)',
                    borderRadius: 'var(--panel-menu-row-radius)',
                    paddingInline: 'var(--panel-menu-row-padding-x)',
                    fontSize: 'var(--panel-menu-font-size)',
                    background: active ? 'var(--panel-menu-active-background)' : undefined,
                    color: active ? 'var(--panel-menu-active-foreground)' : undefined,
                    fontWeight: active ? 550 : undefined,
                  }}
                  tooltip={panelTitle(id)}
                  isActive={active}
                  aria-current={active || undefined}
                  onClick={() => openPanel(id)}
                  onMouseEnter={(event) => {
                    if (!active)
                      event.currentTarget.style.background = 'var(--panel-menu-hover-background)';
                  }}
                  onMouseLeave={(event) => {
                    if (!active) event.currentTarget.style.background = '';
                  }}
                >
                  <span
                    aria-hidden
                    className={`flex shrink-0 items-center justify-center ${
                      active ? '' : 'text-muted-foreground'
                    }`}
                    style={{
                      width: 'var(--panel-menu-icon-size)',
                      height: 'var(--panel-menu-icon-size)',
                    }}
                  >
                    <Icon size={16} animateOnHover />
                  </span>
                  {active ? (
                    <span
                      aria-hidden
                      data-panel-menu-indicator=""
                      className="absolute top-1/2 left-0 -translate-y-1/2 rounded-full group-data-[collapsible=icon]:hidden"
                      style={{
                        width: '3px',
                        height: '55%',
                        background: 'var(--panel-menu-active-indicator)',
                      }}
                    />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{panelTitle(id)}</span>
                  {id === 'git' && changedCount > 0 ? (
                    <span
                      data-panel-menu-badge=""
                      className="shrink-0 rounded-full px-1.5 text-[10px] leading-4 font-medium tabular-nums group-data-[collapsible=icon]:hidden"
                      style={{
                        background: 'var(--panel-menu-badge-background)',
                        color: 'var(--panel-menu-badge-foreground)',
                      }}
                    >
                      {changedCount}
                    </span>
                  ) : open && !active ? (
                    <span
                      aria-hidden
                      data-panel-menu-open-dot=""
                      className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60 group-data-[collapsible=icon]:hidden"
                    />
                  ) : null}
                </SidebarMenuButton>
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

/** Window title text (STYLING-ENGINE §L): the `window.title` template
 *  expanded live, else the active panel name. Alignment/font/colour are
 *  --window-title-* theme vars consumed in index.css; the element grows
 *  by default so centre alignment is meaningful in a bar. */
function WindowTitleElement({ region }: ShellElementProps) {
  const template = useSetting<unknown>('window.title');
  const activePanelId = useAppStore((state) => state.activePanelId);
  const text = resolveWindowTitleText({
    template,
    activeFilePath: activeFilePathFromPanelId(activePanelId),
    activePanelTitle: activePanelId ? panelTitle(activePanelId) : null,
  });
  return (
    <span
      data-window-title=""
      className={region === 'sidebar' ? 'px-(--tab-spacing) py-1' : undefined}
    >
      <span className="block truncate">{text}</span>
    </span>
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

/** App version readout (docs/plans/app-version-display.md): Dockflow
 *  title bar + VS Code status bar by default (layer data), format from
 *  general.appVersionFormat, click opens Settings where the version
 *  always shows. */
function AppVersionElement({ region }: ShellElementProps) {
  const format = useSetting<unknown>('general.appVersionFormat');
  const text = formatAppVersion(format, APP_VERSION);
  if (!text) return null;
  return (
    <Tip content={`Dockflow ${APP_VERSION} — open Settings`}>
      <button
        type="button"
        data-app-version=""
        onClick={() => openPanel('settings')}
        className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums hover:text-foreground ${
          region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
        }`}
      >
        {text}
      </button>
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
 * Window controls (appearance.windowControls: macos / windows / custom /
 * none). Functional layout controls, not decoration: close closes the
 * active panel, minimise toggles the sidebar, maximise maximises/restores
 * the active panel group. ONE renderer for every style: macOS traffic
 * lights and Windows caption buttons are parameter presets (variable
 * bundles in index.css keyed off html[data-window-controls], pinned as
 * data by the macos/windows profile colour layers), never separate
 * components. Every painted dimension/colour/order is a registered
 * --window-control-* theme var (lib/theme.ts): button box, disc, glyph,
 * hover/disabled states and flex order. The only preset datum CSS cannot
 * express is the maximise glyph choice, in the table below. Close/
 * maximise with no panel open are visibly inert (muted, tooltip says why)
 * instead of silently doing nothing.
 */
const WINDOW_CONTROL_PRESETS = {
  macos: { maximizeGlyph: Maximize2 },
  windows: { maximizeGlyph: Square },
  custom: { maximizeGlyph: Maximize2 },
} as const;

function WindowControlsElement() {
  const style = useSetting<string>('appearance.windowControls');
  const { toggleSidebar, state: sidebarState } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const [maximized, setMaximized] = useState(false);
  useKeybindingsVersion();
  if (style !== 'macos' && style !== 'windows' && style !== 'custom') return null;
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
    },
    {
      id: 'minimize',
      label: sidebarLabel,
      shortcut: bindingLabel('view.toggle-sidebar'),
      disabled: false,
      pressed: sidebarState === 'collapsed',
      onClick: toggleSidebar,
      glyph: Minus,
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
      glyph: maximized ? Minimize : WINDOW_CONTROL_PRESETS[style].maximizeGlyph,
    },
  ];
  return (
    <span className="window-controls-cluster group/window-controls">
      {controls.map(({ id, label, shortcut, disabled, pressed, onClick, glyph: Glyph }) => (
        <Tip key={id} content={label} shortcut={shortcut || undefined}>
          <button
            type="button"
            data-window-control={id}
            aria-label={label}
            aria-disabled={disabled || undefined}
            aria-pressed={pressed}
            onClick={onClick}
          >
            <span data-window-control-disc>
              <Glyph />
            </span>
          </button>
        </Tip>
      ))}
    </span>
  );
}

const CHEVRON_ICONS = {
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
} as const;

/** Placeable chevron: direction from the element id, action from props
 *  (inspector-editable); decorative when action is none. */
function ChevronElement({ instance, region }: ShellElementProps) {
  const { toggleSidebar } = useSidebar();
  const Icon = CHEVRON_ICONS[instance.elementId as keyof typeof CHEVRON_ICONS] ?? ChevronRight;
  const action = instance.props?.action ?? 'toggle-sidebar';
  const label = instance.props?.text;
  const onClick =
    action === 'toggle-sidebar'
      ? toggleSidebar
      : action === 'toggle-secondary-sidebar'
        ? toggleSecondarySidebar
        : action === 'toggle-secondary-panel'
          ? toggleSecondaryPanel
          : undefined;
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`h-7 gap-1 px-1.5 text-xs ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      aria-label={label ?? `Chevron ${instance.elementId.replace('chevron-', '')}`}
      onClick={onClick}
    >
      <Icon className="size-4 shrink-0" />
      {label ? <span>{label}</span> : null}
    </Button>
  );
}

export const SHELL_ELEMENT_RENDERERS: Record<string, ComponentType<ShellElementProps>> = {
  'sidebar-toggle': SidebarToggleElement,
  'secondary-panel-toggle': SecondaryPanelToggleElement,
  'secondary-sidebar-toggle': SecondarySidebarToggleElement,
  'window-controls': () => <WindowControlsElement />,
  'window-title': WindowTitleElement,
  menubar: () => <MenubarElement />,
  'host-switcher': () => <HostSwitcher />,
  'remote-server-switcher': () => <RemoteServerSwitcher />,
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
  'layout-controls': ({ region }) => <LayoutControls region={region} />,
  'edit-layout-button': EditLayoutButtonElement,
  'pinned-list': PinnedListElement,
  'file-tree': () => <FileTreeElement />,
  'git-status': GitStatusElement,
  'problems-status': ProblemsStatusElement,
  'setup-status': () => <SetupStatusElement />,
  'sync-status': () => <SyncStatusElement />,
  'db-health': DbHealthElement,
  'panel-status': PanelStatusElement,
  'notifications-status': NotificationsStatusElement,
  'music-status': () => <MusicStatusElement />,
  'active-panel': ActivePanelElement,
  'app-version': AppVersionElement,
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
  'chevron-left': ChevronElement,
  'chevron-right': ChevronElement,
  'chevron-up': ChevronElement,
  'chevron-down': ChevronElement,
  label: ({ instance, region }) => (
    <span
      className={`text-xs whitespace-nowrap ${region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''}`}
    >
      {instance.props?.text ?? 'Label'}
    </span>
  ),
};
