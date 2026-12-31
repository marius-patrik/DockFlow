import { useRef, useState } from 'react';
import { GripVertical } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { beginPointerDrag } from '@/lib/drag/begin-pointer-drag';
import { isShellElementPlaced } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';
import { FLOATING_POS_KEY, type FloatingPos } from './Omnibar';
import { OmnibarBar } from './Omnibar-omnibar-bar';

function loadFloatingPos(): FloatingPos {
  try {
    const raw = readScopedMirror(FLOATING_POS_KEY);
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
  const location = useAppStore((state) => state.omnibarLocation);
  const omnibarPlaced = useAppStore(
    (state) => state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'omnibar'),
  );
  const [pos, setPos] = useState<FloatingPos>(loadFloatingPos);
  const rootRef = useRef<HTMLDivElement | null>(null);

  if (location !== 'floating' || omnibarPlaced) return null;

  const clamp = (next: FloatingPos): FloatingPos => ({
    x: Math.min(Math.max(0, next.x), Math.max(0, window.innerWidth - 320)),
    y: Math.min(Math.max(0, next.y), Math.max(0, window.innerHeight - 48)),
  });

  return (
    <div
      ref={rootRef}
      className="fixed z-40 flex w-80 items-center gap-1 rounded-(--omnibar-radius) border border-border bg-popover py-0.5 pe-2 ps-1 text-popover-foreground shadow-(--popover-shadow)"
      style={{ left: pos.x, top: pos.y }}
    >
      <Button
        variant="ghost"
        size="icon-sm"
        type="button"
        aria-label="Drag omnibar"
        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-(--omnibar-chip-radius) text-muted-foreground hover:bg-accent active:cursor-grabbing"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const startX = event.clientX;
          const startY = event.clientY;
          const origin = pos;
          const at = (clientX: number, clientY: number) =>
            clamp({ x: origin.x + (clientX - startX), y: origin.y + (clientY - startY) });
          // Per frame: compositor transform only; commit left/top
          // state + persistence once on release.
          beginPointerDrag(event.currentTarget, event.pointerId, {
            onMove: (clientX, clientY) => {
              const next = at(clientX, clientY);
              if (rootRef.current) {
                rootRef.current.style.transform = `translate3d(${next.x - origin.x}px, ${next.y - origin.y}px, 0)`;
              }
            },
            onEnd: (clientX, clientY) => {
              const next = at(clientX, clientY);
              if (rootRef.current) rootRef.current.style.transform = '';
              setPos(next);
              try {
                writeScopedMirror(FLOATING_POS_KEY, JSON.stringify(next));
              } catch {
                // position just won't persist
              }
            },
            onCancel: () => {
              if (rootRef.current) rootRef.current.style.transform = '';
            },
          });
        }}
      >
        <GripVertical className="size-4" />
      </Button>
      <OmnibarBar variant="floating" />
    </div>
  );
}
