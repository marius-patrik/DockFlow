import {
  ClipboardList,
  ClipboardPaste,
  Columns2,
  Command,
  PanelLeft,
  PictureInPicture2,
  Rows2,
  Save,
  Scissors,
  TextSelect,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Copy,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Search,
  Settings,
  X,
} from '@/components/AnimatedIcon';
import { ToolbarDropdownItems } from '@/components/toolbar-items';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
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
import { bindingLabel, formatBinding, useKeybindingsVersion } from '@/lib/keybindings';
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
} from '@/lib/layout';
import { updateSettingsValues } from '@/lib/settings';
import { useActiveToolbarContributions } from '@/lib/toolbar';
import { useAppStore } from '@/store/app-store';

/**
 * Full custom right-click menu for the whole app.
 *
 * Built on the Base UI Menu primitive (shadcn DropdownMenu) with a virtual
 * anchor at the cursor, so collision flipping/clamping, Esc-to-close and
 * arrow-key navigation come from the primitive.
 *
 * Contexts, detected from the right-click target:
 * - existing shadcn ContextMenu triggers (file explorer, database tables):
 *   deferred to — those menus carry their own clipboard items.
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
 * - everywhere else: generic app menu (also ends with "Edit shell layout").
 */

type MenuContext = 'generic' | 'tab' | 'editor' | 'input' | 'chrome';

interface MenuState {
  x: number;
  y: number;
  context: MenuContext;
  provider: ClipboardContextProvider | null;
  editable: HTMLElement | null;
  selection: string;
  selectionHtml: string;
  sensitive: boolean;
  target: HTMLElement | null;
}

function detectContext(target: HTMLElement): MenuContext | null {
  // Defer to more specific menus.
  if (target.closest('[data-slot="context-menu-trigger"]')) return null;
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
  const contributions = useActiveToolbarContributions();
  useKeybindingsVersion();
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  const [menu, setMenu] = useState<MenuState | null>(null);

  useEffect(() => {
    const openMenu = (
      x: number,
      y: number,
      context: MenuContext,
      target: HTMLElement | null,
      providerOverride?: ClipboardContextProvider | null,
    ) => {
      const editable = editableOf(target);
      setMenu({
        x,
        y,
        context,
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
        }>
      ).detail;
      if (detail) openMenu(detail.x, detail.y, 'generic', null, detail.provider);
    };
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('dockflow:context-menu', onForwarded);
    return () => {
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('dockflow:context-menu', onForwarded);
    };
  }, []);

  const split = (direction: 'right' | 'below') => {
    if (!splitPanel(direction)) {
      toast.add({ title: 'Nothing to split', description: 'Panel is alone in its group.' });
    }
  };
  const windowActions = (
    <>
      <DropdownMenuItem onClick={() => split('right')}>
        <Columns2 /> Split right
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => split('below')}>
        <Rows2 /> Split below
      </DropdownMenuItem>
      <DropdownMenuItem onClick={floatActivePanel}>
        <PictureInPicture2 /> Float panel
      </DropdownMenuItem>
      <DropdownMenuItem onClick={maximizeActivePanel}>
        <Maximize2 /> Maximize / restore
      </DropdownMenuItem>
      <DropdownMenuItem onClick={closeActivePanel}>
        <X /> Close panel
      </DropdownMenuItem>
    </>
  );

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

  const clipboardSection = (
    <>
      {(provider?.extraItems ?? []).map((item) => (
        <DropdownMenuItem key={item.id} disabled={item.disabled} onClick={item.onSelect}>
          {item.label}
        </DropdownMenuItem>
      ))}
      {provider?.extraItems?.length ? <DropdownMenuSeparator /> : null}
      <DropdownMenuItem disabled={!canCut} onClick={() => void clipboardAction('cut')}>
        <Scissors /> Cut
        <DropdownMenuShortcut>{formatBinding('mod+x')}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!canCopy} onClick={() => void clipboardAction('copy')}>
        <Copy /> Copy
        <DropdownMenuShortcut>{formatBinding('mod+c')}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!canPaste} onClick={() => void clipboardAction('paste')}>
        <ClipboardPaste /> Paste
        <DropdownMenuShortcut>{formatBinding('mod+v')}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!canSelectAll} onClick={() => void clipboardAction('selectAll')}>
        <TextSelect /> Select all
        <DropdownMenuShortcut>{formatBinding('mod+a')}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onClick={openClipboardManager}>
        <ClipboardList /> Clipboard history…
        <DropdownMenuShortcut>{bindingLabel('edit.clipboard-history')}</DropdownMenuShortcut>
      </DropdownMenuItem>
    </>
  );

  const panelMenuItems = contributions.menus.panel?.items ?? [];
  const panelActionsBlock =
    panelMenuItems.length > 0 ? (
      <>
        <DropdownMenuGroup>
          <DropdownMenuLabel>{contributions.menus.panel?.label}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <ToolbarDropdownItems items={panelMenuItems} />
        <DropdownMenuSeparator />
      </>
    ) : null;

  const contextBlock =
    contributions.context.length > 0 ? (
      <>
        <ToolbarDropdownItems items={contributions.context} />
        <DropdownMenuSeparator />
      </>
    ) : null;
  const activeIsPinnable =
    activePanelId !== null && (PANEL_IDS as readonly string[]).includes(activePanelId);
  const pinItem = activeIsPinnable ? (
    <DropdownMenuItem
      onClick={() => {
        const next = pinnedPanels.includes(activePanelId)
          ? pinnedPanels.filter((entry) => entry !== activePanelId)
          : [...pinnedPanels, activePanelId];
        updateSettingsValues({ 'general.pinnedPanels': next });
      }}
    >
      {pinnedPanels.includes(activePanelId) ? 'Unpin from sidebar' : 'Pin to sidebar'}
    </DropdownMenuItem>
  ) : null;

  const editLayoutItem = (
    <DropdownMenuItem onClick={() => setShellEditMode(!shellEditMode)}>
      <LayoutGrid /> {shellEditMode ? 'Exit shell layout edit mode' : 'Edit shell layout'}
      <DropdownMenuShortcut>{bindingLabel('view.edit-shell-layout')}</DropdownMenuShortcut>
    </DropdownMenuItem>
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
          className="w-60"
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
            clipboardSection
          ) : menu.context === 'tab' ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {activePanelId ? panelTitle(activePanelId) : 'Panel'}
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              {clipboardSection}
              <DropdownMenuSeparator />
              {contextBlock}
              {pinItem}
              <DropdownMenuSeparator />
              {windowActions}
            </>
          ) : menu.context === 'editor' ? (
            <>
              {clipboardSection}
              <DropdownMenuSeparator />
              <ToolbarDropdownItems items={contributions.context} />
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onOpenPalette}>
                <Search /> Find in files…
                <DropdownMenuShortcut>{bindingLabel('palette.open')}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {windowActions}
            </>
          ) : (
            <>
              {menu.context === 'chrome' ? (
                <>
                  {editLayoutItem}
                  <DropdownMenuSeparator />
                </>
              ) : null}
              {clipboardSection}
              <DropdownMenuSeparator />
              {contextBlock}
              {panelActionsBlock}
              <DropdownMenuItem onClick={onOpenPalette}>
                <Command /> Command palette
                <DropdownMenuShortcut>{bindingLabel('palette.open')}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <LayoutGrid /> Panels
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-52">
                  {PANEL_IDS.map((id) => (
                    <DropdownMenuItem key={id} onClick={() => openPanel(id)}>
                      {panelTitle(id)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              {windowActions}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  saveLayout();
                  toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
                }}
              >
                <Save /> Save layout
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  resetLayout();
                  toast.add({ title: 'Layout reset — workspace empty' });
                }}
              >
                <RotateCcw /> Reset layout (close all)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={toggleSidebar}>
                <PanelLeft /> Toggle sidebar
                <DropdownMenuShortcut>{bindingLabel('view.toggle-sidebar')}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openPanel('settings')}>
                <Settings /> Settings
              </DropdownMenuItem>
              {menu.context === 'generic' ? (
                <>
                  <DropdownMenuSeparator />
                  {editLayoutItem}
                </>
              ) : null}
            </>
          )}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  );
}
