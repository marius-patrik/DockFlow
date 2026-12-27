import {
  ClipboardPaste,
  Columns2,
  Command,
  Copy,
  LayoutGrid,
  Maximize2,
  PanelLeft,
  PictureInPicture2,
  Redo2,
  RotateCcw,
  Rows2,
  Save,
  Scissors,
  Search,
  Settings,
  SquareArrowOutUpRight,
  TextSelect,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  openPanel,
  PANEL_IDS,
  panelTitle,
  popoutActivePanel,
  resetLayout,
  saveLayout,
  splitPanel,
} from '@/lib/layout';
import { useAppStore } from '@/store/app-store';

/**
 * Full custom right-click menu for the whole app.
 *
 * Built on the Base UI Menu primitive (shadcn DropdownMenu) with a virtual
 * anchor at the cursor, so collision flipping/clamping, Esc-to-close and
 * arrow-key navigation come from the primitive.
 *
 * Contexts, detected from the right-click target:
 * - existing shadcn ContextMenu triggers (file explorer, database tables,
 *   components gallery): deferred to — only their menu opens.
 * - Monaco editors (.monaco-editor): deferred to Monaco's own menu, which
 *   has go-to-definition etc. that ours cannot replicate.
 * - text inputs/textareas/contenteditable: cut/copy/paste/select-all.
 * - Dockview tabs: panel window actions.
 * - editor panel chrome (data-context="editor"): save/undo/redo/find.
 * - everywhere else: generic app menu.
 */

type MenuContext = 'generic' | 'tab' | 'editor' | 'input';

interface MenuState {
  x: number;
  y: number;
  context: MenuContext;
}

function detectContext(target: HTMLElement): MenuContext | null {
  // Defer to more specific menus.
  if (target.closest('[data-slot="context-menu-trigger"]')) return null;
  if (target.closest('.monaco-editor')) return null;
  if (target.closest('input, textarea, [contenteditable="true"]')) return 'input';
  if (target.closest('.dv-tab, .dv-default-tab, .dv-tabs-and-actions-container')) return 'tab';
  if (target.closest('[data-context="editor"]')) return 'editor';
  return 'generic';
}

export function GlobalContextMenu({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { toggleSidebar } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const selectedFile = useAppStore((state) => state.selectedFile);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const inputTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const context = detectContext(target);
      if (context === null) return; // specific menu handles it
      event.preventDefault();
      inputTarget.current =
        context === 'input'
          ? (target.closest('input, textarea, [contenteditable="true"]') as HTMLElement)
          : null;
      setMenu({ x: event.clientX, y: event.clientY, context });
    };
    window.addEventListener('contextmenu', onContextMenu);
    return () => window.removeEventListener('contextmenu', onContextMenu);
  }, []);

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
      <DropdownMenuItem onClick={popout}>
        <SquareArrowOutUpRight /> Pop out panel
      </DropdownMenuItem>
      <DropdownMenuItem onClick={maximizeActivePanel}>
        <Maximize2 /> Maximize / restore
      </DropdownMenuItem>
      <DropdownMenuItem onClick={closeActivePanel}>
        <X /> Close panel
      </DropdownMenuItem>
    </>
  );

  const inputAction = async (action: 'cut' | 'copy' | 'paste' | 'selectAll') => {
    const element = inputTarget.current;
    if (!element) return;
    element.focus();
    if (action === 'selectAll') {
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        element.select();
      } else {
        document.execCommand('selectAll');
      }
      return;
    }
    if (action === 'paste') {
      try {
        const text = await navigator.clipboard.readText();
        document.execCommand('insertText', false, text);
      } catch {
        toast.add({ title: 'Paste blocked', description: 'Use ⌘V instead.' });
      }
      return;
    }
    // cut / copy: execCommand works on the focused field's selection.
    if (!document.execCommand(action)) {
      const selection = window.getSelection()?.toString() ?? '';
      if (selection) await navigator.clipboard.writeText(selection).catch(() => undefined);
    }
  };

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
            <>
              <DropdownMenuItem onClick={() => void inputAction('cut')}>
                <Scissors /> Cut
                <DropdownMenuShortcut>⌘X</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void inputAction('copy')}>
                <Copy /> Copy
                <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void inputAction('paste')}>
                <ClipboardPaste /> Paste
                <DropdownMenuShortcut>⌘V</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void inputAction('selectAll')}>
                <TextSelect /> Select all
                <DropdownMenuShortcut>⌘A</DropdownMenuShortcut>
              </DropdownMenuItem>
            </>
          ) : menu.context === 'tab' ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  {activePanelId ? panelTitle(activePanelId) : 'Panel'}
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              {windowActions}
            </>
          ) : menu.context === 'editor' ? (
            <>
              <DropdownMenuItem
                disabled={!selectedFile}
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('dockflow:save-file', {
                      detail: { path: selectedFile ?? undefined },
                    }),
                  )
                }
              >
                <Save /> Save file
                <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('dockflow:undo', {
                      detail: { path: selectedFile ?? undefined },
                    }),
                  )
                }
              >
                <Undo2 /> Undo
                <DropdownMenuShortcut>⌘Z</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('dockflow:redo', {
                      detail: { path: selectedFile ?? undefined },
                    }),
                  )
                }
              >
                <Redo2 /> Redo
                <DropdownMenuShortcut>⇧⌘Z</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onOpenPalette}>
                <Search /> Find in files…
                <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {windowActions}
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={onOpenPalette}>
                <Command /> Command palette
                <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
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
                <DropdownMenuShortcut>⌘B</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openPanel('settings')}>
                <Settings /> Settings
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  );
}
