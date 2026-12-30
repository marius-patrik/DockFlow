import {
  type Board,
  FOOTPRINT_LIBRARY,
  LAYER_COLOURS,
  type ratsnest,
} from '@dockflow/plugin-pcb/functions/board';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

/** Layers / place-footprint / nets lists for the PCB editor sidebar. */
export function BoardSidebarLists({
  board,
  copper,
  hidden,
  onToggleLayer,
  activeLayer,
  onActiveLayer,
  placing,
  onPlacing,
  highlightNet,
  onHighlightNet,
  nest,
}: {
  board: Board;
  copper: string[];
  hidden: Set<string>;
  onToggleLayer: (layer: string) => void;
  activeLayer: string;
  onActiveLayer: (layer: string) => void;
  placing: string | null;
  onPlacing: (libId: string) => void;
  highlightNet: number | null;
  onHighlightNet: (netId: number | null, netName: string) => void;
  nest: ReturnType<typeof ratsnest>;
}) {
  return (
    <>
      <p className="text-xs font-medium text-muted-foreground">Layers</p>
      {board.layers
        .filter((layer) => LAYER_COLOURS[layer.name] || copper.includes(layer.name))
        .map((layer) => (
          <div key={layer.name} className="flex items-center gap-2 text-sm">
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={`Toggle ${layer.name}`}
              onClick={() => onToggleLayer(layer.name)}
              className={cn('size-3 rounded-sm border', hidden.has(layer.name) && 'opacity-30')}
              style={{ background: LAYER_COLOURS[layer.name] ?? '#b87333' }}
            />
            <Button
              variant="plain"
              size="none"
              type="button"
              onClick={() => copper.includes(layer.name) && onActiveLayer(layer.name)}
              className={cn('flex-1 text-start', activeLayer === layer.name && 'font-semibold')}
            >
              {layer.name}
            </Button>
          </div>
        ))}
      <p className="mt-2 text-xs font-medium text-muted-foreground">Place footprint</p>
      {Object.keys(FOOTPRINT_LIBRARY).map((libId) => (
        <Button
          variant="secondary"
          size="sm"
          key={libId}
          type="button"
          onClick={() => onPlacing(libId)}
          aria-pressed={placing === libId}
          data-highlight-active={placing === libId || undefined}
          className="rounded-md px-2 py-1 text-start text-xs hover:bg-accent"
        >
          {libId}
        </Button>
      ))}
      <p className="mt-2 text-xs font-medium text-muted-foreground">Nets</p>
      {board.nets
        .filter((net) => net.id !== 0)
        .map((net) => (
          <Button
            variant="secondary"
            size="sm"
            key={net.id}
            type="button"
            onClick={() => onHighlightNet(highlightNet === net.id ? null : net.id, net.name)}
            aria-pressed={highlightNet === net.id}
            data-highlight-active={highlightNet === net.id || undefined}
            className="rounded-md px-2 py-1 text-start text-xs hover:bg-accent"
          >
            {net.name} · {nest.filter((line) => line.netId === net.id).length} unrouted
          </Button>
        ))}
    </>
  );
}
