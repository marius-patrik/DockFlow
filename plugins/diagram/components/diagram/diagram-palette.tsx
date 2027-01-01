import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { PALETTE_SHAPES, type ShapeKind } from '@dockflow/plugin-diagram/functions/diagram-model';
import { Code2, Grid3x3, Magnet, Map as MapIcon } from 'lucide-react';
import type { VisualPrefs } from './diagram-types';
import { PaletteGlyph } from './palette-glyph';

export function Palette({
  prefs,
  onPrefsChange,
  onAdd,
  onOpenCode,
}: {
  prefs: VisualPrefs;
  onPrefsChange: (prefs: VisualPrefs) => void;
  onAdd: (shape: ShapeKind) => void;
  onOpenCode: () => void;
}) {
  // Rail width is the adjustable --diagram-rail-width token.
  // scrollbar-gutter stable both-edges reserves the scrollbar space
  // symmetrically, so items stay centred in the rail whether or not
  // the scrollbar is showing; buttons take the full content-box
  // width instead of a fixed width that only centred while no
  // scrollbar ate into the box. The both-edges utility only wins
  // because scrollbars.css keeps its stable-gutter rule in
  // `@layer base`, below utilities (#1744).
  return (
    <div className="flex w-(--diagram-rail-width) shrink-0 flex-col items-center gap-1 overflow-y-auto border-e border-border bg-muted/20 p-1 [scrollbar-gutter:stable_both-edges]">
      {PALETTE_SHAPES.map((entry) => (
        <Tip key={entry.shape} content={`${entry.label} — click or drag onto canvas`} side="right">
          <Button
            variant="ghost"
            size="default"
            type="button"
            aria-label={`Add ${entry.label}`}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('application/dockflow-diagram-shape', entry.shape);
              event.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => onAdd(entry.shape)}
            className="flex h-auto min-h-12 w-full min-w-0 shrink-0 cursor-grab flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:cursor-grabbing"
          >
            <PaletteGlyph shape={entry.shape} />
            <span className="w-full min-w-0 text-center text-micro leading-flat break-words whitespace-normal">
              {entry.label}
            </span>
          </Button>
        </Tip>
      ))}
      <div className="mt-auto flex w-full shrink-0 flex-col items-center gap-1 pt-1">
        <Tip content={prefs.grid ? 'Hide grid' : 'Show grid'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.grid ? 'secondary' : 'ghost'}
            aria-label="Toggle grid"
            aria-pressed={prefs.grid}
            onClick={() => onPrefsChange({ ...prefs, grid: !prefs.grid })}
          >
            <Grid3x3 className="size-4" />
          </Button>
        </Tip>
        <Tip content={prefs.snap ? 'Snap to grid on' : 'Snap to grid off'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.snap ? 'secondary' : 'ghost'}
            aria-label="Toggle snap to grid"
            aria-pressed={prefs.snap}
            onClick={() => onPrefsChange({ ...prefs, snap: !prefs.snap })}
          >
            <Magnet className="size-4" />
          </Button>
        </Tip>
        <Tip content={prefs.minimap ? 'Hide minimap' : 'Show minimap'} side="right">
          <Button
            size="icon-sm"
            variant={prefs.minimap ? 'secondary' : 'ghost'}
            aria-label="Toggle minimap"
            aria-pressed={prefs.minimap}
            onClick={() => onPrefsChange({ ...prefs, minimap: !prefs.minimap })}
          >
            <MapIcon className="size-4" />
          </Button>
        </Tip>
        <Tip content="Edit Mermaid code" side="right">
          <Button size="icon-sm" variant="ghost" aria-label="Edit code" onClick={onOpenCode}>
            <Code2 className="size-4" />
          </Button>
        </Tip>
      </div>
    </div>
  );
}
