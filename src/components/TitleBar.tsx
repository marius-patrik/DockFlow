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
import { useTranslation } from 'react-i18next';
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
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from '@/components/ui/menubar';
import { useSidebar } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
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
import { useAppStore } from '@/store/app-store';

const shortcuts: Array<[string, string]> = [
  ['⌘K', 'Command palette / open file'],
  ['⌘S', 'Save file (editor)'],
  ['⌘B', 'Toggle sidebar'],
  ['⌘Z / ⇧⌘Z', 'Undo / redo'],
];

function openSettings() {
  // The settings panel is registered by parallel work; guard until it lands.
  if ((PANEL_IDS as readonly string[]).includes('settings')) {
    openPanel('settings' as PanelId);
  } else {
    toast.add({ title: 'Settings panel is on its way' });
  }
}

export function TitleBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useTranslation();
  const { toggleSidebar } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const selectedFile = useAppStore((state) => state.selectedFile);
  const selectedFileDirty = useAppStore((state) =>
    selectedFile ? Boolean(state.dirtyFiles[selectedFile]) : false,
  );
  const mermaidActive = activePanelId === 'flow';
  const mermaidAction = (action: string) =>
    window.dispatchEvent(new CustomEvent(`dockflow:mermaid-${action}`));
  const newInFiles = (kind: 'file' | 'folder') => {
    openPanel('files');
    // Give the explorer a tick to mount before asking it to open its dialog.
    setTimeout(() => window.dispatchEvent(new CustomEvent(`dockflow:new-${kind}`)), 60);
  };
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const saveFile = () =>
    window.dispatchEvent(
      new CustomEvent('dockflow:save-file', { detail: { path: selectedFile ?? undefined } }),
    );
  const editAction = (action: 'undo' | 'redo') => {
    window.dispatchEvent(
      new CustomEvent(`dockflow:${action}`, { detail: { path: selectedFile ?? undefined } }),
    );
    document.execCommand(action);
  };

  return (
    <header className="relative z-20 flex h-9 shrink-0 items-center gap-2 border-b border-border bg-sidebar px-2 text-sidebar-foreground select-none">
      <span className="pr-1 text-sm font-semibold">{t('title')}</span>

      <Menubar className="h-7 border-none bg-transparent p-0 shadow-none">
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={() => newInFiles('file')}>
              <FilePlus2 /> New file…
            </MenubarItem>
            <MenubarItem onClick={() => newInFiles('folder')}>
              <FolderPlus /> New folder…
            </MenubarItem>
            {mermaidActive ? (
              <MenubarItem onClick={() => mermaidAction('new')}>
                <FilePlus2 /> New diagram
              </MenubarItem>
            ) : null}
            <MenubarItem onClick={onOpenPalette}>
              <FolderOpen /> Open file…
              <MenubarShortcut>⌘K</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem disabled={!selectedFileDirty} onClick={saveFile}>
              <Save /> Save
              <MenubarShortcut>⌘S</MenubarShortcut>
            </MenubarItem>
            {mermaidActive ? (
              <>
                <MenubarSeparator />
                <MenubarItem onClick={() => mermaidAction('export-svg')}>
                  Export diagram as SVG
                </MenubarItem>
                <MenubarItem onClick={() => mermaidAction('export-png')}>
                  Export diagram as PNG
                </MenubarItem>
                <MenubarItem onClick={() => mermaidAction('copy-code')}>
                  Copy diagram code
                </MenubarItem>
              </>
            ) : null}
            <MenubarSeparator />
            <MenubarItem onClick={openSettings}>
              <Settings /> Settings
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={() => editAction('undo')}>
              <Undo2 /> Undo
              <MenubarShortcut>⌘Z</MenubarShortcut>
            </MenubarItem>
            <MenubarItem onClick={() => editAction('redo')}>
              <Redo2 /> Redo
              <MenubarShortcut>⇧⌘Z</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem onClick={onOpenPalette}>
              <Search /> Find in files…
              <MenubarShortcut>⌘K</MenubarShortcut>
            </MenubarItem>
            <MenubarItem onClick={onOpenPalette}>
              <Command /> Command palette
              <MenubarShortcut>⌘K</MenubarShortcut>
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarItem onClick={toggleSidebar}>
              <PanelLeft /> Toggle sidebar
              <MenubarShortcut>⌘B</MenubarShortcut>
            </MenubarItem>
            {mermaidActive ? (
              <MenubarItem onClick={() => mermaidAction('toggle-library')}>
                <PanelLeft /> Toggle diagram library
              </MenubarItem>
            ) : null}
            <MenubarSub>
              <MenubarSubTrigger>
                <LayoutGrid /> Panels
              </MenubarSubTrigger>
              <MenubarSubContent>
                {PANEL_IDS.map((id) => (
                  <MenubarItem key={id} onClick={() => openPanel(id)}>
                    {panelTitle(id)}
                  </MenubarItem>
                ))}
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem
              onClick={() => {
                if (!splitPanel('right')) {
                  toast.add({
                    title: 'Nothing to split',
                    description: 'Panel is alone in its group.',
                  });
                }
              }}
            >
              <Columns2 /> Split right
            </MenubarItem>
            <MenubarItem
              onClick={() => {
                if (!splitPanel('below')) {
                  toast.add({
                    title: 'Nothing to split',
                    description: 'Panel is alone in its group.',
                  });
                }
              }}
            >
              <Rows2 /> Split below
            </MenubarItem>
            <MenubarItem onClick={floatActivePanel}>
              <PictureInPicture2 /> Float panel
            </MenubarItem>
            <MenubarItem
              onClick={() => {
                void popoutActivePanel().then((opened) => {
                  if (!opened) toast.add({ title: 'Pop-out was blocked by the browser' });
                });
              }}
            >
              <SquareArrowOutUpRight /> Pop out panel
            </MenubarItem>
            <MenubarItem onClick={maximizeActivePanel}>
              <Maximize2 /> Maximize / restore
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem
              onClick={() => {
                saveLayout();
                toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
              }}
            >
              <Save /> Save layout
            </MenubarItem>
            <MenubarItem
              onClick={() => {
                resetLayout();
                toast.add({ title: 'Layout reset' });
              }}
            >
              <RotateCcw /> Reset layout
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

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

      <span className="ml-auto truncate text-xs text-muted-foreground">
        {selectedFile ?? (activePanelId ? panelTitle(activePanelId) : '')}
      </span>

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
            {shortcuts.map(([keys, label]) => (
              <li key={keys} className="flex items-center justify-between gap-4">
                <span>{label}</span>
                <Kbd>{keys}</Kbd>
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
