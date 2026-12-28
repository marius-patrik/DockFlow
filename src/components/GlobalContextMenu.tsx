import {
  AppWindow,
  Clipboard,
  Command,
  Eye,
  LayoutDashboard,
  Pin,
  SquareDashed,
} from 'lucide-react';
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { LayoutGrid } from '@/components/AnimatedIcon';
import { buildBuiltinTargetActions } from '@/components/context-menu/builtin-target-actions';
import {
  buildClipboardActions,
  runClipboardAction,
} from '@/components/context-menu/clipboard-actions';
import { contextSubmenu } from '@/components/context-menu/context-submenu';
import { buildCustomActions } from '@/components/context-menu/custom-actions';
import type { MenuState } from '@/components/context-menu/menu-state';
import {
  buildAppActions,
  buildFindInFilesActions,
  buildLayoutActions,
  buildViewActions,
} from '@/components/context-menu/scoped-action-lists';
import { buildShellElementActions } from '@/components/context-menu/shell-element-actions';
import { buildWindowActions } from '@/components/context-menu/window-actions';
import { ToolbarDropdownItems } from '@/components/toolbar-items';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import {
  type ClipboardContextProvider,
  editableOf,
  findClipboardProvider,
  isReadOnlyEditable,
  isSensitiveTarget,
  selectionHtml,
  selectionTextIn,
} from '@/lib/clipboard';
import { hasContextProducer, sendTargetToComposer } from '@/lib/context-bus';
import {
  contextGroupLabel,
  contextGroupOrder,
  customizeContextActions,
  parseContextMenuConfig,
  resolveContextMenuSections,
} from '@/lib/context-menu-config';
import {
  type ContextTarget,
  type MenuContext,
  resolveContextActions,
  resolveContextTarget,
} from '@/lib/context-target';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { PANEL_IDS, splitPanelById } from '@/lib/layout';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { parseHiddenStatusItems } from '@/lib/status-items';
import { getToolbarContributions, groupContextActions, type ToolbarAction } from '@/lib/toolbar';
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
 * Clipboard options always sit at root, never in a submenu, in every
 * profile (Patrik 2026-12-28); when the target supplies its own
 * cut/copy/paste those replace the generic duplicates at root. The menu
 * is assembled from named sections whose order/visibility/root-vs-submenu
 * the context-menu config layer controls per scope (see
 * resolveContextMenuSections) — profile context-menu.json files use that
 * to replicate native Windows/macOS/VS Code menus as data.
 */

/** One right-click, captured by the host before this chunk loads. */
export interface ContextMenuRequest {
  nonce: number;
  x: number;
  y: number;
  context: MenuContext;
  target: HTMLElement | null;
  provider?: ClipboardContextProvider | null;
  targetInfo?: ContextTarget;
}

export function GlobalContextMenu({
  onOpenPalette,
  request,
}: {
  onOpenPalette: () => void;
  request: ContextMenuRequest | null;
}) {
  const { toggleSidebar } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  useKeybindingsVersion();
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // Customization layer (settings / profile context-menu.yaml): filters,
  // renames, reorders, regroups hook actions + custom actions.
  const rawMenuConfig = useSetting<unknown>('general.contextMenu');
  const menuConfig = parseContextMenuConfig(rawMenuConfig);
  const hiddenStatusItems = parseHiddenStatusItems(
    useSetting<unknown>('general.hiddenStatusItems'),
  );

  const openMenu = useCallback(
    (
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
    },
    [],
  );

  const handledNonce = useRef(0);
  useEffect(() => {
    if (!request || request.nonce === handledNonce.current) return;
    handledNonce.current = request.nonce;
    openMenu(
      request.x,
      request.y,
      request.context,
      request.target,
      request.provider,
      request.targetInfo,
    );
  }, [request, openMenu]);

  const targetPanelId = menu?.targetInfo.panelId ?? activePanelId;
  const split = (direction: 'right' | 'below') => {
    if (!targetPanelId || !splitPanelById(direction, targetPanelId)) {
      toast.add({ title: 'Nothing to split', description: 'Panel is alone in its group.' });
    }
  };
  const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
  const windowActionList = buildWindowActions(targetPanelId, split);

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

  // Clipboard actions run via runClipboardAction (context-menu/clipboard-actions).

  const providerExtraActions: ToolbarAction[] = (provider?.extraItems ?? []).map((item) => ({
    id: item.id,
    label: item.label,
    disabled: item.disabled,
    onSelect: item.onSelect,
  }));

  const clipboardActionList = buildClipboardActions(
    { canCut, canCopy, canPaste, canSelectAll },
    (action) => {
      if (menu) void runClipboardAction(menu, editableWritable, action);
    },
  );
  const submenu = contextSubmenu;

  // Contributions of the TARGET's panel (right-clicking a non-active tab
  // or sidebar item must not show the active panel's tools).
  const contributions = getToolbarContributions(targetPanelId);

  // Target actions: registered providers for what was clicked, plus
  // built-ins for tab / link / image targets.
  const targetInfo = menu?.targetInfo;
  const builtinTargetActions = buildBuiltinTargetActions(targetInfo, split);
  const customActions = buildCustomActions(targetInfo, menuConfig);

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
  // Clipboard at root in every profile. A target with its own
  // cut/copy/paste (files, …) replaces the generic duplicate; the rest
  // (select all, history) always render at root.
  const targetActionIds = new Set(customizedTarget.map((action) => action.id));
  const clipboardItems = (
    <ToolbarDropdownItems
      items={customizeContextActions(
        clipboardActionList.filter((action) => {
          const verb = action.id.replace('clipboard.', '');
          return !['cut', 'copy', 'paste'].some(
            (candidate) =>
              candidate === verb &&
              [...targetActionIds].some((id) => id.endsWith(`.${candidate}`)),
          );
        }),
        'clipboard',
        menuConfig,
      )}
    />
  );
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
                id: 'context.send-assistant',
                label: 'Assistant',
                onSelect: () => void sendTargetToComposer(targetInfo, { kind: 'assistant' }),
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
  const groupSections = (
    groups: { name: string; items: ToolbarAction[] }[],
    scope: string,
    root: boolean,
  ) =>
    groups.length === 0 ? null : root ? (
      <>
        {groups.map((group) => (
          <ToolbarDropdownItems
            key={group.name}
            items={group.items.map((item, index) =>
              index === 0 ? { ...item, separatorBefore: true } : item,
            )}
          />
        ))}
      </>
    ) : (
      <>
        {groups.map((group) =>
          submenu(
            contextGroupLabel(group.name, scope, menuConfig),
            groupIcons[group.name] ?? <SquareDashed />,
            <ToolbarDropdownItems items={group.items} />,
          ),
        )}
      </>
    );

  // Panel contributions: primary actions top-level (only when the target
  // has no actions of its own), the rest grouped into submenus.
  const grouped = groupContextActions(
    customizeContextActions(contributions.context, targetScope, menuConfig),
    contextGroupOrder(targetScope, menuConfig),
  );
  const contributionGroups = grouped.groups;
  const primaryItems =
    targetActions.length === 0 && grouped.primary.length > 0 ? (
      <ToolbarDropdownItems items={grouped.primary} />
    ) : null;

  const panelMenu = contributions.menus.panel;
  const panelMenuItems = panelMenu
    ? customizeContextActions(panelMenu.items, targetScope, menuConfig)
    : [];
  const panelSection = (root: boolean) =>
    panelMenu && panelMenuItems.length > 0 ? (
      root ? (
        <ToolbarDropdownItems items={panelMenuItems} />
      ) : (
        submenu(
          contextGroupLabel(panelMenu.label, targetScope, menuConfig),
          <SquareDashed />,
          <ToolbarDropdownItems items={panelMenuItems} />,
        )
      )
    ) : null;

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
  const shellElementActions = buildShellElementActions(
    targetInfo,
    hiddenStatusItems,
    setShellEditMode,
  );
  const shellElementItems =
    shellElementActions.length > 0 ? (
      <ToolbarDropdownItems
        items={customizeContextActions(shellElementActions, 'shell-element', menuConfig)}
      />
    ) : null;

  const scopedSection = (
    scope: string,
    label: string,
    icon: ReactNode,
    actions: ToolbarAction[],
    root: boolean,
  ) => {
    const items = customizeContextActions(actions, scope, menuConfig);
    if (items.length === 0) return null;
    return root ? (
      <ToolbarDropdownItems items={items} />
    ) : (
      submenu(
        contextGroupLabel(label, scope, menuConfig),
        icon,
        <ToolbarDropdownItems items={items} />,
      )
    );
  };

  const windowActions = [
    ...(pinAction ? [pinAction] : []),
    ...windowActionList.map((action, index) =>
      pinAction && index === 0 ? { ...action, separatorBefore: true } : action,
    ),
  ];
  const findInFilesItems = customizeContextActions(
    buildFindInFilesActions(onOpenPalette),
    'app',
    menuConfig,
  );

  // Named sections; config controls order/visibility/root-vs-submenu
  // per scope. Clipboard is always root (resolveContextMenuSections).
  const sectionNode = (id: string, root: boolean): ReactNode => {
    switch (id) {
      case 'edit-layout':
        return menu?.context === 'chrome' && menu.targetInfo.type === 'chrome'
          ? editLayoutItem
          : null;
      case 'target':
        return targetItems;
      case 'send-to':
        return sendToSubmenu;
      case 'provider-extras':
        return providerExtras;
      case 'primary':
        return primaryItems;
      case 'clipboard':
        return clipboardItems;
      case 'find-in-files':
        return findInFilesItems.length > 0 ? (
          <ToolbarDropdownItems items={findInFilesItems} />
        ) : null;
      case 'shell-element':
        return shellElementItems;
      case 'target-groups':
        return groupSections(targetGrouped.groups, targetScope, root);
      case 'contributions':
        return groupSections(contributionGroups, targetScope, root);
      case 'panel':
        return panelSection(root);
      case 'window':
        return scopedSection('window', 'Window', <AppWindow />, windowActions, root);
      case 'layout':
        return scopedSection(
          'layout',
          'Layout',
          <LayoutDashboard />,
          buildLayoutActions(editLayoutAction),
          root,
        );
      case 'view':
        return scopedSection('view', 'View', <Eye />, buildViewActions(toggleSidebar), root);
      case 'app':
        return scopedSection('app', 'App', <Command />, buildAppActions(onOpenPalette), root);
      default:
        return null;
    }
  };

  const canonicalSections: Record<string, string[]> = {
    input: ['target', 'send-to', 'provider-extras', 'clipboard', 'shell-element', 'target-groups'],
    editor: [
      'target',
      'send-to',
      'provider-extras',
      'clipboard',
      'primary',
      'find-in-files',
      'target-groups',
      'contributions',
      'panel',
      'window',
      'layout',
      'view',
      'app',
    ],
    tab: [
      'target',
      'send-to',
      'provider-extras',
      'primary',
      'clipboard',
      'shell-element',
      'target-groups',
      'contributions',
      'panel',
      'window',
      'layout',
      'view',
      'app',
    ],
    generic: [
      'edit-layout',
      'target',
      'send-to',
      'provider-extras',
      'primary',
      'clipboard',
      'shell-element',
      'target-groups',
      'contributions',
      'panel',
      'window',
      'layout',
      'view',
      'app',
    ],
    chrome: [
      'edit-layout',
      'target',
      'send-to',
      'provider-extras',
      'primary',
      'clipboard',
      'shell-element',
      'target-groups',
      'contributions',
      'panel',
      'window',
      'layout',
      'view',
      'app',
    ],
  };

  const renderedSections = menu
    ? resolveContextMenuSections(
        targetScope,
        menuConfig,
        canonicalSections[menu.context] ?? canonicalSections.generic,
      )
        .map((section) => ({ id: section.id, node: sectionNode(section.id, section.root) }))
        .filter((section) => section.node !== null)
    : [];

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
          {targetHeader}
          {renderedSections.map((section, index) => (
            <Fragment key={section.id}>
              {index > 0 ? <DropdownMenuSeparator /> : null}
              {section.node}
            </Fragment>
          ))}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  );
}
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
 * The menu stays short by construction: only context-relevant actions are
 * top-level (clipboard in inputs/editors, the panel's primary contribution,
 * provider extras, "Edit shell layout" on chrome). Everything else lives in
 * grouped submenus — Clipboard, Panel (contributions by `group`/`priority`,
 * see `groupContextActions`), Window, Layout, View, App.
  // Customization layer (settings / profile context-menu.json): filters,
  // Scope comes from the click itself (panel content ancestry / tab),
  // never the active panel: sidebar, shell chrome, dialogs and layout
  // editing must not inherit the active panel's menu.
  const targetPanelId = menu?.targetInfo.panelId ?? null;
  const inPanelContent = Boolean(menu?.targetInfo.inPanelContent);
  const layoutEditing = shellEditMode && Boolean(menu?.targetInfo.shellElement);
  const providerExtraActions: ToolbarAction[] = (
    layoutEditing ? [] : (provider?.extraItems ?? [])
  ).map((item) => ({
      items={customizeContextActions(clipboardActionList, 'clipboard', menuConfig)}
  const clipboardSubmenu = submenu(
    contextGroupLabel('Clipboard', 'clipboard', menuConfig),
    <Clipboard />,
    clipboardItems,
  const contributions = getToolbarContributions(
    inPanelContent && !layoutEditing ? targetPanelId : null,
    layoutEditing
      ? []
      : targetInfo
        ? [...resolveContextActions(targetInfo), ...builtinTargetActions, ...customActions]
        : customActions,
    !layoutEditing && targetInfo && hasContextProducer(targetInfo.type)
                id: 'context.send-percy',
                label: 'Percy',
                onSelect: () => void sendTargetToComposer(targetInfo, { kind: 'percy' }),
  const groupSubmenus = (groups: { name: string; items: ToolbarAction[] }[], scope: string) =>
    groups.map((group) =>
        contextGroupLabel(group.name, scope, menuConfig),
        groupIcons[group.name] ?? <SquareDashed />,
        <ToolbarDropdownItems items={group.items} />,
      ),
  const targetGroupSubmenus = groupSubmenus(targetGrouped.groups, targetScope);
  const contributionSubmenus = groupSubmenus(grouped.groups, targetScope);
  const panelMenuSubmenu =
    panelMenu && panelMenuItems.length > 0
    inPanelContent &&
    targetPanelId !== null &&
    (PANEL_IDS as readonly string[]).includes(targetPanelId)
  const scopedSubmenu = (
    return items.length > 0
          contextGroupLabel(label, scope, menuConfig),
          icon,
          <ToolbarDropdownItems items={items} />,
  const windowSubmenu = scopedSubmenu(
    'window',
    'Window',
    <AppWindow />,
    inPanelContent && targetPanelId && !layoutEditing
      ? [
          ...(pinAction ? [pinAction] : []),
          ...windowActionList.map((action, index) =>
            pinAction && index === 0 ? { ...action, separatorBefore: true } : action,
        ]
      : [],
  const layoutSubmenu = scopedSubmenu(
    'layout',
    'Layout',
    <LayoutDashboard />,
    buildLayoutActions(editLayoutAction),
  const viewSubmenu = scopedSubmenu('view', 'View', <Eye />, buildViewActions(toggleSidebar));
  const appSubmenu = scopedSubmenu('app', 'App', <Command />, buildAppActions(onOpenPalette));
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
