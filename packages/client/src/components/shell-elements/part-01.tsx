/** Part 1 of 2 — split from ../shell-elements.tsx; entry re-exports all parts. */
import { useQuery } from '@tanstack/react-query';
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
import { ActivityBarOmnibar } from '@/components/activity-bar-omnibar';
import { getFileTreeActions } from '@/components/FileTree';
import { GlobalToolbar } from '@/components/GlobalToolbar';
import { usePinnedDragReorder, usePinnedPlacement } from '@/components/PinnedApps';
import { PANEL_ICONS } from '@/components/panel-icons';
import { SidebarSection } from '@/components/SidebarSection';
import { Tip } from '@/components/Tip';
import { ToolbarMenubarItems } from '@/components/toolbar-menubar-items';
import { Button } from '@/components/ui/button';
import { Menubar, MenubarContent, MenubarMenu, MenubarTrigger } from '@/components/ui/menubar';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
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
import { ctxAttrs } from '@/lib/ctx-attrs';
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
  type PanelId,
  panelTitle,
  resetLayout,
  saveLayout,
  splitPanel,
  stepLayoutArrangement,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { mergeMenuItems } from '@/lib/merge-menu-items';
import type { ShellElementInstance, ShellRegionId } from '@/lib/shell-layout';
import type { ToolbarAction } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useActiveToolbarContributions } from '@/lib/use-active-toolbar-contributions';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSetting } from '@/lib/use-setting';
import { resolveWindowTitleText } from '@/lib/window-title/resolve-window-title-text';
import { resolveMenuBarVisibility } from '@/lib/workbench-options/resolve-menu-bar-visibility';
import { activeFilePathFromPanelId, useAppStore } from '@/store/app-store';
import { SECONDARY_PANEL_ICONS } from './part-02';

export interface ShellElementProps {
  region: ShellRegionId;
  instance: ShellElementInstance;
}

export function openPalette() {
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}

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

/** The global toolbar element: one toolbar for every tab, driven by the
 * focused target + active panel (.agents/notes/requirements/global-toolbar.md). */
export function ToolbarActionsElement({ region }: ShellElementProps) {
  return <GlobalToolbar region={region} />;
}

export function PinnedListElement({ region }: ShellElementProps) {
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
                className="relative size-7"
                aria-label={panelTitle(id)}
                onClick={() => openPanel(id)}
              >
                <Icon className="size-4" animateOnHover />
                {id === 'git' && changedCount > 0 ? (
                  <span className="absolute -top-0.5 -end-0.5 rounded-full bg-primary px-1 text-micro leading-badge-compact text-primary-foreground">
                    {changedCount}
                  </span>
                ) : panelIds.includes(id) ? (
                  <span className="absolute end-0.5 bottom-0.5 size-1.5 rounded-full bg-primary" />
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
                      width: 'var(--icon-size)',
                      height: 'var(--icon-size)',
                    }}
                  >
                    <Icon className="size-4" animateOnHover />
                  </span>
                  {active ? (
                    <span
                      aria-hidden
                      data-panel-menu-indicator=""
                      className="absolute top-1/2 start-0 -translate-y-1/2 rounded-full group-data-[collapsible=icon]:hidden"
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
                      className="shrink-0 rounded-full px-1.5 text-mini leading-caption font-medium tabular-nums group-data-[collapsible=icon]:hidden"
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
export function FileTreeElement() {
  return <SidebarSection />;
}

export function DbHealthElement({ region }: ShellElementProps) {
  const trpc = useTRPC();
  const health = useQuery({
    ...trpc.health.queryOptions(),
    refetchInterval: 15_000,
  });
  return (
    <Button
      variant="plain"
      size="none"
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
    </Button>
  );
}

/** Window title text (STYLING-ENGINE §L): the `window.title` template
 *  expanded live, else the active panel name. Alignment/font/colour are
 *  --window-title-* theme vars consumed in index.css; the element grows
 *  by default so centre alignment is meaningful in a bar. */
export function WindowTitleElement({ region }: ShellElementProps) {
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

export function ActivePanelElement({ region }: ShellElementProps) {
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
