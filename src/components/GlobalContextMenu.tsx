import {
  AppWindow,
  Clipboard,
  ClipboardList,
  ClipboardPaste,
  Columns2,
  Command,
  ExternalLink,
  Eye,
  LayoutDashboard,
  Lock,
  PanelBottom,
  PanelLeft,
  PictureInPicture2,
  Pin,
  Rows2,
  Save,
  Scissors,
  SquareDashed,
  TextSelect,
  Trash2,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import {
  Copy,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Search,
  Settings,
  X,
} from '@/components/AnimatedIcon';
import { removeShellElementInstance } from '@/components/ShellLayout';
import { ToolbarDropdownItems } from '@/components/toolbar-items';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import {
  type ClipboardContextProvider,
  editableOf,
  findClipboardProvider,
  insertIntoEditable,
  isReadOnlyEditable,
  isSensitiveTarget,
  openClipboardManager,
  readClipboardPayload,
  selectAllIn,
  selectionHtml,
  selectionTextIn,
  writeClipboardRich,
  writeClipboardText,
} from '@/lib/clipboard';
import { hasContextProducer, sendTargetToComposer } from '@/lib/context-bus';
import {
  contextGroupLabel,
  contextGroupOrder,
  customizeContextActions,
  fillContextTemplate,
  parseContextMenuConfig,
} from '@/lib/context-menu-config';
import {
  type ContextTarget,
  resolveContextActions,
  resolveContextTarget,
} from '@/lib/context-target';
import {
  bindingLabel,
  formatBinding,
  runCommandById,
  useKeybindingsVersion,
} from '@/lib/keybindings';
import {
  activatePanelById,
  closeOtherPanels,
  closePanelById,
  closePanelsToRight,
  floatPanelById,
  keepEditorTabOpen,
  maximizePanelById,
  openFileInEditor,
  openPanel,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  reopenClosedEditor,
  resetLayout,
  saveLayout,
  splitPanelById,
  togglePinPanelById,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { findShellElementInstance, SHELL_ELEMENT_MAP } from '@/lib/shell-layout';
import {
  isStatusItemVisible,
  parseHiddenStatusItems,
  toggleHiddenStatusItem,
} from '@/lib/status-items';
import {
  getToolbarContributions,
  groupContextActions,
  runActiveToolbarAction,
  type ToolbarAction,
} from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/**
 * Full custom right-click menu for the whole app.
 *
 * Built on the Base UI Menu primitive (shadcn DropdownMenu) with a virtual
 * anchor at the cursor, so collision flipping/clamping, Esc-to-close and
 * arrow-key navigation come from the primitive.
 *
 * Target-aware: the menu depends on WHAT was clicked (see
 * lib/context-target). Elements declare `data-ctx-type` + payload;
 * owning components register actions via `useContextActions`. The
 * target's actions render top-level; panel contributions come from the
 * target's panel (not necessarily the active one), so right-clicking a
 * non-active tab acts on that tab.
 * - remaining shadcn ContextMenu triggers without a declared target:
 *   deferred to.
 * - everywhere else the menu starts with a clipboard section
 *   (Cut/Copy/Paste/Select all + Clipboard history) whose enablement
 *   reflects the selection, the editable target and any registered
 *   clipboard context provider (terminal, Monaco, database grid,
 *   browser iframe). Monaco's own menu is suppressed in favour of this
 *   one so clipboard behaviour is consistent app-wide.
 * - Dockview tabs: panel window actions.
 * - editor panel chrome (data-context="editor"): save/undo/redo/find.
 * - shell chrome regions (titlebar/statusbar/sidebar): generic menu with
 *   "Edit shell layout" pinned on top.
 * - everywhere else: generic app menu.
 *
 * The menu stays short by construction: only context-relevant actions are
 * top-level (clipboard in inputs/editors, the panel's primary contribution,
 * provider extras, "Edit shell layout" on chrome). Everything else lives in
 * grouped submenus — Clipboard, Panel (contributions by `group`/`priority`,
 * see `groupContextActions`), Window, Layout, View, App.
 */

type MenuContext = 'generic' | 'tab' | 'editor' | 'input' | 'chrome';

interface MenuState {
  x: number;
  y: number;
  context: MenuContext;
  targetInfo: ContextTarget;
  provider: ClipboardContextProvider | null;
  editable: HTMLElement | null;
  selection: string;
  selectionHtml: string;
  sensitive: boolean;
  target: HTMLElement | null;
}

function detectContext(target: HTMLElement): MenuContext | null {
  // Defer to remaining specific menus that don't declare a ctx target.
  if (target.closest('[data-slot="context-menu-trigger"]') && !target.closest('[data-ctx-type]'))
    return null;
  if (target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'))
    return 'input';
  if (target.closest('.monaco-editor')) return 'editor';
  if (target.closest('.dv-tab, .dv-default-tab, .dv-tabs-and-actions-container')) return 'tab';
  if (target.closest('[data-context="editor"]')) return 'editor';
  // Shell chrome (titlebar / status bar / sidebar regions): generic menu
  // with "Edit shell layout" pinned on top.
  if (target.closest('[data-shell-region]')) return 'chrome';
  return 'generic';
}

export function GlobalContextMenu({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { toggleSidebar } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  useKeybindingsVersion();
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // Customization layer (settings / profile context-menu.json): filters,
  // renames, reorders, regroups hook actions + custom actions.
  const rawMenuConfig = useSetting<unknown>('general.contextMenu');
  const menuConfig = parseContextMenuConfig(rawMenuConfig);
  const hiddenStatusItems = parseHiddenStatusItems(
    useSetting<unknown>('general.hiddenStatusItems'),
  );

  useEffect(() => {
    const openMenu = (
      x: number,
      y: number,
      context: MenuContext,
      target: HTMLElement | null,
      providerOverride?: ClipboardContextProvider | null,
      targetOverride?: ContextTarget,
    ) => {
      const editable = editableOf(target);
      setMenu({
        x,
        y,
        context,
        targetInfo: targetOverride ?? resolveContextTarget(target),
        provider: providerOverride ?? findClipboardProvider(target),
        editable,
        selection: selectionTextIn(editable),
        selectionHtml: editable ? '' : selectionHtml(),
        sensitive: isSensitiveTarget(target),
        target,
      });
    };
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const context = detectContext(target);
      if (context === null) return; // specific menu handles it
      event.preventDefault();
      openMenu(event.clientX, event.clientY, context, target);
    };
    // Browser panel iframes live in another document; they forward
    // right-clicks here with a provider for the page inside.
    const onForwarded = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          x: number;
          y: number;
          provider: ClipboardContextProvider;
          targetInfo?: ContextTarget;
        }>
      ).detail;
      if (detail) openMenu(detail.x, detail.y, 'generic', null, detail.provider, detail.targetInfo);
    };
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('dockflow:context-menu', onForwarded);
    return () => {
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('dockflow:context-menu', onForwarded);
    };
  }, []);

  const targetPanelId = menu?.targetInfo.panelId ?? activePanelId;
  const split = (direction: 'right' | 'below') => {
    if (!targetPanelId || !splitPanelById(direction, targetPanelId)) {
      toast.add({ title: 'Nothing to split', description: 'Panel is alone in its group.' });
    }
  };
  const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
  const windowActionList: ToolbarAction[] = [
    {
      id: 'window.split-right',
      label: 'Split right',
      icon: Columns2,
      shortcut: shortcutLabel('view.split-right'),
      onSelect: () => split('right'),
    },
    {
      id: 'window.split-below',
      label: 'Split below',
      icon: Rows2,
      shortcut: shortcutLabel('view.split-below'),
      onSelect: () => split('below'),
    },
    {
      id: 'window.float',
      label: 'Float panel',
      icon: PictureInPicture2,
      shortcut: shortcutLabel('view.float'),
      onSelect: () => targetPanelId && floatPanelById(targetPanelId),
    },
    {
      id: 'window.maximize',
      label: 'Maximize / restore',
      icon: Maximize2,
      shortcut: shortcutLabel('window.maximize'),
      onSelect: () => targetPanelId && maximizePanelById(targetPanelId),
    },
    {
      id: 'window.close',
      label: 'Close panel',
      icon: X,
      shortcut: shortcutLabel('window.close-panel'),
      onSelect: () => targetPanelId && closePanelById(targetPanelId),
    },
  ];

  const provider = menu?.provider ?? null;
  const editable = menu?.editable ?? null;
  const hasSelection = Boolean(menu?.selection);
  const editableWritable = Boolean(editable && !isReadOnlyEditable(editable));
  const canCut = provider?.canCut
    ? provider.canCut(menu?.target ?? null)
    : editableWritable && hasSelection;
  const canCopy = provider?.canCopy ? provider.canCopy(menu?.target ?? null) : hasSelection;
  const canPaste = provider?.canPaste ? provider.canPaste(menu?.target ?? null) : editableWritable;
  const canSelectAll = provider?.canSelectAll
    ? provider.canSelectAll(menu?.target ?? null)
    : Boolean(editable || hasSelection || menu?.context === 'generic');

  const clipboardAction = async (action: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    if (!menu) return;
    const providerAction = provider?.[action];
    if (providerAction) {
      await providerAction(menu.target);
      return;
    }
    if (action === 'selectAll') {
      selectAllIn(editable);
      return;
    }
    if (action === 'paste') {
      if (!editable) return;
      const payload = await readClipboardPayload();
      if (payload) insertIntoEditable(editable, payload);
      return;
    }
    // cut / copy
    if (!menu.selection) return;
    if (menu.sensitive) {
      // Copying out of a password field: allow the system clipboard,
      // never record it in history.
      await writeClipboardText(menu.selection, { history: false });
    } else if (menu.selectionHtml && menu.selectionHtml !== menu.selection) {
      await writeClipboardRich(
        { text: menu.selection, html: menu.selectionHtml },
        { source: action === 'cut' ? 'Cut' : 'Copy' },
      );
    } else {
      await writeClipboardText(menu.selection, {
        source: action === 'cut' ? 'Cut' : 'Copy',
      });
    }
    if (action === 'cut' && editable && editableWritable) {
      editable.focus();
      if (!document.execCommand('delete')) {
        insertIntoEditable(editable, { text: '' });
      }
    }
  };

  const providerExtraActions: ToolbarAction[] = (provider?.extraItems ?? []).map((item) => ({
    id: item.id,
    label: item.label,
    disabled: item.disabled,
    onSelect: item.onSelect,
  }));

  const clipboardActionList: ToolbarAction[] = [
    {
      id: 'clipboard.cut',
      label: 'Cut',
      icon: Scissors,
      disabled: !canCut,
      shortcut: formatBinding('mod+x'),
      onSelect: () => void clipboardAction('cut'),
    },
    {
      id: 'clipboard.copy',
      label: 'Copy',
      icon: Copy,
      disabled: !canCopy,
      shortcut: formatBinding('mod+c'),
      onSelect: () => void clipboardAction('copy'),
    },
    {
      id: 'clipboard.paste',
      label: 'Paste',
      icon: ClipboardPaste,
      disabled: !canPaste,
      shortcut: formatBinding('mod+v'),
      onSelect: () => void clipboardAction('paste'),
    },
    {
      id: 'clipboard.select-all',
      label: 'Select all',
      icon: TextSelect,
      disabled: !canSelectAll,
      shortcut: formatBinding('mod+a'),
      onSelect: () => void clipboardAction('selectAll'),
    },
    {
      id: 'clipboard.history',
      label: 'Clipboard history…',
      icon: ClipboardList,
      separatorBefore: true,
      shortcut: shortcutLabel('edit.clipboard-history'),
      onSelect: openClipboardManager,
    },
  ];
  const clipboardItems = (
    <ToolbarDropdownItems
      items={customizeContextActions(clipboardActionList, 'clipboard', menuConfig)}
    />
  );

  const submenu = (label: string, icon: ReactNode, items: ReactNode) => (
    <DropdownMenuSub key={label}>
      <DropdownMenuSubTrigger>
        {icon} {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-max min-w-60 max-w-(--available-width) max-h-[min(70vh,var(--available-height))] overflow-y-auto">
        {items}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );

  const clipboardSubmenu = submenu(
    contextGroupLabel('Clipboard', 'clipboard', menuConfig),
    <Clipboard />,
    clipboardItems,
  );

  // Contributions of the TARGET's panel (right-clicking a non-active tab
  // or sidebar item must not show the active panel's tools).
  const contributions = getToolbarContributions(targetPanelId);

  // Target actions: registered providers for what was clicked, plus
  // built-ins for tab / link / image targets.
  const targetInfo = menu?.targetInfo;
  const builtinTargetActions: ToolbarAction[] = [];
  if (targetInfo?.type === 'tab' && targetInfo.panelId) {
    const id = targetInfo.panelId;
    const previewPath = useAppStore.getState().previewFile;
    const isPinned = useAppStore.getState().pinnedPanelIds.includes(id);
    const hasClosed = useAppStore.getState().closedFiles.length > 0;
    const editorPath = id.startsWith('editor:') ? id.slice('editor:'.length) : null;
    const isReadonly = editorPath
      ? useAppStore.getState().readonlyFiles.includes(editorPath)
      : false;
    if (previewPath && id === `editor:${previewPath}`) {
      builtinTargetActions.push({
        id: 'tab.keep-open',
        label: 'Keep Open',
        onSelect: () => keepEditorTabOpen(previewPath),
      });
    }
    builtinTargetActions.push(
      {
        id: 'tab.activate',
        label: 'Open',
        icon: AppWindow,
        onSelect: () => activatePanelById(id),
      },
      {
        id: 'tab.float',
        label: 'Float tab',
        icon: PictureInPicture2,
        shortcut: bindingLabel('view.float') ?? undefined,
        onSelect: () => floatPanelById(id),
      },
      {
        id: 'tab.split-right',
        label: 'Split right',
        icon: Columns2,
        onSelect: () => split('right'),
      },
      {
        id: 'tab.split-below',
        label: 'Split below',
        icon: Rows2,
        onSelect: () => split('below'),
      },
      ...(editorPath
        ? [
            {
              id: 'tab.toggle-readonly',
              label: isReadonly ? 'Make writable' : 'Make readonly',
              icon: Lock,
              onSelect: () => {
                if (useAppStore.getState().toggleReadonlyFile(editorPath) === 'dirty') {
                  toast.add({
                    title: 'Save first',
                    description: 'A file with unsaved changes cannot become readonly.',
                  });
                }
              },
            },
          ]
        : []),
      {
        id: 'tab.pin',
        label: isPinned ? 'Unpin tab' : 'Pin tab',
        onSelect: () => togglePinPanelById(id),
      },
      ...(hasClosed
        ? [
            {
              id: 'tab.reopen-closed',
              label: 'Reopen closed editor',
              shortcut: bindingLabel('window.reopen-closed') ?? undefined,
              onSelect: reopenClosedEditor,
            },
          ]
        : []),
      { id: 'tab.close', label: 'Close', icon: X, onSelect: () => closePanelById(id) },
      {
        id: 'tab.close-others',
        label: 'Close others',
        onSelect: () => closeOtherPanels(id),
      },
      {
        id: 'tab.close-right',
        label: 'Close to the right',
        onSelect: () => closePanelsToRight(id),
      },
    );
  } else if (targetInfo?.type === 'link' && targetInfo.payload.href) {
    const href = targetInfo.payload.href;
    builtinTargetActions.push(
      {
        id: 'link.open',
        label: 'Open link',
        icon: ExternalLink,
        onSelect: () => window.open(href, '_blank', 'noreferrer'),
      },
      {
        id: 'link.copy',
        label: 'Copy link address',
        icon: Copy,
        onSelect: () => void writeClipboardText(href, { source: 'Link' }),
      },
    );
  } else if (targetInfo?.type === 'image' && targetInfo.payload.src) {
    const src = targetInfo.payload.src;
    builtinTargetActions.push(
      {
        id: 'image.open',
        label: 'Open image',
        icon: ExternalLink,
        onSelect: () => window.open(src, '_blank', 'noreferrer'),
      },
      {
        id: 'image.copy-url',
        label: 'Copy image address',
        icon: Copy,
        onSelect: () => void writeClipboardText(src, { source: 'Image' }),
      },
    );
  }
  // Custom actions from the customization layer, executed against the
  // clicked target (templates filled from its payload).
  const runCustomAction = (kind: string, value: string, confirm?: boolean) => {
    const filled = fillContextTemplate(value, targetInfo?.payload ?? {}, targetInfo?.label);
    if (confirm && !window.confirm(`Run “${filled}”?`)) return;
    switch (kind) {
      case 'command':
        if (!runCommandById(filled) && !runActiveToolbarAction(filled)) {
          toast.add({ title: 'Unknown command', description: filled });
        }
        break;
      case 'panel':
        if ((PANEL_IDS as readonly string[]).includes(filled)) openPanel(filled as PanelId);
        else toast.add({ title: 'Unknown panel', description: filled });
        break;
      case 'file':
        openFileInEditor(filled);
        break;
      case 'url': {
        let url: URL | null = null;
        try {
          url = new URL(filled);
        } catch {
          url = null;
        }
        if (url && ['http:', 'https:', 'mailto:'].includes(url.protocol)) {
          window.open(url.href, '_blank', 'noreferrer');
        } else {
          toast.add({ title: 'Blocked URL', description: filled });
        }
        break;
      }
      case 'shell':
        openPanel('terminal');
        window.dispatchEvent(
          new CustomEvent('dockflow:terminal-run', { detail: { command: filled } }),
        );
        break;
    }
  };
  const customActions: ToolbarAction[] = targetInfo
    ? menuConfig.customActions
        .filter(
          (action) =>
            !action.targets ||
            action.targets.length === 0 ||
            action.targets.includes('*') ||
            action.targets.includes(targetInfo.type),
        )
        .map((action) => ({
          id: `custom:${action.id}`,
          label: action.label,
          group: action.group,
          onSelect: () => runCustomAction(action.kind, action.value, action.confirm),
        }))
    : [];

  const targetScope = targetInfo?.type ?? 'empty';
  const customizedTarget = customizeContextActions(
    targetInfo
      ? [...resolveContextActions(targetInfo), ...builtinTargetActions, ...customActions]
      : customActions,
    targetScope,
    menuConfig,
  );
  // Grouped target actions (custom group assignment) become submenus;
  // primary/ungrouped stay top-level.
  const targetGrouped = groupContextActions(
    customizedTarget.map((action) =>
      action.group && action.group !== 'primary' ? action : { ...action, group: 'primary' },
    ),
    contextGroupOrder(targetScope, menuConfig),
  );
  const targetActions = targetGrouped.primary;
  const targetItems =
    targetActions.length > 0 ? <ToolbarDropdownItems items={targetActions} /> : null;
  const sendToSubmenu =
    targetInfo && hasContextProducer(targetInfo.type)
      ? submenu(
          'Send to',
          <Command />,
          <ToolbarDropdownItems
            items={[
              {
                id: 'context.send-percy',
                label: 'Percy',
                onSelect: () => void sendTargetToComposer(targetInfo, { kind: 'percy' }),
              },
              {
                id: 'context.send-chat',
                label: 'Chat',
                onSelect: () => void sendTargetToComposer(targetInfo, { kind: 'chat' }),
              },
              {
                id: 'context.send-agent',
                label: 'Agent…',
                onSelect: () => void sendTargetToComposer(targetInfo, { kind: 'acp' }),
              },
            ]}
          />,
        )
      : null;
  const providerExtrasList = customizeContextActions(providerExtraActions, targetScope, menuConfig);
  const providerExtras =
    providerExtrasList.length > 0 ? <ToolbarDropdownItems items={providerExtrasList} /> : null;
  const targetHeader = targetInfo?.label ? (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="max-w-52 truncate">{targetInfo.label}</DropdownMenuLabel>
    </DropdownMenuGroup>
  ) : null;

  const groupIcons: Record<string, ReactNode> = {
    Clipboard: <Clipboard />,
    Panel: <SquareDashed />,
    Window: <AppWindow />,
    Layout: <LayoutDashboard />,
    View: <Eye />,
    App: <Command />,
  };
  const groupSubmenus = (groups: { name: string; items: ToolbarAction[] }[], scope: string) =>
    groups.map((group) =>
      submenu(
        contextGroupLabel(group.name, scope, menuConfig),
        groupIcons[group.name] ?? <SquareDashed />,
        <ToolbarDropdownItems items={group.items} />,
      ),
    );
  const targetGroupSubmenus = groupSubmenus(targetGrouped.groups, targetScope);

  // Panel contributions: primary actions top-level (only when the target
  // has no actions of its own), the rest grouped into submenus.
  const grouped = groupContextActions(
    customizeContextActions(contributions.context, targetScope, menuConfig),
    contextGroupOrder(targetScope, menuConfig),
  );
  const contributionSubmenus = groupSubmenus(grouped.groups, targetScope);
  const primaryItems =
    targetActions.length === 0 && grouped.primary.length > 0 ? (
      <ToolbarDropdownItems items={grouped.primary} />
    ) : null;

  const panelMenu = contributions.menus.panel;
  const panelMenuItems = panelMenu
    ? customizeContextActions(panelMenu.items, targetScope, menuConfig)
    : [];
  const panelMenuSubmenu =
    panelMenu && panelMenuItems.length > 0
      ? submenu(
          contextGroupLabel(panelMenu.label, targetScope, menuConfig),
          <SquareDashed />,
          <ToolbarDropdownItems items={panelMenuItems} />,
        )
      : null;

  const pinnableId =
    targetPanelId !== null && (PANEL_IDS as readonly string[]).includes(targetPanelId)
      ? targetPanelId
      : null;
  const pinAction: ToolbarAction | null = pinnableId
    ? {
        id: 'window.pin',
        label: pinnedPanels.includes(pinnableId) ? 'Unpin app' : 'Pin app',
        icon: Pin,
        separatorBefore: false,
        onSelect: () => {
          const next = pinnedPanels.includes(pinnableId)
            ? pinnedPanels.filter((entry) => entry !== pinnableId)
            : [...pinnedPanels, pinnableId];
          updateSettingsValues({ 'general.pinnedPanels': next });
        },
      }
    : null;

  const editLayoutAction: ToolbarAction = {
    id: 'layout.edit-shell',
    label: shellEditMode ? 'Exit shell layout edit mode' : 'Edit shell layout',
    icon: LayoutGrid,
    shortcut: shortcutLabel('view.edit-shell-layout'),
    onSelect: () => setShellEditMode(!shellEditMode),
  };
  const editLayoutItems = customizeContextActions(
    [{ ...editLayoutAction, id: 'app.edit-shell-layout' }],
    'app',
    menuConfig,
  );
  const editLayoutItem =
    editLayoutItems.length > 0 ? <ToolbarDropdownItems items={editLayoutItems} /> : null;

  // Any shell element (titlebar / status bar / sidebar instance or a
  // pinned-apps surface): Configure… opens layout edit mode with the
  // element selected — inspector carries its instance settings plus
  // every global setting it owns — and Remove element deletes it
  // (pinned surfaces hide via their placement setting). Re-add from
  // Edit shell layout's palette.
  const shellElementInfo = targetInfo?.shellElement;
  const shellElementDef = shellElementInfo
    ? SHELL_ELEMENT_MAP.get(shellElementInfo.elementId)
    : undefined;
  // Right-clicking the status bar: toggle each status item's visibility
  // (shell elements placed in the bar + the active panel's contributed
  // items), persisted in general.hiddenStatusItems per profile.
  const statusItemToggleActions: ToolbarAction[] =
    shellElementInfo?.region === 'statusbar'
      ? [
          {
            id: 'shell.toggle-status-items',
            label: 'Status bar items',
            icon: Eye,
            submenu: [
              ...[
                ...new Map(
                  useAppStore
                    .getState()
                    .shellLayout.regions.statusbar.filter(
                      (instance) =>
                        instance.elementId !== 'spacer' && instance.elementId !== 'separator',
                    )
                    .map((instance) => [instance.elementId, instance] as const),
                ).values(),
              ].map((instance) => ({
                id: `shell.status-item.${instance.elementId}`,
                label: SHELL_ELEMENT_MAP.get(instance.elementId)?.label ?? instance.elementId,
                checked: isStatusItemVisible(hiddenStatusItems, instance.elementId),
                onSelect: () =>
                  updateSettingsValues({
                    'general.hiddenStatusItems': toggleHiddenStatusItem(
                      hiddenStatusItems,
                      instance.elementId,
                    ),
                  }),
              })),
              ...getToolbarContributions(useAppStore.getState().activePanelId).status.map(
                (item, index) => ({
                  id: `shell.status-item.${item.id}`,
                  label: item.label,
                  checked: isStatusItemVisible(hiddenStatusItems, item.id),
                  separatorBefore: index === 0,
                  onSelect: () =>
                    updateSettingsValues({
                      'general.hiddenStatusItems': toggleHiddenStatusItem(
                        hiddenStatusItems,
                        item.id,
                      ),
                    }),
                }),
              ),
            ],
          },
        ]
      : [];
  const shellElementActions: ToolbarAction[] = shellElementInfo
    ? [
        ...statusItemToggleActions,
        {
          id: 'shell.configure-element',
          label: `Configure ${shellElementDef?.label ?? shellElementInfo.elementId}…`,
          icon: Settings,
          onSelect: () => {
            const config = useAppStore.getState().shellLayout;
            const found = shellElementInfo.instanceId
              ? { instance: { instanceId: shellElementInfo.instanceId } }
              : findShellElementInstance(config, shellElementInfo.elementId);
            if (found) {
              useAppStore.getState().setSelectedShellInstance(found.instance.instanceId);
            }
            setShellEditMode(true);
          },
        },
        {
          id: 'shell.remove-element',
          label: 'Remove element',
          icon: Trash2,
          separatorBefore: false,
          onSelect: () => {
            if (shellElementInfo.instanceId) {
              removeShellElementInstance(shellElementInfo.instanceId);
            } else if (shellElementInfo.elementId === 'pinned-list') {
              updateSettingsValues({ 'general.pinnedPlacement': 'hidden' });
            } else {
              const found = findShellElementInstance(
                useAppStore.getState().shellLayout,
                shellElementInfo.elementId,
              );
              if (found) removeShellElementInstance(found.instance.instanceId);
            }
            toast.add({
              title: `${shellElementDef?.label ?? 'Element'} removed`,
              description: 'Re-add it from Edit shell layout.',
            });
          },
        },
      ]
    : [];
  const shellElementItems =
    shellElementActions.length > 0 ? (
      <ToolbarDropdownItems
        items={customizeContextActions(shellElementActions, 'shell-element', menuConfig)}
      />
    ) : null;

  const scopedSubmenu = (
    scope: string,
    label: string,
    icon: ReactNode,
    actions: ToolbarAction[],
  ) => {
    const items = customizeContextActions(actions, scope, menuConfig);
    return items.length > 0
      ? submenu(
          contextGroupLabel(label, scope, menuConfig),
          icon,
          <ToolbarDropdownItems items={items} />,
        )
      : null;
  };

  const windowSubmenu = scopedSubmenu('window', 'Window', <AppWindow />, [
    ...(pinAction ? [pinAction] : []),
    ...windowActionList.map((action, index) =>
      pinAction && index === 0 ? { ...action, separatorBefore: true } : action,
    ),
  ]);
  const layoutSubmenu = scopedSubmenu('layout', 'Layout', <LayoutDashboard />, [
    {
      id: 'layout.save',
      label: 'Save layout',
      icon: Save,
      shortcut: shortcutLabel('view.save-layout'),
      onSelect: () => {
        saveLayout();
        toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
      },
    },
    {
      id: 'layout.reset',
      label: 'Reset layout (close all)',
      icon: RotateCcw,
      shortcut: shortcutLabel('view.reset-layout'),
      onSelect: () => {
        resetLayout();
        toast.add({ title: 'Layout reset — workspace empty' });
      },
    },
    { ...editLayoutAction, separatorBefore: true },
  ]);
  const viewSubmenu = scopedSubmenu('view', 'View', <Eye />, [
    {
      id: 'view.toggle-sidebar',
      label: 'Toggle sidebar',
      icon: PanelLeft,
      shortcut: shortcutLabel('view.toggle-sidebar'),
      onSelect: toggleSidebar,
    },
    {
      id: 'view.toggle-secondary-sidebar',
      label: 'Toggle secondary sidebar',
      icon: PanelLeft,
      shortcut: shortcutLabel('view.toggle-secondary-sidebar'),
      onSelect: toggleSecondarySidebar,
    },
    {
      id: 'view.toggle-secondary-panel',
      label: 'Toggle secondary panel',
      icon: PanelBottom,
      shortcut: shortcutLabel('view.toggle-secondary-panel'),
      onSelect: toggleSecondaryPanel,
    },
    {
      id: 'view.panels',
      label: 'Panels',
      icon: LayoutGrid,
      submenu: PANEL_IDS.map((id) => ({
        id: `view.panel.${id}`,
        label: panelTitle(id),
        onSelect: () => openPanel(id),
      })),
    },
  ]);
  const appSubmenu = scopedSubmenu('app', 'App', <Command />, [
    {
      id: 'app.palette',
      label: 'Command palette',
      icon: Command,
      shortcut: shortcutLabel('palette.open'),
      onSelect: onOpenPalette,
    },
    {
      id: 'app.settings',
      label: 'Settings',
      icon: Settings,
      onSelect: () => openPanel('settings'),
    },
  ]);
  const findInFilesItems = customizeContextActions(
    [
      {
        id: 'app.find-in-files',
        label: 'Find in files…',
        icon: Search,
        shortcut: shortcutLabel('palette.open'),
        onSelect: onOpenPalette,
      },
    ],
    'app',
    menuConfig,
  );

  // Shared tail for non-input contexts: grouped submenus only.
  const submenuTail = (
    <>
      {clipboardSubmenu}
      {targetGroupSubmenus}
      {contributionSubmenus}
      {panelMenuSubmenu}
      {windowSubmenu}
      {layoutSubmenu}
      {viewSubmenu}
      {appSubmenu}
    </>
  );

  return (
    <DropdownMenu
      open={menu !== null}
      onOpenChange={(open) => {
        if (!open) setMenu(null);
      }}
    >
      {menu ? (
        <DropdownMenuContent
          className="w-max min-w-60 max-w-(--available-width)"
          side="bottom"
          align="start"
          sideOffset={0}
          anchor={{
            getBoundingClientRect: () =>
              ({
                x: menu.x,
                y: menu.y,
                top: menu.y,
                left: menu.x,
                right: menu.x,
                bottom: menu.y,
                width: 0,
                height: 0,
              }) as DOMRect,
          }}
        >
          {menu.context === 'input' ? (
            <>
              {targetHeader}
              {targetItems}
              {sendToSubmenu}
              {targetItems ? <DropdownMenuSeparator /> : null}
              {providerExtras}
              {providerExtras ? <DropdownMenuSeparator /> : null}
              {clipboardItems}
              {shellElementItems ? <DropdownMenuSeparator /> : null}
              {shellElementItems}
              {targetGroupSubmenus}
            </>
          ) : menu.context === 'tab' ? (
            <>
              {targetHeader}
              {targetItems}
              {sendToSubmenu}
              {providerExtras}
              {primaryItems}
              {targetItems || providerExtras || primaryItems ? <DropdownMenuSeparator /> : null}
              {shellElementItems}
              {shellElementItems ? <DropdownMenuSeparator /> : null}
              {submenuTail}
            </>
          ) : menu.context === 'editor' ? (
            <>
              {targetHeader}
              {targetItems}
              {sendToSubmenu}
              {targetItems ? <DropdownMenuSeparator /> : null}
              {providerExtras}
              {providerExtras ? <DropdownMenuSeparator /> : null}
              {clipboardItems}
              <DropdownMenuSeparator />
              {primaryItems}
              {findInFilesItems.length > 0 ? (
                <ToolbarDropdownItems items={findInFilesItems} />
              ) : null}
              <DropdownMenuSeparator />
              {targetGroupSubmenus}
              {contributionSubmenus}
              {panelMenuSubmenu}
              {windowSubmenu}
              {layoutSubmenu}
              {viewSubmenu}
              {appSubmenu}
            </>
          ) : (
            <>
              {menu.context === 'chrome' && menu.targetInfo.type === 'chrome' ? (
                <>
                  {editLayoutItem}
                  <DropdownMenuSeparator />
                </>
              ) : null}
              {targetHeader}
              {targetItems}
              {sendToSubmenu}
              {providerExtras}
              {primaryItems}
              {targetItems || providerExtras || primaryItems ? <DropdownMenuSeparator /> : null}
              {shellElementItems}
              {shellElementItems ? <DropdownMenuSeparator /> : null}
              {submenuTail}
            </>
          )}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  );
}
