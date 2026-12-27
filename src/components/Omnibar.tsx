import { GripVertical, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { isShellElementPlaced, type ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

function usePaletteBinding(): string {
  useKeybindingsVersion();
  return bindingLabel('palette.open');
}

/**
 * The omnibar (command palette button) in its five locations, chosen by the
 * `general.omnibarLocation` setting: header | statusbar | sidebar | floating
 * | hidden. Every variant opens the same palette; Cmd+K works regardless.
 */

function openPalette() {
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}

export function HeaderOmnibar() {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  if (location !== 'header') return <div className="flex-1" />;
  return (
    <Button
      variant="outline"
      size="sm"
      className="mx-auto h-7 w-full max-w-md flex-1 justify-start gap-2 text-muted-foreground"
      onClick={openPalette}
    >
      <Search className="size-3.5" />
      <span className="flex-1 truncate text-left text-xs">{t('search')}</span>
      <KbdGroup>
        <Kbd>{binding}</Kbd>
      </KbdGroup>
    </Button>
  );
}

export function StatusBarOmnibar() {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  if (location !== 'statusbar') return null;
  return (
    <button
      type="button"
      onClick={openPalette}
      className="flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      <Search className="size-3.5" />
      <span>{t('search')}</span>
      <Kbd>{binding}</Kbd>
    </button>
  );
}

export function SidebarOmnibar() {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  if (location !== 'sidebar') return null;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton tooltip={`${t('search')} (${binding})`} onClick={openPalette}>
          <Search />
          <span className="flex-1 truncate">{t('search')}</span>
          <Kbd className="group-data-[collapsible=icon]:hidden">{binding}</Kbd>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

const FLOATING_POS_KEY = 'dockflow-omnibar-pos';

interface FloatingPos {
  x: number;
  y: number;
}

function loadFloatingPos(): FloatingPos {
  try {
    const raw = localStorage.getItem(FLOATING_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FloatingPos>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return { x: parsed.x, y: parsed.y };
      }
    }
  } catch {
    // fall through to default
  }
  return { x: Math.max(16, window.innerWidth / 2 - 160), y: 56 };
}

export function FloatingOmnibar() {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  const omnibarPlaced = useAppStore(
    (state) => state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'omnibar'),
  );
  const [pos, setPos] = useState<FloatingPos>(loadFloatingPos);
  const drag = useRef<{ startX: number; startY: number; origin: FloatingPos } | null>(null);

  if (location !== 'floating' || omnibarPlaced) return null;

  const clamp = (next: FloatingPos): FloatingPos => ({
    x: Math.min(Math.max(0, next.x), Math.max(0, window.innerWidth - 320)),
    y: Math.min(Math.max(0, next.y), Math.max(0, window.innerHeight - 48)),
  });

  return (
    <div
      className="fixed z-40 flex h-10 w-80 items-center gap-1 rounded-full border border-border bg-popover pr-3 pl-1 text-popover-foreground shadow-lg"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        type="button"
        aria-label="Drag omnibar"
        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground hover:bg-accent active:cursor-grabbing"
        onPointerDown={(event) => {
          drag.current = { startX: event.clientX, startY: event.clientY, origin: pos };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setPos(
            clamp({
              x: drag.current.origin.x + (event.clientX - drag.current.startX),
              y: drag.current.origin.y + (event.clientY - drag.current.startY),
            }),
          );
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          const next = clamp({
            x: drag.current.origin.x + (event.clientX - drag.current.startX),
            y: drag.current.origin.y + (event.clientY - drag.current.startY),
          });
          drag.current = null;
          setPos(next);
          try {
            localStorage.setItem(FLOATING_POS_KEY, JSON.stringify(next));
          } catch {
            // position just won't persist
          }
        }}
      >
        <GripVertical className="size-4" />
      </button>
      <button
        type="button"
        onClick={openPalette}
        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm text-muted-foreground"
      >
        <Search className="size-4 shrink-0" />
        <span className="flex-1 truncate">{t('search')}</span>
        <KbdGroup>
          <Kbd>{binding}</Kbd>
        </KbdGroup>
      </button>
    </div>
  );
}

/** Omnibar as a shell-layout element, rendered for whichever region it
 * was placed in (location setting only seeds the initial placement). */
export function ShellOmnibar({ region }: { region: ShellRegionId }) {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip={`${t('search')} (${binding})`} onClick={openPalette}>
            <Search />
            <span className="flex-1 truncate">{t('search')}</span>
            <Kbd className="group-data-[collapsible=icon]:hidden">{binding}</Kbd>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  if (region === 'statusbar') {
    return (
      <button
        type="button"
        onClick={openPalette}
        className="flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
      >
        <Search className="size-3.5" />
        <span>{t('search')}</span>
        <Kbd>{binding}</Kbd>
      </button>
    );
  }
  return (
    <Button
      variant="outline"
      size="sm"
      className="mx-auto h-7 w-full max-w-md justify-start gap-2 text-muted-foreground"
      onClick={openPalette}
    >
      <Search className="size-3.5" />
      <span className="flex-1 truncate text-left text-xs">{t('search')}</span>
      <KbdGroup>
        <Kbd>{binding}</Kbd>
      </KbdGroup>
    </Button>
  );
}
